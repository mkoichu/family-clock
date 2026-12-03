import { expect, test } from '@playwright/test';
import { GRANDMA, HOME, login, postOwnTracks, seedFamily, TOKEN } from './seed';

test.beforeEach(seedFamily);

test('an OwnTracks post appears in the List within 3 s', async ({ page }) => {
  await login(page, GRANDMA);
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
  await page.getByRole('button', { name: /Типы/ }).click(); // place types: still Home, now with "Abroad" on the dial
  await expect(page.locator('text.slot-text', { hasText: 'За границей' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Аня Койху — Дома' })).toHaveAttribute(
    'style',
    /rotate\(0deg\)/,
  );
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
  await page.getByRole('link', { name: 'Настройки' }).click();
  await page.getByRole('link', { name: /Особые места/ }).click();
  await page.getByRole('button', { name: /Добавить место/ }).click();
  await page.getByLabel('Название').fill('Пляж');
  await page.getByRole('radio', { name: '🏖️' }).check({ force: true });
  await page.getByRole('button', { name: /Нажмите на карту/ }).click();
  await page.getByRole('button', { name: /Сохранить/ }).click();
  await expect(page.getByText('🏖️ Пляж')).toBeVisible();
  await postOwnTracks('m1', TOKEN, 32.0809, 34.7806);
  await page.getByRole('link', { name: /Список/ }).click();
  await expect(page.getByRole('button', { name: /Аня Койху/ })).toContainText('🏖️ Пляж');
});
