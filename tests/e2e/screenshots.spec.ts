import { createHash } from 'node:crypto';
import { test } from '@playwright/test';
import { getFirestore } from 'firebase-admin/firestore';
import { GRANDMA, login, postOwnTracks, seedFamily, TOKEN } from './seed';

// Opt-in: `SCREENSHOTS=1 npm run e2e` (or with E2E_GREP=screenshots) writes reports/screenshots/*.png for review and docs.
test.skip(!process.env.SCREENSHOTS, 'set SCREENSHOTS=1 to capture screenshots');

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const family = [
  { id: 'm2', name: 'Борис', lat: 32.0809, lng: 34.7806 }, // at the beach
  { id: 'm3', name: 'Вера', lat: 32.1, lng: 34.9 }, // at work
  { id: 'm4', name: 'Дима', lat: 31.77, lng: 35.21 }, // travelling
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
      placeInfo: { lat: m.lat, lng: m.lng, city: 'Иерусалим', placeName: 'Кафе «Звезда»', at: Date.now() },
    });
    await db.doc(`memberSecrets/${m.id}`).set({ tokenHash: sha(TOKEN) });
    await postOwnTracks(m.id, TOKEN, m.lat, m.lng);
  }
  await db.doc('members/m5').set({ name: 'Ира', status: 'invited' });
  await postOwnTracks('m1', TOKEN, 32.0, 34.8); // Аня at home

  const shot = (name: string) =>
    page.screenshot({ path: `reports/screenshots/${info.project.name}-${name}.png` });
  await page.goto('/');
  await shot('login');
  await login(page, GRANDMA);
  await page.getByText('Ира').waitFor();
  await shot('list');
  await page.getByRole('link', { name: /Часы/ }).click();
  await page.waitForTimeout(2000); // let the hands finish swinging
  await shot('clock');
  await page.goto(`/join/m1#t=${TOKEN}`);
  await page.getByText(/делитесь/).waitFor();
  await shot('join');
});
