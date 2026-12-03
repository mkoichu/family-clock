import { createHash } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { adminDb, adminRtdb, client, closeAll, GRANDMA, resetData } from './helpers';

type Created = { memberId: string; token: string };
type Info = { name: string; status: string };
const sha = (t: string) => createHash('sha256').update(t).digest('hex');

beforeEach(async () => {
  await resetData();
  await adminDb.doc(`viewers/${GRANDMA}`).set({ role: 'viewer', addedAt: 1 });
});
afterAll(closeAll);

async function createAs(email: string, data: object) {
  return (await (await client(email)).call<object, Created>('createInvite')(data)).data;
}
async function respond(memberId: string, token: string, action: string) {
  return (await (await client()).call<object, Info>('respondInvite')({ memberId, token, action })).data;
}

describe('createInvite', () => {
  it('rejects a stranger, a signed-out caller and an unverified viewer', async () => {
    await expect(createAs('stranger@gmail.com', { name: 'X' })).rejects.toMatchObject({
      code: 'functions/permission-denied',
    });
    await expect((await client()).call('createInvite')({ name: 'X' })).rejects.toMatchObject({
      code: 'functions/permission-denied',
    });
    await expect((await client(GRANDMA, false)).call('createInvite')({ name: 'X' })).rejects.toMatchObject({
      code: 'functions/permission-denied',
    });
  });

  it('viewer creates an invited member; only the token hash is stored', async () => {
    const { memberId, token } = await createAs(GRANDMA, { name: ' Аня ' });
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const member = (await adminDb.doc(`members/${memberId}`).get()).data();
    expect(member).toMatchObject({ name: 'Аня', status: 'invited' });
    const secret = (await adminDb.doc(`memberSecrets/${memberId}`).get()).data();
    expect(secret).toEqual({ tokenHash: sha(token) });
  });

  it('rejects the 31st member', async () => {
    const batch = adminDb.batch();
    for (let i = 0; i < 30; i++) batch.set(adminDb.doc(`members/m${i}`), { name: `M${i}`, status: 'active' });
    await batch.commit();
    await expect(createAs(GRANDMA, { name: 'One too many' })).rejects.toMatchObject({
      code: 'functions/resource-exhausted',
    });
  });

  it('re-invite rotates the token and keeps an active member active', async () => {
    const first = await createAs(GRANDMA, { name: 'Аня' });
    await respond(first.memberId, first.token, 'accept');
    const second = await createAs(GRANDMA, { memberId: first.memberId });
    expect(second.token).not.toBe(first.token);
    await expect(respond(first.memberId, first.token, 'info')).rejects.toThrow();
    expect((await respond(first.memberId, second.token, 'info')).status).toBe('active');
  });

  it('re-invite of an unknown member fails', async () => {
    await expect(createAs(GRANDMA, { memberId: 'nope' })).rejects.toMatchObject({
      code: 'functions/not-found',
    });
  });

  it('rejects invalid input', async () => {
    await expect(createAs(GRANDMA, { name: '' })).rejects.toMatchObject({
      code: 'functions/invalid-argument',
    });
  });
});

describe('respondInvite', () => {
  let m: Created;
  beforeEach(async () => {
    m = await createAs(GRANDMA, { name: 'Аня' });
  });

  it('info → accept → revoke removes the location and place info', async () => {
    expect(await respond(m.memberId, m.token, 'info')).toEqual({ name: 'Аня', status: 'invited' });
    expect((await respond(m.memberId, m.token, 'accept')).status).toBe('active');
    await adminRtdb.ref(`locations/${m.memberId}`).set({ lat: 1, lng: 2, tst: 3 });
    await adminRtdb.ref(`placeInfo/${m.memberId}`).set({ lat: 1, lng: 2, city: 'X', at: 3 });
    expect((await respond(m.memberId, m.token, 'revoke')).status).toBe('revoked');
    expect((await adminRtdb.ref(`locations/${m.memberId}`).get()).exists()).toBe(false);
    expect((await adminRtdb.ref(`placeInfo/${m.memberId}`).get()).exists()).toBe(false);
  });

  it('info tells an active member when their phone last sent a location', async () => {
    await respond(m.memberId, m.token, 'accept');
    expect(await respond(m.memberId, m.token, 'info')).toEqual({ name: 'Аня', status: 'active' });
    await adminRtdb.ref(`locations/${m.memberId}`).set({ lat: 1, lng: 2, tst: 1_700_000_000 });
    expect(await respond(m.memberId, m.token, 'info')).toEqual({
      name: 'Аня',
      status: 'active',
      lastSeen: 1_700_000_000_000,
    });
  });

  it('revoke then accept (re-join) works', async () => {
    await respond(m.memberId, m.token, 'accept');
    await respond(m.memberId, m.token, 'revoke');
    expect((await respond(m.memberId, m.token, 'accept')).status).toBe('active');
  });

  it('decline from invited works; decline from active fails', async () => {
    expect((await respond(m.memberId, m.token, 'decline')).status).toBe('declined');
    await respond(m.memberId, m.token, 'accept');
    await expect(respond(m.memberId, m.token, 'decline')).rejects.toMatchObject({
      code: 'functions/failed-precondition',
    });
  });

  it('revoke while only invited fails', async () => {
    await expect(respond(m.memberId, m.token, 'revoke')).rejects.toMatchObject({
      code: 'functions/failed-precondition',
    });
  });

  it('tampered token, unknown member and malformed request are denied and change nothing', async () => {
    const bad = m.token.slice(0, -1) + (m.token.endsWith('A') ? 'B' : 'A');
    await expect(respond(m.memberId, bad, 'accept')).rejects.toMatchObject({
      code: 'functions/permission-denied',
    });
    await expect(respond('nope', m.token, 'accept')).rejects.toMatchObject({
      code: 'functions/permission-denied',
    });
    await expect(respond('../x', m.token, 'accept')).rejects.toMatchObject({
      code: 'functions/permission-denied',
    });
    await expect(respond(m.memberId, 'short', 'accept')).rejects.toMatchObject({
      code: 'functions/permission-denied',
    });
    expect((await adminDb.doc(`members/${m.memberId}`).get()).get('status')).toBe('invited');
  });
});

describe('respondInvite concurrency', () => {
  it('concurrent info calls for the same member all succeed', async () => {
    const m = await createAs(GRANDMA, { name: 'Аня' });
    for (let round = 0; round < 5; round++) {
      const results = await Promise.allSettled(
        Array.from({ length: 4 }, () => respond(m.memberId, m.token, 'info')),
      );
      expect(results.map((r) => r.status)).toEqual(['fulfilled', 'fulfilled', 'fulfilled', 'fulfilled']);
    }
  });
});
