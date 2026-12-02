import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { adminDb, adminRtdb, closeAll, eventually, resetData } from './helpers';

beforeEach(resetData);
afterAll(closeAll);

describe('syncViewerMirror', () => {
  it('mirrors added and removed viewers into RTDB with dots as commas', async () => {
    await adminDb.doc('viewers/a.b@gmail.com').set({ role: 'viewer', addedAt: 1 });
    const mirror = adminRtdb.ref('viewerMirror/a,b@gmail,com');
    expect(await eventually(async () => (await mirror.get()).exists())).toBe(true);
    await adminDb.doc('viewers/a.b@gmail.com').delete();
    expect(await eventually(async () => !(await mirror.get()).exists())).toBe(true);
  });
});

describe('cleanupDeletedMember', () => {
  it('deletes the secret and location of a deleted member', async () => {
    await adminDb.doc('members/m1').set({ name: 'A', status: 'active' });
    await adminDb.doc('memberSecrets/m1').set({ tokenHash: 'x' });
    await adminRtdb.ref('locations/m1').set({ lat: 1, lng: 2, tst: 3 });
    await adminDb.doc('members/m1').delete();
    expect(
      await eventually(
        async () =>
          !(await adminDb.doc('memberSecrets/m1').get()).exists &&
          !(await adminRtdb.ref('locations/m1').get()).exists(),
      ),
    ).toBe(true);
  });
});
