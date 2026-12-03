import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { _android as android, expect, test, type Page } from '@playwright/test';
import { getDatabase } from 'firebase-admin/database';
import { getFirestore } from 'firebase-admin/firestore';
import { GRANDMA, HOME, postOwnTracks, seedFamily, TOKEN } from './seed';

// Opt-in, on a running Android emulator with OwnTracks installed and the dev ports reversed:
//   adb reverse tcp:5173 tcp:5173 (and 9099, 8080, 9000, 5001), then
//   ANDROID=1 npx firebase emulators:exec --only auth,firestore,database,functions \
//     "npx playwright test -c tests/e2e/playwright.config.ts android --project desktop"
test.skip(!process.env.ANDROID, 'set ANDROID=1 with an Android emulator attached');
test.setTimeout(180_000);

const BASE = 'http://127.0.0.1:5173';
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
/** Taps the first native view whose text or content description matches (adb + uiautomator, no extra driver). */
async function tapNative(match: RegExp) {
  for (let attempt = 0; attempt < 10; attempt++) {
    execSync('adb shell uiautomator dump /sdcard/ui.xml');
    const xml = execSync('adb shell cat /sdcard/ui.xml').toString();
    for (const [node] of xml.matchAll(/<node [^>]*>/g)) {
      const text = /\btext="([^"]*)"/.exec(node)?.[1] ?? '';
      const desc = /content-desc="([^"]*)"/.exec(node)?.[1] ?? '';
      const b = /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(node);
      if (b && (match.test(text) || match.test(desc))) {
        const [x1, y1, x2, y2] = b.slice(1).map(Number) as [number, number, number, number];
        execSync(`adb shell input tap ${(x1 + x2) >> 1} ${(y1 + y2) >> 1}`);
        return;
      }
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`no native view matches ${match}`);
}

const shot = (page: Page, name: string) =>
  page.screenshot({ path: `reports/screenshots/android-${name}.png` });

test('real Chrome on Android: sign in, family views, then join and connect OwnTracks', async () => {
  await seedFamily();
  const db = getFirestore();
  await db.doc('members/m2').set({ name: 'Лена', status: 'active', color: '#a3306b' });
  await db.doc('memberSecrets/m2').set({ tokenHash: sha(TOKEN) });
  await db.doc('members/m5').set({ name: 'Саша', status: 'invited' });
  await db.doc('memberSecrets/m5').set({ tokenHash: sha(TOKEN) });
  await postOwnTracks('m1', TOKEN, HOME.lat, HOME.lng);
  await postOwnTracks('m2', TOKEN, 41.89, 12.49);
  await getDatabase().ref('placeInfo/m2').set({
    lat: 41.89,
    lng: 12.49,
    city: 'Рим',
    country: 'Италия',
    countryCode: 'IT',
    placeName: 'Колизей',
    at: Date.now(),
  });

  const [device] = await android.devices();
  expect(device, 'no Android device attached').toBeTruthy();
  await device!.shell('am force-stop com.android.chrome');
  const context = await device!.launchBrowser();
  const page = await context.newPage();

  // Grandma signs in and sees the family.
  await page.goto(BASE);
  await page.waitForFunction(() => '__e2e' in window);
  await page.evaluate(
    (e) => (window as unknown as { __e2e: { signInAs(x: string): Promise<unknown> } }).__e2e.signInAs(e),
    GRANDMA,
  );
  await expect(page.getByRole('img', { name: 'Семейные часы' })).toBeVisible(); // the app opens on the clock
  await page.getByRole('link', { name: /Список/ }).click();
  await expect(page.getByRole('heading', { name: 'Семья' })).toBeVisible();
  await expect(page.getByText('Аня Койху')).toBeVisible();
  await shot(page, 'list');
  await page.getByRole('link', { name: /Часы/ }).click();
  await page.getByRole('button', { name: /Места/ }).click(); // the mode is remembered per device
  await expect(page.getByRole('button', { name: 'Аня Койху — Дома' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Лена — За границей' })).toBeVisible();
  await page.getByRole('button', { name: /Адреса/ }).click();
  await expect(page.getByRole('button', { name: /Лена — Италия, Рим · Колизей/ })).toBeVisible();
  await shot(page, 'clock');
  await page.getByRole('link', { name: 'Настройки' }).click();
  await expect(page.getByRole('link', { name: /Назад/ })).toBeVisible();
  await page.getByRole('link', { name: /Назад/ }).click();
  await expect(page).toHaveURL(/\/clock$/);

  // An invited relative opens the link (in the phone's language), joins, and taps Connect: OwnTracks takes over.
  await page.goto(`${BASE}/join/m5#t=${TOKEN}`);
  await page.getByRole('button', { name: /Присоединиться|Join/ }).click();
  const connect = page.getByRole('link', { name: /Подключить|Connect/ });
  await expect(connect).toHaveAttribute('href', /^owntracks:\/\/\/config\?inline=/);
  await expect(page.getByText(/✓/)).toBeVisible();
  await shot(page, 'join');
  await connect.evaluate((a: HTMLAnchorElement) => a.click()); // leaves Chrome for OwnTracks: no page load to await
  await new Promise((r) => setTimeout(r, 5000));
  await device!.screenshot({ path: 'reports/screenshots/android-owntracks-import.png' });

  // OwnTracks 2.6 shows the imported settings with APPLY at the bottom (older versions: ✓ top right).
  // Needs "Allow external configuration" switched on in OwnTracks first (the join page says how).
  await tapNative(/^(APPLY|Apply)$/);
  execSync('adb emu geo fix 34.7818 32.0853'); // lng lat: Tel Aviv
  // APPLY returns to the browser; OwnTracks now reports by itself. Open it to report at once.
  execSync('adb shell monkey -p org.owntracks.android -c android.intent.category.LAUNCHER 1');
  await new Promise((r) => setTimeout(r, 3000));
  await tapNative(/Report Location|Publish/i);
  const loc = getDatabase().ref('locations/m5');
  let got: { lat: number } | null = null;
  for (let i = 0; i < 60 && !got; i++) {
    got = (await loc.get()).val() as { lat: number } | null;
    if (!got) await new Promise((r) => setTimeout(r, 1000));
  }
  expect(got?.lat, 'OwnTracks fix reached the ingest').toBeCloseTo(32.0853, 3);
  // Back in Chrome (as the relative switches back), the join page sees the fix and says it works.
  execSync('adb shell monkey -p com.android.chrome -c android.intent.category.LAUNCHER 1');
  // Checked on the native screen: after the owntracks: link, Playwright's page handle waits on a navigation forever.
  await tapNative(/Всё работает|It works/);
  await device!.screenshot({ path: 'reports/screenshots/android-join-working.png' });
  await context.close();
});
