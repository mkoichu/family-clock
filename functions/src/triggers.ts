import { onDocumentDeleted, onDocumentWritten } from 'firebase-functions/firestore';
import { firestore, rtdb } from './lib/admin';

/** RTDB keys cannot contain '.', so viewer emails are mirrored with ',' (matches database.rules.json). */
export const mirrorKey = (email: string) => email.replaceAll('.', ',');

/** Mirrors the Firestore viewer allowlist into RTDB, where the locations rules can read it. */
export const syncViewerMirror = onDocumentWritten('viewers/{email}', async (event) => {
  const ref = rtdb().ref(`viewerMirror/${mirrorKey(event.params.email)}`);
  if (event.data?.after.exists) await ref.set(true);
  else await ref.remove();
});

export const cleanupDeletedMember = onDocumentDeleted('members/{id}', async (event) => {
  const { id } = event.params;
  await Promise.all([
    firestore().doc(`memberSecrets/${id}`).delete(),
    rtdb().ref(`locations/${id}`).remove(),
  ]);
});
