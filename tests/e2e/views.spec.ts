import { expect, test } from '@playwright/test';
import { getFirestore } from 'firebase-admin/firestore';
import { GRANDMA, HOME, login, postOwnTracks, seedFamily, TOKEN } from './seed';

test.beforeEach(seedFamily);

test('an OwnTracks post appears in the List within 3 s', async ({ page }) => {
  await login(page, GRANDMA);
  await page.getByRole('link', { name: /Список/ }).click();
  await expect(page.getByText('❓ Недоступно — нет данных о местоположении')).toBeVisible();
  expect((await postOwnTracks('m1', TOKEN, 33.1, 35.1)).status).toBe(200);
  await expect(page.getByText(/Обновлено/)).toBeVisible({ timeout: 3_000 });
});

test('the clock: Unavailable before any data, Home after a post at home, in both modes', async ({ page }) => {
  await login(page, GRANDMA);
  await page.getByRole('link', { name: /Часы/ }).click();
  await expect(page.getByRole('button', { name: 'Аня Койху — Недоступно' })).toBeVisible(); // no data yet
  await postOwnTracks('m1', TOKEN, HOME.lat, HOME.lng);
  const hand = page.getByRole('button', { name: 'Аня Койху — Дома' });
  await expect(hand).toHaveAttribute('style', /rotate\(0deg\)/, { timeout: 3_000 });
  // Addresses: the real city instead of "Home"; none is looked up in the emulator, so "Somewhere".
  await page.getByRole('button', { name: /Города/ }).click();
  await expect(page.getByRole('button', { name: 'Аня Койху — Где-то' })).toBeVisible();
  await expect(page.locator('text.slot-text', { hasText: 'Дома' })).toHaveCount(0);
  // Driving north-east at 90 km/h: "on the road" with the direction, in either mode.
  await new Promise((r) => setTimeout(r, 5_100)); // the ingest keeps at most one fix per 5 s
  await postOwnTracks('m1', TOKEN, 32.2, 34.9, { vel: 90, cog: 45 });
  await expect(page.getByRole('button', { name: 'Аня Койху — В дороге ↗ СВ' })).toBeVisible({
    timeout: 3_000,
  });
});

test('map search centers the member and "Show everyone" works', async ({ page }) => {
  await login(page, GRANDMA);
  await postOwnTracks('m1', TOKEN, 32.5, 34.9);
  await page.getByRole('link', { name: /Карта/ }).click();
  await page.getByRole('searchbox').fill('аня');
  await page
    .locator('.search-results')
    .getByRole('button', { name: /Аня Койху/ })
    .click();
  await expect(page.getByTestId('focus')).toHaveText('focus 32.5000,34.9000');
  await page.getByRole('button', { name: /Показать всех/ }).click();
  await expect(page.getByTestId('circle')).toHaveCount(0); // one member: centered, no circle
});

test('a new special place shows next to a member inside it', async ({ page }) => {
  await login(page, GRANDMA);
  await page.getByRole('link', { name: /Места/ }).click(); // header, apart from the view tabs
  await page.getByRole('button', { name: /Добавить место/ }).click();
  await page.getByLabel('Название').fill('Пляж');
  // Any emoji from the full library, found by searching in Russian.
  await page.getByRole('button', { name: /Выбрать значок/ }).click();
  const picker = page.locator('emoji-picker');
  await picker.getByRole('menuitem').first().waitFor(); // the library has loaded
  await picker.getByPlaceholder('Искать').fill('кит');
  const whale = picker.getByRole('option', { name: /кит/ }).first();
  const emoji = (await whale.textContent())!.trim();
  await whale.click();
  await expect(page.getByRole('img', { name: `Значок: ${emoji}` })).toBeVisible();
  // Address autocomplete: picking a suggestion finds it.
  await page.getByLabel(/Адрес/).fill('Herzl');
  await page.getByRole('button', { name: /Herzl, Тель-Авив/ }).click();
  await expect(page.getByText(/Найдено: Herzl, Тель-Авив/)).toBeVisible();
  await page.getByRole('button', { name: /Сохранить/ }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // Once saved: one compact line with the icon, name and address, and a ✏️ to change it.
  await expect(page.getByText('Herzl, Тель-Авив', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Изменить: Пляж' })).toBeVisible();
  const [beach] = (await getFirestore().collection('places').where('name', '==', 'Пляж').get()).docs;
  await postOwnTracks('m1', TOKEN, beach!.get('lat') as number, beach!.get('lng') as number);
  await page.getByRole('link', { name: /Список/ }).click();
  await expect(page.getByRole('button', { name: /Аня Койху/ })).toContainText(`${emoji} Пляж`);
});

test('home with its own radius: 450 m away counts as home once the radius is 500 m', async ({ page }) => {
  await login(page, GRANDMA);
  await postOwnTracks('m1', TOKEN, HOME.lat + 0.004, HOME.lng); // ~445 m north, beyond the family 150 m
  await page.getByRole('link', { name: /Часы/ }).click();
  await expect(page.getByRole('button', { name: /^Аня Койху — / })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Аня Койху — Дома' })).toHaveCount(0);
  await page.getByRole('link', { name: /Список/ }).click();
  await page.getByRole('button', { name: /Аня Койху/ }).click();
  await page.getByRole('button', { name: 'Изменить: Дом' }).click(); // home is set: folded until ✏️
  await page.getByRole('checkbox', { name: /Свой радиус/ }).check();
  await page.getByRole('slider').fill('500');
  await expect(page.getByText('Радиус: 500 м')).toBeVisible();
  await page.getByRole('button', { name: /Сохранить/ }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('link', { name: /Часы/ }).click();
  await expect(page.getByRole('button', { name: 'Аня Койху — Дома' })).toBeVisible({ timeout: 3_000 });
});

test('emoji stay in colour where a text font has a black version of them (some TVs)', async ({ page }) => {
  await page.goto('/');
  const drawn = await page.evaluate(() => {
    const ink = (font: string) => {
      const c = document.createElement('canvas');
      c.width = c.height = 40;
      const g = c.getContext('2d', { willReadFrequently: true })!;
      g.font = `28px ${font}`;
      g.textBaseline = 'top';
      g.fillText('\u2764\uFE0F', 2, 2);
      const px = g.getImageData(0, 0, 40, 40).data;
      for (let i = 0; i < px.length; i += 4)
        if (px[i + 3]! > 64 && Math.abs(px[i]! - px[i + 1]!) + Math.abs(px[i + 1]! - px[i + 2]!) > 60)
          return 'colour';
      return 'black';
    };
    // A text font with a black ❤ (Menlo on a Mac, DejaVu on Linux) stands in for the TV's.
    return {
      body: getComputedStyle(document.body).fontFamily,
      heart: ink('"Device Emoji", Menlo, "DejaVu Sans Mono"'),
    };
  });
  expect(drawn.body).toMatch(/^"?Device Emoji/); // WebKit leaves out the quotes
  expect(drawn.heart).toBe('colour');
});
