import { expect, test } from '@playwright/test';
import { ADMIN, login, seedFamily } from './seed';

test.beforeEach(seedFamily);

test('admin adds and removes a viewer; the removed viewer is refused', async ({ page, browser }) => {
  await login(page, ADMIN);
  await page.getByRole('link', { name: 'Настройки' }).click();
  await page.getByRole('link', { name: /Кто может смотреть/ }).click();
  await page.getByLabel('Адрес Gmail').fill('Cousin@Gmail.com');
  await page.getByRole('button', { name: 'Добавить', exact: true }).click();
  const row = page.getByRole('listitem').filter({ hasText: 'cousin@gmail.com' });
  await expect(row).toBeVisible();

  const cousin = await (await browser.newContext()).newPage();
  await login(cousin, 'cousin@gmail.com');
  await expect(cousin.getByRole('img', { name: 'Семейные часы' })).toBeVisible();

  await row.getByRole('button', { name: /Убрать/ }).click();
  await row.getByRole('button', { name: 'Да' }).click();
  await expect(row).toHaveCount(0);

  await cousin.reload();
  await expect(cousin.getByRole('heading', { name: 'Нет доступа' })).toBeVisible();
});

test('grandma (viewer) has no admin link', async ({ page }) => {
  await login(page, 'lkoichu@gmail.com');
  await page.getByRole('link', { name: 'Настройки' }).click();
  await expect(page.getByRole('link', { name: /Кто может смотреть/ })).toHaveCount(0);
});
