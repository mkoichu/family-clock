import { expect, test } from '@playwright/test';
import { GRANDMA, login, seedFamily } from './seed';

test.beforeEach(seedFamily);

test('a stranger sees "no access" and can sign out', async ({ page }) => {
  await login(page, 'stranger@gmail.com');
  await expect(page.getByRole('heading', { name: 'Нет доступа' })).toBeVisible();
  await page.getByRole('button', { name: /Выйти/ }).click();
  await expect(page.getByRole('button', { name: /Войти через Google/ })).toBeVisible();
});

test('grandma stays signed in across reloads until she signs out', async ({ page }) => {
  await login(page, GRANDMA);
  await expect(page.getByRole('img', { name: 'Семейные часы' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('img', { name: 'Семейные часы' })).toBeVisible();
  await page.getByRole('link', { name: 'Настройки' }).click();
  await page.getByRole('button', { name: /Выйти/ }).click();
  await expect(page.getByRole('button', { name: /Войти через Google/ })).toBeVisible();
});

test('RU/EN toggle switches labels', async ({ page }) => {
  await login(page, GRANDMA);
  await page.getByRole('link', { name: 'Настройки' }).click();
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.getByRole('link', { name: /Clock/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('link', { name: /Clock/ })).toBeVisible();
  await page.getByRole('button', { name: 'Русский' }).click();
  await expect(page.getByRole('link', { name: /Часы/ })).toBeVisible();
});
