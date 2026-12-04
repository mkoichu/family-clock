import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls: { fn: string; args: unknown[] }[] = [];
const rec =
  (fn: string, ret: unknown = undefined) =>
  (...args: unknown[]) => {
    calls.push({ fn, args });
    return ret;
  };
const DELETE = { __delete: true };

vi.mock('firebase/firestore', () => ({
  doc: (_db: unknown, ...path: string[]) => ({ path: path.join('/') }),
  collection: (_db: unknown, path: string) => ({ path }),
  updateDoc: rec('updateDoc', Promise.resolve()),
  setDoc: rec('setDoc', Promise.resolve()),
  addDoc: rec('addDoc', Promise.resolve({ id: 'new' })),
  deleteDoc: rec('deleteDoc', Promise.resolve()),
  deleteField: () => DELETE,
  serverTimestamp: () => 'TS',
}));
vi.mock('firebase/functions', () => ({
  httpsCallable: (_f: unknown, name: string) => async (data: unknown) => {
    calls.push({ fn: `call:${name}`, args: [data] });
    return { data: { memberId: 'm1', token: 't' } };
  },
}));
vi.mock('../../lib/firebase', () => ({ db: {}, functions: {} }));

const { membersRepo, placesRepo, settingsRepo, viewersRepo, invitesApi } = await import('./repos');

beforeEach(() => {
  calls.length = 0;
});

describe('membersRepo.update', () => {
  it('rejects an empty name without calling Firestore', async () => {
    await expect(membersRepo.update('m1', { name: '  ' })).rejects.toThrow();
    expect(calls).toHaveLength(0);
  });

  it('writes trimmed values and deletes cleared optional fields', async () => {
    await membersRepo.update('m1', { name: ' Аня ', phone: '', email: 'A@B.com' });
    expect(calls).toEqual([
      {
        fn: 'updateDoc',
        args: [
          { path: 'members/m1' },
          {
            name: 'Аня',
            email: 'a@b.com',
            phone: DELETE,
            avatar: DELETE,
            color: DELETE,
            home: DELETE,
            work: DELETE,
            places: DELETE,
          },
        ],
      },
    ]);
  });
});

describe('placesRepo', () => {
  const input = { name: ' Beach ', icon: '🏖️', lat: 32, lng: 34 };

  it('create validates and adds without undefined fields', async () => {
    await placesRepo.create(input);
    expect(calls).toEqual([
      {
        fn: 'addDoc',
        args: [{ path: 'places' }, { name: 'Beach', icon: '🏖️', lat: 32, lng: 34 }],
      },
    ]);
  });

  it('rejects radius 10 without calling Firestore', async () => {
    await expect(placesRepo.create({ ...input, radiusM: 10 })).rejects.toThrow();
    expect(calls).toHaveLength(0);
  });

  it('update replaces the whole doc; remove deletes', async () => {
    await placesRepo.update('p1', input);
    await placesRepo.remove('p1');
    expect(calls.map((c) => c.fn)).toEqual(['setDoc', 'deleteDoc']);
  });
});

describe('settingsRepo', () => {
  it('saves the family place radius to settings/family', async () => {
    await settingsRepo.setPlaceRadius(300);
    expect(calls).toEqual([{ fn: 'setDoc', args: [{ path: 'settings/family' }, { placeRadiusM: 300 }] }]);
  });

  it('rejects a radius outside 30–5000 without calling Firestore', async () => {
    await expect(settingsRepo.setPlaceRadius(10)).rejects.toThrow();
    expect(calls).toHaveLength(0);
  });
});

describe('viewersRepo', () => {
  it('add lowercases the email and stores role viewer', async () => {
    await viewersRepo.add(' Foo@Gmail.com ');
    expect(calls).toEqual([
      { fn: 'setDoc', args: [{ path: 'viewers/foo@gmail.com' }, { role: 'viewer', addedAt: 'TS' }] },
    ]);
  });

  it('add rejects an invalid email', async () => {
    await expect(viewersRepo.add('nope')).rejects.toThrow();
    expect(calls).toHaveLength(0);
  });
});

describe('invitesApi', () => {
  it('create calls the createInvite function', async () => {
    expect(await invitesApi.create({ name: 'Аня' })).toEqual({ memberId: 'm1', token: 't' });
    expect(calls).toEqual([{ fn: 'call:createInvite', args: [{ name: 'Аня' }] }]);
  });
});
