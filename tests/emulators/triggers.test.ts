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
  it('deletes the secret, location and place info of a deleted member', async () => {
    await adminDb.doc('members/m1').set({ name: 'A', status: 'active' });
    await adminDb.doc('memberSecrets/m1').set({ tokenHash: 'x' });
    await adminRtdb.ref('locations/m1').set({ lat: 1, lng: 2, tst: 3 });
    await adminRtdb.ref('placeInfo/m1').set({ lat: 1, lng: 2, city: 'X', at: 3 });
    await adminDb.doc('members/m1').delete();
    expect(
      await eventually(
        async () =>
          !(await adminDb.doc('memberSecrets/m1').get()).exists &&
          !(await adminRtdb.ref('locations/m1').get()).exists() &&
          !(await adminRtdb.ref('placeInfo/m1').get()).exists(),
      ),
    ).toBe(true);
  });
});

describe('triggers act on current state (events may arrive late or out of order)', () => {
  it('a viewer deleted and immediately re-added keeps the mirror', async () => {
    const viewer = adminDb.doc('viewers/c.d@gmail.com');
    const mirror = adminRtdb.ref('viewerMirror/c,d@gmail,com');
    await viewer.set({ role: 'viewer', addedAt: 1 });
    expect(await eventually(async () => (await mirror.get()).exists())).toBe(true);
    await viewer.delete();
    await viewer.set({ role: 'viewer', addedAt: 2 });
    await new Promise((r) => setTimeout(r, 3000)); // let both events run
    expect((await mirror.get()).exists()).toBe(true);
  });

  it('a member deleted and immediately re-created keeps its new secret', async () => {
    await adminDb.doc('members/m2').set({ name: 'A', status: 'active' });
    await adminDb.doc('members/m2').delete();
    await adminDb.doc('members/m2').set({ name: 'A', status: 'active' });
    await adminDb.doc('memberSecrets/m2').set({ tokenHash: 'new' });
    await new Promise((r) => setTimeout(r, 3000));
    expect((await adminDb.doc('memberSecrets/m2').get()).get('tokenHash')).toBe('new');
  });
});
