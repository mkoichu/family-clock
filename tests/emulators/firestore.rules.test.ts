import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, getDocs, collection, setDoc, updateDoc } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

const ADMIN = 'michaelkoichu@gmail.com';
const GRANDMA = 'lkoichu@gmail.com';
const STRANGER = 'stranger@gmail.com';

let env: RulesTestEnvironment;

const as = (email: string, verified = true) =>
  env.authenticatedContext(email, { email, email_verified: verified }).firestore();

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-family-clock',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});
afterAll(() => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'viewers', GRANDMA), { role: 'viewer', addedAt: 1 });
    await setDoc(doc(db, 'members', 'm1'), { name: 'Аня', status: 'active' });
    await setDoc(doc(db, 'memberSecrets', 'm1'), { tokenHash: 'x' });
    await setDoc(doc(db, 'places', 'p1'), { name: 'Beach', icon: '🏖️', lat: 32, lng: 34, radiusM: 150 });
  });
});

describe('adminDocs', () => {
  it('only the admin reads; nobody writes from the app', async () => {
    await env.withSecurityRulesDisabled((ctx) =>
      setDoc(doc(ctx.firestore(), 'adminDocs', 'architecture'), { html: '<p>x</p>' }),
    );
    await assertSucceeds(getDoc(doc(as(ADMIN), 'adminDocs', 'architecture')));
    await assertFails(getDoc(doc(as(GRANDMA), 'adminDocs', 'architecture')));
    await assertFails(getDoc(doc(as(STRANGER), 'adminDocs', 'architecture')));
    await assertFails(setDoc(doc(as(ADMIN), 'adminDocs', 'architecture'), { html: 'evil' }));
  });
});

describe('viewers', () => {
  it('admin reads and writes viewers', async () => {
    await assertSucceeds(getDocs(collection(as(ADMIN), 'viewers')));
    await assertSucceeds(setDoc(doc(as(ADMIN), 'viewers', 'new@gmail.com'), { role: 'viewer', addedAt: 2 }));
    await assertSucceeds(deleteDoc(doc(as(ADMIN), 'viewers', GRANDMA)));
  });

  it('viewer can list viewers but cannot write them', async () => {
    await assertSucceeds(getDocs(collection(as(GRANDMA), 'viewers')));
    await assertFails(setDoc(doc(as(GRANDMA), 'viewers', 'new@gmail.com'), { role: 'viewer', addedAt: 2 }));
    await assertFails(deleteDoc(doc(as(GRANDMA), 'viewers', GRANDMA)));
  });

  it('the admin can list and unlist their own email (it decides whether they see positions)', async () => {
    await assertSucceeds(setDoc(doc(as(ADMIN), 'viewers', ADMIN), { role: 'viewer', addedAt: 2 }));
    await assertSucceeds(deleteDoc(doc(as(ADMIN), 'viewers', ADMIN)));
    await assertFails(setDoc(doc(as(GRANDMA), 'viewers', ADMIN), { role: 'viewer', addedAt: 2 }));
  });

  it('admin cannot grant role admin or add extra fields or a non-lowercase id', async () => {
    await assertFails(setDoc(doc(as(ADMIN), 'viewers', 'x@gmail.com'), { role: 'admin', addedAt: 2 }));
    await assertFails(
      setDoc(doc(as(ADMIN), 'viewers', 'x@gmail.com'), { role: 'viewer', addedAt: 2, evil: 1 }),
    );
    await assertFails(setDoc(doc(as(ADMIN), 'viewers', 'X@gmail.com'), { role: 'viewer', addedAt: 2 }));
  });

  it('stranger can get only their own viewer doc (to learn they are denied)', async () => {
    await assertSucceeds(getDoc(doc(as(STRANGER), 'viewers', STRANGER)));
    await assertFails(getDoc(doc(as(STRANGER), 'viewers', GRANDMA)));
    await assertFails(getDocs(collection(as(STRANGER), 'viewers')));
  });
});

describe('members', () => {
  it('stranger cannot read members', async () => {
    await assertFails(getDoc(doc(as(STRANGER), 'members', 'm1')));
  });

  it('unverified email is denied even for an allowlisted address', async () => {
    await assertFails(getDoc(doc(as(GRANDMA, false), 'members', 'm1')));
    await assertFails(getDoc(doc(as(ADMIN, false), 'members', 'm1')));
  });

  it('signed-out user is denied', async () => {
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'members', 'm1')));
  });

  it('viewer and admin read members', async () => {
    await assertSucceeds(getDoc(doc(as(GRANDMA), 'members', 'm1')));
    await assertSucceeds(getDoc(doc(as(ADMIN), 'members', 'm1')));
  });

  it('viewer can update editable fields', async () => {
    await assertSucceeds(
      updateDoc(doc(as(GRANDMA), 'members', 'm1'), {
        name: 'Анна',
        phone: '+972 54',
        home: { address: 'x', lat: 1, lng: 2 },
      }),
    );
  });

  it("viewer can save a member's own places (up to 10), nothing else in that list's shape", async () => {
    const one = { id: 'g1', name: 'Спортзал', address: 'Herzl 1', lat: 32, lng: 34 };
    const m1 = doc(as(GRANDMA), 'members', 'm1');
    await assertSucceeds(updateDoc(m1, { places: [one] }));
    await assertSucceeds(updateDoc(m1, { places: [] }));
    await assertSucceeds(updateDoc(m1, { places: Array(10).fill(one) }));
    await assertFails(updateDoc(m1, { places: Array(11).fill(one) }));
    await assertFails(updateDoc(m1, { places: 'gym' }));
    await assertFails(updateDoc(doc(as(STRANGER), 'members', 'm1'), { places: [one] }));
  });

  it('viewer cannot store an oversized or malformed email, phone, home or work', async () => {
    const m1 = doc(as(GRANDMA), 'members', 'm1');
    await assertFails(updateDoc(m1, { phone: 'x'.repeat(900_000) }));
    await assertFails(updateDoc(m1, { email: 'x'.repeat(255) }));
    await assertFails(updateDoc(m1, { email: 7 }));
    await assertFails(updateDoc(m1, { home: 'x' }));
    await assertFails(updateDoc(m1, { work: { address: 'x', lat: 91, lng: 2 } }));
    await assertFails(updateDoc(m1, { home: { address: 'x'.repeat(201), lat: 1, lng: 2 } }));
    await assertFails(updateDoc(m1, { home: { address: 'x', lat: 1, lng: 2, extra: 'y'.repeat(100_000) } }));
    await assertSucceeds(updateDoc(m1, { email: 'a@b.co', work: { address: 'w', lat: 1, lng: 2 } }));
  });

  it('home and work may carry their own radius, a whole number from 30 to 5000 m', async () => {
    const m1 = doc(as(GRANDMA), 'members', 'm1');
    await assertSucceeds(updateDoc(m1, { home: { address: 'h', lat: 1, lng: 2, customRadiusM: 400 } }));
    await assertSucceeds(updateDoc(m1, { work: { address: 'w', lat: 1, lng: 2, customRadiusM: 30 } }));
    await assertFails(updateDoc(m1, { home: { address: 'h', lat: 1, lng: 2, customRadiusM: 10 } }));
    await assertFails(updateDoc(m1, { home: { address: 'h', lat: 1, lng: 2, customRadiusM: 5001 } }));
    await assertFails(updateDoc(m1, { work: { address: 'w', lat: 1, lng: 2, customRadiusM: 'big' } }));
    await assertFails(updateDoc(m1, { work: { lat: 1, lng: 2, customRadiusM: 100 } }));
  });

  it('a full editor save with every field and 10 own places fits the rules evaluation limit', async () => {
    const place = (i: number) => ({
      id: `p${i}`,
      name: 'n'.repeat(40),
      address: 'a'.repeat(200),
      lat: 32,
      lng: 34,
      customRadiusM: 5000,
    });
    const address = { address: 'a'.repeat(200), lat: 32, lng: 34, customRadiusM: 5000 };
    await assertSucceeds(
      updateDoc(doc(as(GRANDMA), 'members', 'm1'), {
        name: 'Анна',
        email: 'anna@gmail.com',
        phone: '+972 54 123 4567',
        avatar: 'data:image/webp;base64,AAAA',
        color: '#aa3322',
        home: address,
        work: address,
        places: Array.from({ length: 10 }, (_, i) => place(i)),
      }),
    );
  });

  it('an untouched legacy field does not block other edits', async () => {
    await env.withSecurityRulesDisabled((ctx) =>
      updateDoc(doc(ctx.firestore(), 'members', 'm1'), {
        home: { address: 'old', lat: 1, lng: 2, note: 'v1' },
      }),
    );
    await assertSucceeds(updateDoc(doc(as(GRANDMA), 'members', 'm1'), { name: 'Анна' }));
  });

  it('viewer cannot change status or placeInfo', async () => {
    await assertFails(updateDoc(doc(as(GRANDMA), 'members', 'm1'), { status: 'revoked' }));
    await assertFails(updateDoc(doc(as(GRANDMA), 'members', 'm1'), { placeInfo: { city: 'x' } }));
  });

  it('viewer cannot set an empty or too long name, or a huge avatar', async () => {
    await assertFails(updateDoc(doc(as(GRANDMA), 'members', 'm1'), { name: '' }));
    await assertFails(updateDoc(doc(as(GRANDMA), 'members', 'm1'), { name: 'x'.repeat(61) }));
    await assertFails(
      updateDoc(doc(as(GRANDMA), 'members', 'm1'), { avatar: 'data:image/webp;' + 'a'.repeat(140_001) }),
    );
  });

  it('viewer can set a #rrggbb color, nothing else', async () => {
    await assertSucceeds(updateDoc(doc(as(GRANDMA), 'members', 'm1'), { color: '#7a1f2b' }));
    await assertFails(updateDoc(doc(as(GRANDMA), 'members', 'm1'), { color: 'red' }));
    await assertFails(updateDoc(doc(as(GRANDMA), 'members', 'm1'), { color: '#7a1f2b; x' }));
  });

  it('viewer cannot create members (functions only)', async () => {
    await assertFails(setDoc(doc(as(GRANDMA), 'members', 'm2'), { name: 'X', status: 'active' }));
  });

  it('viewer can delete members; stranger cannot', async () => {
    await assertFails(deleteDoc(doc(as(STRANGER), 'members', 'm1')));
    await assertSucceeds(deleteDoc(doc(as(GRANDMA), 'members', 'm1')));
  });
});

describe('memberSecrets', () => {
  it('nobody can read or write secrets from a client', async () => {
    await assertFails(getDoc(doc(as(ADMIN), 'memberSecrets', 'm1')));
    await assertFails(setDoc(doc(as(ADMIN), 'memberSecrets', 'm1'), { tokenHash: 'y' }));
  });
});

describe('places', () => {
  const place = { name: 'Park', icon: '🌳', lat: 32, lng: 34, radiusM: 150 };

  it('viewer reads, creates, updates and deletes places', async () => {
    await assertSucceeds(getDocs(collection(as(GRANDMA), 'places')));
    await assertSucceeds(setDoc(doc(as(GRANDMA), 'places', 'p2'), place));
    await assertSucceeds(updateDoc(doc(as(GRANDMA), 'places', 'p1'), { radiusM: 300 }));
    await assertSucceeds(deleteDoc(doc(as(GRANDMA), 'places', 'p1')));
    await assertSucceeds(setDoc(doc(as(GRANDMA), 'places', 'p4'), { ...place, icon: '👨🏻‍👩🏻‍👧🏻‍👦🏻' }));
    const { radiusM: _r, ...noRadius } = place; // the family radius in settings/family applies
    await assertSucceeds(setDoc(doc(as(GRANDMA), 'places', 'p5'), noRadius));
  });

  it('a place may keep the address it was found by, up to 200 characters', async () => {
    const db = as(GRANDMA);
    await assertSucceeds(setDoc(doc(db, 'places', 'p6'), { ...place, address: 'Herzl 1, Тель-Авив' }));
    await assertFails(setDoc(doc(db, 'places', 'p7'), { ...place, address: 'x'.repeat(201) }));
    await assertFails(setDoc(doc(db, 'places', 'p8'), { ...place, address: 7 }));
  });

  it('stranger cannot read or write places', async () => {
    await assertFails(getDocs(collection(as(STRANGER), 'places')));
    await assertFails(setDoc(doc(as(STRANGER), 'places', 'p2'), place));
  });

  it('rejects invalid places', async () => {
    const db = as(GRANDMA);
    await assertFails(setDoc(doc(db, 'places', 'p3'), { ...place, radiusM: 10 }));
    await assertSucceeds(setDoc(doc(db, 'places', 'p6'), { ...place, customRadiusM: 400 }));
    await assertFails(setDoc(doc(db, 'places', 'p7'), { ...place, customRadiusM: 10 }));
    await assertFails(setDoc(doc(db, 'places', 'p8'), { ...place, customRadiusM: 400.5 }));
    await assertFails(setDoc(doc(db, 'places', 'p3'), { ...place, lat: 91 }));
    await assertFails(setDoc(doc(db, 'places', 'p3'), { ...place, name: '' }));
    await assertFails(setDoc(doc(db, 'places', 'p3'), { ...place, extra: true }));
    const { icon: _icon, ...noIcon } = place;
    await assertFails(setDoc(doc(db, 'places', 'p3'), noIcon));
  });
});

describe('settings/family', () => {
  it('viewer reads and sets the family place radius', async () => {
    await assertSucceeds(setDoc(doc(as(GRANDMA), 'settings', 'family'), { placeRadiusM: 300 }));
    await assertSucceeds(getDoc(doc(as(GRANDMA), 'settings', 'family')));
    await assertSucceeds(getDocs(collection(as(ADMIN), 'settings')));
  });

  it('stranger cannot read or write it', async () => {
    await assertFails(getDoc(doc(as(STRANGER), 'settings', 'family')));
    await assertFails(setDoc(doc(as(STRANGER), 'settings', 'family'), { placeRadiusM: 300 }));
  });

  it('rejects bad values, extra fields and other settings docs', async () => {
    const db = as(GRANDMA);
    for (const bad of [10, 5001, 150.5, '300'])
      await assertFails(setDoc(doc(db, 'settings', 'family'), { placeRadiusM: bad }));
    await assertFails(setDoc(doc(db, 'settings', 'family'), { placeRadiusM: 300, extra: 1 }));
    await assertFails(setDoc(doc(db, 'settings', 'other'), { placeRadiusM: 300 }));
    await assertFails(deleteDoc(doc(db, 'settings', 'family')));
  });
});
