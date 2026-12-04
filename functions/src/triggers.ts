import { onDocumentDeleted, onDocumentWritten } from 'firebase-functions/firestore';
import { firestore, rtdb } from './lib/admin';

/** RTDB keys cannot contain '.', so viewer emails are mirrored with ',' (matches database.rules.json). */
export const mirrorKey = (email: string) => email.replaceAll('.', ',');

// Events can arrive late or out of order, so both triggers act on the document's
// current state rather than on the event's snapshot. That also makes retries safe, and a failed run
// must be retried: otherwise a removed viewer keeps reading locations, or a deleted member's stay readable.

/** Mirrors the Firestore viewer allowlist into RTDB, where the locations rules can read it. */
export const syncViewerMirror = onDocumentWritten(
  { document: 'viewers/{email}', retry: true },
  async (event) => {
    const { email } = event.params;
    const ref = rtdb().ref(`viewerMirror/${mirrorKey(email)}`);
    if ((await firestore().doc(`viewers/${email}`).get()).exists) await ref.set(true);
    else await ref.remove();
  },
);

export const cleanupDeletedMember = onDocumentDeleted(
  { document: 'members/{id}', retry: true },
  async (event) => {
    const { id } = event.params;
    const db = firestore();
    // Transaction: if the member is re-created meanwhile, the read changes and the delete is retried/skipped.
    const gone = await db.runTransaction(async (tx) => {
      if ((await tx.get(db.doc(`members/${id}`))).exists) return false; // re-created since: keep its data
      tx.delete(db.doc(`memberSecrets/${id}`));
      return true;
    });
    if (gone)
      await rtdb()
        .ref()
        .update({ [`locations/${id}`]: null, [`placeInfo/${id}`]: null });
  },
);
