import {
  deleteApp as deleteAdminApp,
  getApps as getAdminApps,
  initializeApp as initAdmin,
} from 'firebase-admin/app';
import { getDatabase } from 'firebase-admin/database';
import { getFirestore } from 'firebase-admin/firestore';
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, GoogleAuthProvider, signInWithCredential } from 'firebase/auth';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';

import { FUNCTIONS_REGION } from '@family-clock/shared';

export const PROJECT_ID = 'demo-family-clock';
export const ADMIN = 'michaelkoichu@gmail.com';
export const GRANDMA = 'lkoichu@gmail.com';
export const FUNCTIONS_URL = `http://127.0.0.1:5001/${PROJECT_ID}/europe-west1`;

const admin =
  getAdminApps()[0] ??
  initAdmin({ projectId: PROJECT_ID, databaseURL: `http://127.0.0.1:9000?ns=${PROJECT_ID}` });
export const adminDb = getFirestore(admin);
export const adminRtdb = getDatabase(admin);

const clients: FirebaseApp[] = [];

/** A client app signed in through the Auth emulator with a fake Google account (or signed out). */
export async function client(email?: string, verified = true) {
  const app = initializeApp(
    { projectId: PROJECT_ID, apiKey: 'fake-key' },
    `c${clients.length}-${Date.now()}`,
  );
  clients.push(app);
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  if (email) {
    const idToken = JSON.stringify({ sub: email, email, email_verified: verified });
    await signInWithCredential(auth, GoogleAuthProvider.credential(idToken));
  }
  const fns = getFunctions(app, FUNCTIONS_REGION);
  connectFunctionsEmulator(fns, '127.0.0.1', 5001);
  return { call: <Req, Res>(name: string) => httpsCallable<Req, Res>(fns, name) };
}

export async function closeAll() {
  await Promise.all(clients.splice(0).map((a) => deleteApp(a)));
}

export async function resetData() {
  await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PROJECT_ID}/accounts`, { method: 'DELETE' });
  await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`, {
    method: 'DELETE',
  });
  await adminRtdb.ref().set(null);
}

/** Polls until `check` returns a truthy value (for background triggers). */
export async function eventually<T>(check: () => Promise<T>, timeoutMs = 10_000): Promise<T> {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const v = await check();
    if (v || Date.now() > end) return v;
    await new Promise((r) => setTimeout(r, 200));
  }
}

export async function shutdownAdmin() {
  await deleteAdminApp(admin);
}
