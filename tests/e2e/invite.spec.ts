import { expect, test } from '@playwright/test';
import { GRANDMA, login, postOwnTracks, seedFamily } from './seed';

test.beforeEach(seedFamily);

test('full invite journey: create, join, share location, stop sharing', async ({ page, context }) => {
  await login(page, GRANDMA);
  await page.getByRole('link', { name: /Список/ }).click();
  await page.getByRole('button', { name: /Пригласить/ }).click();
  await page.getByLabel('Как зовут?').fill('Борис');
  await page.getByRole('button', { name: /Создать приглашение/ }).click();
  const link = await page.getByRole('textbox', { name: /Скопировать ссылку/ }).inputValue();
  expect(link).toMatch(/\/join\/[\w-]+#t=[\w-]{43}$/);
  await page.getByRole('button', { name: 'Закрыть' }).click();
  await expect(page.getByText('Приглашение отправлено')).toBeVisible();

  const member = await context.newPage();
  await member.goto(link);
  await expect(member.getByText('Здравствуйте, Борис!')).toBeVisible();
  await member.getByRole('button', { name: /Присоединиться/ }).click();
  await expect(member.getByRole('link', { name: /Подключить/ })).toHaveAttribute('href', /^owntracks:/);

  const [, memberId, token] = /\/join\/([\w-]+)#t=([\w-]{43})/.exec(link)!;
  expect((await postOwnTracks(memberId!, token!, 31.9, 35.0)).status).toBe(200);
  await expect(page.getByRole('button', { name: /Борис/ })).toContainText(/Обновлено/);

  await member.getByRole('button', { name: /Прекратить отслеживание/ }).click();
  await member.getByRole('button', { name: 'Да' }).click();
  await expect(member.getByText('Отслеживание прекращено')).toBeVisible();
  expect((await postOwnTracks(memberId!, token!, 31.9, 35.0)).status).toBe(401);
  await expect(page.getByText('Отключил отслеживание')).toBeVisible();
});

test('a tampered invite link shows a clear message', async ({ page }) => {
  await page.goto(`/join/m1#t=${'z'.repeat(43)}`);
  await expect(page.getByText('Ссылка недействительна')).toBeVisible();
});
