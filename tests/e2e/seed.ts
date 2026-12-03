import { createHash } from 'node:crypto';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getDatabase } from 'firebase-admin/database';
import { getFirestore } from 'firebase-admin/firestore';
import type { Page } from '@playwright/test';

export const PROJECT_ID = 'demo-family-clock';
export const ADMIN = 'michaelkoichu@gmail.com';
export const GRANDMA = 'lkoichu@gmail.com';
export const TOKEN = 'e2e_token_'.padEnd(43, 'x');
export const HOME = { address: 'Дом Ани', lat: 32.0, lng: 34.8 };
const FUNCTIONS = `http://127.0.0.1:5001/${PROJECT_ID}/europe-west1`;

const app =
  getApps()[0] ??
  initializeApp({ projectId: PROJECT_ID, databaseURL: `http://127.0.0.1:9000?ns=${PROJECT_ID}` });
const db = getFirestore(app);
const rtdb = getDatabase(app);
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

export async function reset() {
  await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`, {
    method: 'DELETE',
  });
  await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PROJECT_ID}/accounts`, { method: 'DELETE' });
  await rtdb.ref().set(null);
}

/** Grandma as viewer and one active member "Аня Койху" (id m1) whose OwnTracks token is TOKEN. */
export async function seedFamily() {
  await reset();
  await db.doc(`viewers/${GRANDMA}`).set({ role: 'viewer', addedAt: Date.now() });
  await db.doc('members/m1').set({ name: 'Аня Койху', status: 'active', home: HOME });
  await db.doc('memberSecrets/m1').set({ tokenHash: sha(TOKEN) });
  // The viewer mirror is written by a trigger; wait until RTDB rules will let grandma read.
  for (let i = 0; i < 50 && !(await rtdb.ref('viewerMirror/lkoichu@gmail,com').get()).exists(); i++)
    await new Promise((r) => setTimeout(r, 200));
}

export async function postOwnTracks(
  memberId: string,
  token: string,
  lat: number,
  lng: number,
  extra: { vel?: number; cog?: number } = {},
) {
  return fetch(`${FUNCTIONS}/owntracks`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Basic ${Buffer.from(`${memberId}:${token}`).toString('base64')}`,
    },
    body: JSON.stringify({
      _type: 'location',
      lat,
      lon: lng,
      tst: Math.floor(Date.now() / 1000),
      acc: 10,
      ...extra,
    }),
  });
}

/** Signs the page in through the Auth emulator via the app's e2e seam. */
export async function login(page: Page, email: string) {
  await page.goto('/');
  await page.waitForFunction(() => '__e2e' in window);
  await page.evaluate(
    (e) => (window as unknown as { __e2e: { signInAs(x: string): Promise<unknown> } }).__e2e.signInAs(e),
    email,
  );
}
