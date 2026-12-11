import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { getFirestore } from 'firebase-admin/firestore';
import { ADMIN, login, postOwnTracks, seedFamily, TOKEN } from './seed';

// Every screen at the narrowest phones we support up to a tablet: nothing sticks out past the screen edge
// and no button cuts its own label off. SHOTS=1 also saves a picture of each screen to reports/responsive/.
const WIDTHS = [320, 360, 390, 430, 768];

/** Elements that poke past the viewport, or clip their own text, ignoring ones inside a scrolling box. */
function problems(page: Page) {
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const out: string[] = [];
    /** The right edge an element must stay inside: the screen, or the nearest box that clips (a dialog). */
    const edge = (el: Element) => {
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement)
        if (getComputedStyle(p).overflowX !== 'visible') {
          const r = p.getBoundingClientRect();
          return Math.min(vw, r.left + p.clientLeft + p.clientWidth);
        }
      return vw;
    };
    const name = (el: Element) =>
      `${el.tagName.toLowerCase()}.${[...el.classList].join('.')} "${(el.textContent ?? '').trim().slice(0, 30)}"`;
    if (document.documentElement.scrollWidth > vw + 1)
      out.push(`page scrolls sideways: ${document.documentElement.scrollWidth} > ${vw}`);
    for (const el of document.querySelectorAll(
      'a, button, input, select, label, h1, h2, h3, p, .card, nav',
    )) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || el.closest('.stub-map, .clock-face')) continue;
      if (r.right > edge(el) + 1 || r.left < -1)
        out.push(`off screen ${Math.round(r.left)}..${Math.round(r.right)}: ${name(el)}`);
      if ((el.tagName === 'BUTTON' || el.tagName === 'A') && el.scrollWidth > el.clientWidth + 1)
        out.push(`clipped text: ${name(el)}`);
    }
    return out;
  });
}

async function check(page: Page, label: string, width: number, project: string) {
  await page.waitForTimeout(300);
  if (process.env.SHOTS)
    await page.screenshot({
      path: `reports/responsive/${project}-${width}-${label}.png`,
      animations: 'disabled',
    });
  expect.soft(await problems(page), `${label} at ${width}px`).toEqual([]);
}

test('every screen fits phone and tablet widths', async ({ page, isMobile }, info) => {
  test.setTimeout(180_000);
  await seedFamily();
  const db = getFirestore();
  await db.doc(`viewers/${ADMIN}`).set({ role: 'viewer', addedAt: Date.now() });
  await db.doc('places/beach').set({ name: 'Пляж у моря', icon: '🏖️', lat: 32.0809, lng: 34.7806 });
  await db.doc('members/m5').set({ name: 'Ирина Длиннофамильная', status: 'invited' });
  await postOwnTracks('m1', TOKEN, 32.0, 34.8);
  const html = readFileSync('docs/stack-and-architecture.html', 'utf8');
  await db.doc('adminDocs/architecture').set({ html, publishedAt: Date.now() });
  await login(page, ADMIN);
  await page.getByRole('link', { name: /Часы/ }).waitFor();

  const height = page.viewportSize()!.height;
  const sizes = isMobile
    ? [
        ...WIDTHS.filter((w) => w < 500).map((w): [number, number] => [w, height]),
        [844, 390] as [number, number],
      ] // last: a phone turned sideways
    : WIDTHS.map((w): [number, number] => [w, height]);
  for (const [width, h] of sizes) {
    await page.setViewportSize({ width, height: h });
    for (const path of ['/clock', '/list', '/map', '/places', '/settings', '/admin', '/architecture']) {
      await page.goto(path);
      await page.locator('.shell-main').waitFor();
      await check(page, path.slice(1), width, info.project.name);
    }
    await page.goto('/list');
    await page.getByRole('button', { name: /Пригласить/ }).click();
    await check(page, 'invite', width, info.project.name);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: /Аня Койху/ }).click();
    await check(page, 'member-editor', width, info.project.name);
    await page.keyboard.press('Escape');
    await page.goto('/places');
    await page.getByRole('button', { name: /Добавить место/ }).click();
    await check(page, 'place-editor', width, info.project.name);
    await page.keyboard.press('Escape');
  }
});
