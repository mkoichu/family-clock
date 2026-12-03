import { ADMIN_EMAIL } from '@family-clock/shared';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getDatabase } from 'firebase-admin/database';
import { getFirestore } from 'firebase-admin/firestore';

if (getApps().length === 0) initializeApp();

export { ADMIN_EMAIL };

export const firestore = () => getFirestore();
export const rtdb = () => getDatabase();

/** Safe Firestore/RTDB key for ids that arrive from outside (invite links, OwnTracks). */
export const isSafeId = (id: string): boolean => /^[A-Za-z0-9_-]{1,64}$/.test(id);

export async function isViewerEmail(email: string | undefined): Promise<boolean> {
  if (!email) return false;
  if (email === ADMIN_EMAIL) return true;
  return (await firestore().doc(`viewers/${email}`).get()).exists;
}
