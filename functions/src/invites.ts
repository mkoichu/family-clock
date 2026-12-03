import {
  createInviteSchema,
  inviteRespondSchema,
  MAX_MEMBERS,
  type MemberStatus,
} from '@family-clock/shared';
import { FieldValue } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/https';
import { firestore, isSafeId, isViewerEmail, rtdb } from './lib/admin';
import { hashToken, newToken, tokenMatches } from './lib/token';

const opts = { maxInstances: 2 };

export const createInvite = onCall(opts, async (req) => {
  const token = req.auth?.token;
  if (!token?.email_verified || !(await isViewerEmail(token.email))) {
    throw new HttpsError('permission-denied', 'Not allowed');
  }
  const input = createInviteSchema.safeParse(req.data);
  if (!input.success) throw new HttpsError('invalid-argument', 'Invalid request');

  const db = firestore();
  const secret = newToken();
  if ('name' in input.data) {
    // shortcut: count is not transactional; two simultaneous invites could reach 31. Fine for one family.
    const count = (await db.collection('members').count().get()).data().count;
    if (count >= MAX_MEMBERS) throw new HttpsError('resource-exhausted', `At most ${MAX_MEMBERS} members`);
    const ref = db.collection('members').doc();
    const batch = db.batch();
    batch.create(ref, { name: input.data.name, status: 'invited', createdAt: FieldValue.serverTimestamp() });
    batch.create(db.doc(`memberSecrets/${ref.id}`), { tokenHash: hashToken(secret) });
    await batch.commit();
    return { memberId: ref.id, token: secret };
  }

  const { memberId } = input.data;
  if (!isSafeId(memberId)) throw new HttpsError('not-found', 'No such member');
  await db.runTransaction(async (tx) => {
    const member = await tx.get(db.doc(`members/${memberId}`));
    if (!member.exists) throw new HttpsError('not-found', 'No such member');
    tx.set(db.doc(`memberSecrets/${memberId}`), { tokenHash: hashToken(secret) });
    if (member.get('status') !== 'active') tx.update(member.ref, { status: 'invited' });
  });
  return { memberId, token: secret };
});

const TRANSITIONS: Record<'accept' | 'decline' | 'revoke', { from: MemberStatus[]; to: MemberStatus }> = {
  accept: { from: ['invited', 'declined', 'revoked'], to: 'active' },
  decline: { from: ['invited'], to: 'declined' },
  revoke: { from: ['active'], to: 'revoked' },
};

/** Public: the invited person acts through their link. One error for every bad link, so nothing leaks. */
export const respondInvite = onCall(opts, async (req) => {
  const invalid = new HttpsError('permission-denied', 'invalid-link');
  const input = inviteRespondSchema.safeParse(req.data);
  if (!input.success || !isSafeId(input.data.memberId)) throw invalid;
  const { memberId, token, action } = input.data;

  const db = firestore();
  const result = await db.runTransaction(async (tx) => {
    const [secret, member] = await Promise.all([
      tx.get(db.doc(`memberSecrets/${memberId}`)),
      tx.get(db.doc(`members/${memberId}`)),
    ]);
    const hash = secret.get('tokenHash') as string | undefined;
    if (!member.exists || !hash || !tokenMatches(token, hash)) throw invalid;
    const name = member.get('name') as string;
    const status = member.get('status') as MemberStatus;
    if (action === 'info') return { name, status };
    const t = TRANSITIONS[action];
    if (!t.from.includes(status))
      throw new HttpsError('failed-precondition', `Cannot ${action} when ${status}`);
    tx.update(member.ref, { status: t.to });
    return { name, status: t.to };
  });

  if (action === 'revoke')
    await rtdb()
      .ref()
      .update({ [`locations/${memberId}`]: null, [`placeInfo/${memberId}`]: null });
  if (result.status === 'active') {
    // Lets the join page confirm the phone is really sending, or keep showing the setup steps.
    const tst = (await rtdb().ref(`locations/${memberId}/tst`).get()).val() as number | null;
    if (tst) return { ...result, lastSeen: tst * 1000 };
  }
  return result;
});
