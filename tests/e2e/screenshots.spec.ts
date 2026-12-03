import { createHash } from 'node:crypto';
import { test } from '@playwright/test';
import { getDatabase } from 'firebase-admin/database';
import { getFirestore } from 'firebase-admin/firestore';
import { GRANDMA, login, postOwnTracks, seedFamily, TOKEN } from './seed';

// Opt-in: `SCREENSHOTS=1 npm run e2e` (or with E2E_GREP=screenshots) writes reports/screenshots/*.png for review and docs.
test.skip(!process.env.SCREENSHOTS, 'set SCREENSHOTS=1 to capture screenshots');

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const jlm = { city: 'Иерусалим', country: 'Израиль', countryCode: 'IL', placeName: 'Кафе «Звезда»' };
const rome = { city: 'Рим', country: 'Италия', countryCode: 'IT', placeName: 'Колизей' };
const family = [
  { id: 'm2', name: 'Борис Койху', lat: 32.0809, lng: 34.7806, area: jlm }, // at the beach
  { id: 'm3', name: 'Вера', lat: 32.1, lng: 34.9, area: jlm }, // at work
  { id: 'm4', name: 'Дима', lat: 31.77, lng: 35.21, area: jlm }, // café in Jerusalem
  { id: 'm6', name: 'Лена', lat: 31.77, lng: 35.21, area: jlm, color: '#a3306b' }, // same café: overlapping hands
  { id: 'm7', name: 'Саша', lat: 41.89, lng: 12.49, area: rome }, // abroad
];

test('capture the main screens', async ({ page }, info) => {
  await seedFamily();
  const db = getFirestore();
  await db.doc('places/beach').set({ name: 'Пляж', icon: '🏖️', lat: 32.0809, lng: 34.7806, radiusM: 300 });
  await db.doc('places/school').set({ name: 'Школа', icon: '🏫', lat: 32.07, lng: 34.79, radiusM: 200 });
  for (const m of family) {
    await db.doc(`members/${m.id}`).set({
      name: m.name,
      status: 'active',
      work: { address: 'Офис', lat: 32.1, lng: 34.9 },
      ...(m.color && { color: m.color }),
    });
    await getDatabase()
      .ref(`placeInfo/${m.id}`)
      .set({ lat: m.lat, lng: m.lng, ...m.area, at: Date.now() });
    await db.doc(`memberSecrets/${m.id}`).set({ tokenHash: sha(TOKEN) });
    await postOwnTracks(m.id, TOKEN, m.lat, m.lng);
  }
  await db.doc('members/m5').set({ name: 'Ира', status: 'invited' });
  await db.doc('members/m8').set({ name: 'Миша', status: 'active' }); // accepted, no data yet: Unavailable
  await postOwnTracks('m1', TOKEN, 32.0, 34.8); // Аня at home

  const shot = (name: string) =>
    page.screenshot({ path: `reports/screenshots/${info.project.name}-${name}.png`, animations: 'disabled' });
  await page.goto('/');
  await shot('login');
  await login(page, GRANDMA);
  await page.getByRole('link', { name: /Список/ }).click();
  await page.getByText('Ира').waitFor();
  await shot('list');
  await page.getByRole('link', { name: /Часы/ }).click();
  await page.waitForTimeout(2000); // let the hands finish swinging
  await shot('clock');
  await page.getByRole('button', { name: /Города/ }).click();
  await page.waitForTimeout(2000);
  await shot('clock-world');
  await page.getByRole('button', { name: /^Вера/ }).hover({ force: true }); // a crowded hand pops up over its neighbours
  await page.waitForTimeout(400);
  await shot('clock-hover');
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: size.height, height: size.width }); // turned sideways
  await page.waitForTimeout(400);
  await shot('clock-rotated');
  await page.setViewportSize(size);
  await page.getByRole('button', { name: /Места/ }).click();
  await page.getByRole('link', { name: /Карта/ }).click();
  await shot('map');
  await page.goto(`/join/m1#t=${TOKEN}`);
  await page.getByText(/делитесь/).waitFor();
  await shot('join');
});
