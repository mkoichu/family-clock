import { describe, expect, it } from 'vitest';
import {
  buildDial,
  DEFAULT_PLACE_RADIUS_M,
  isStale,
  resolveSlot,
  sameSlot,
  slotAngle,
  STALE_MS,
  type ClockSlot,
} from './clock';
import type { Location, Member, Place } from './types';

const NOW = 1_800_000_000_000;
const fresh = (lat: number, lng: number): Location => ({ lat, lng, tst: NOW / 1000 - 60 });
const home = { address: 'Home', lat: 32.0, lng: 34.8 };
const work = { address: 'Work', lat: 32.1, lng: 34.9 };
const m: Member = { id: 'm1', name: 'Аня', status: 'active', home, work };
const bPlace: Place = { id: 'b', name: 'Beach', icon: '🏖️', lat: 32.05, lng: 34.75, radiusM: 500 };
const aPlace: Place = { id: 'a', name: 'Aquarium', icon: '🐠', lat: 31.9, lng: 34.7, radiusM: 150 };
const aroundHome: Place = {
  id: 'nb',
  name: 'Neighbourhood',
  icon: '🏘️',
  lat: 32.0,
  lng: 34.8,
  radiusM: 2000,
};

describe('isStale', () => {
  it('null location is stale', () => expect(isStale(null, NOW)).toBe(true));
  it('29 min old is fresh', () =>
    expect(isStale({ lat: 0, lng: 0, tst: (NOW - 29 * 60_000) / 1000 }, NOW)).toBe(false));
  it('31 min old is stale', () =>
    expect(isStale({ lat: 0, lng: 0, tst: (NOW - 31 * 60_000) / 1000 }, NOW)).toBe(true));
  it('STALE_MS is 30 minutes', () => expect(STALE_MS).toBe(30 * 60 * 1000));
});

describe('resolveSlot', () => {
  it('lost when location null', () => {
    expect(resolveSlot(m, null, [], NOW)).toEqual({ kind: 'lost' });
  });

  it('lost when tst older than 30 min', () => {
    expect(resolveSlot(m, { ...home, tst: (NOW - 31 * 60_000) / 1000 }, [], NOW)).toEqual({ kind: 'lost' });
  });

  it('home within 150 m of home', () => {
    expect(resolveSlot(m, fresh(32.001, 34.8), [], NOW)).toEqual({ kind: 'home' });
  });

  it('home wins when home is inside a special place', () => {
    expect(resolveSlot(m, fresh(32.0, 34.8), [aroundHome], NOW)).toEqual({ kind: 'home' });
  });

  it('home or work with its own radius uses it instead of the family radius', () => {
    const far = fresh(32.004, 34.8); // ~445 m north of home
    expect(resolveSlot(m, far, [], NOW)).toEqual({ kind: 'travel' });
    expect(resolveSlot({ ...m, home: { ...home, customRadiusM: 500 } }, far, [], NOW)).toEqual({
      kind: 'home',
    });
    expect(resolveSlot({ ...m, home: { ...home, customRadiusM: 50 } }, fresh(32.001, 34.8), [], NOW)).toEqual(
      {
        kind: 'travel',
      },
    );
  });

  it('work within 150 m of work', () => {
    expect(resolveSlot(m, fresh(32.1, 34.9), [], NOW)).toEqual({ kind: 'work' });
  });

  it('special place when inside its radius', () => {
    expect(resolveSlot(m, fresh(32.05, 34.75), [aPlace, bPlace], NOW)).toEqual({
      kind: 'place',
      placeId: 'b',
    });
  });

  it('nearest of two overlapping places wins', () => {
    const near: Place = { ...bPlace, id: 'near', lat: 32.0501 };
    expect(resolveSlot(m, fresh(32.0501, 34.75), [bPlace, near], NOW)).toEqual({
      kind: 'place',
      placeId: 'near',
    });
  });

  it("one family radius for home, work and every place; the place's own old radius is ignored", () => {
    const near = fresh(32.0027, 34.8); // ≈ 300 m from home
    expect(resolveSlot(m, near, [], NOW)).toEqual({ kind: 'travel' }); // default 150 m
    expect(resolveSlot(m, near, [], NOW, 400)).toEqual({ kind: 'home' });
    const byAquarium = fresh(31.9027, 34.7); // ≈ 300 m from a place saved with radiusM 150
    expect(resolveSlot(m, byAquarium, [aPlace], NOW, 400)).toEqual({ kind: 'place', placeId: 'a' });
    expect(DEFAULT_PLACE_RADIUS_M).toBe(150);
  });

  it('overlaps: home beats work, and work beats a shared place', () => {
    const neighbour: Member = { ...m, work: { address: 'Next door', lat: 32.0009, lng: 34.8 } }; // 100 m away
    expect(resolveSlot(neighbour, fresh(32.0005, 34.8), [aroundHome], NOW)).toEqual({ kind: 'home' });
    const office: Place = { ...aroundHome, id: 'office', lat: 32.1, lng: 34.9 };
    expect(resolveSlot(m, fresh(32.1, 34.9), [office], NOW, 1000)).toEqual({ kind: 'work' });
  });

  it("a member's own places come after home and work but before the shared places", () => {
    const gym = { id: 'g1', name: 'Спортзал', address: 'Herzl 1', lat: 32.05, lng: 34.75 }; // same spot as the beach
    const sporty: Member = { ...m, places: [gym, { ...gym, id: 'g2', lat: 32.0001 }] };
    expect(resolveSlot(sporty, fresh(32.05, 34.75), [bPlace], NOW)).toEqual({ kind: 'own', id: 'g1' });
    expect(resolveSlot(sporty, fresh(32.0, 34.8), [bPlace], NOW)).toEqual({ kind: 'home' }); // home still wins
    expect(resolveSlot(m, fresh(32.05, 34.75), [bPlace], NOW)).toEqual({ kind: 'place', placeId: 'b' }); // others unaffected
    const homeIsGym: Member = { ...sporty, home: { address: 'x', lat: 32.05, lng: 34.75 } };
    expect(resolveSlot(homeIsGym, fresh(32.05, 34.75), [], NOW)).toEqual({ kind: 'home' });
  });

  it('travel when matches nothing', () => {
    expect(resolveSlot(m, fresh(33, 35), [aPlace, bPlace], NOW)).toEqual({ kind: 'travel' });
  });

  it('member without home/work still resolves places', () => {
    const bare: Member = { id: 'x', name: 'X', status: 'active' };
    expect(resolveSlot(bare, fresh(32.05, 34.75), [bPlace], NOW)).toEqual({ kind: 'place', placeId: 'b' });
  });
});

describe('sameSlot', () => {
  it('compares own places by id', () => {
    expect(sameSlot({ kind: 'own', id: 'a' }, { kind: 'own', id: 'a' })).toBe(true);
    expect(sameSlot({ kind: 'own', id: 'a' }, { kind: 'own', id: 'b' })).toBe(false);
    expect(sameSlot({ kind: 'own', id: 'a' }, { kind: 'place', placeId: 'a' })).toBe(false);
  });
});

describe('dial', () => {
  const dial = buildDial([bPlace, aPlace]);

  it('buildDial order: home, work, A-place, B-place, travel, lost', () => {
    expect(dial).toEqual<ClockSlot[]>([
      { kind: 'home' },
      { kind: 'work' },
      { kind: 'place', placeId: 'a' },
      { kind: 'place', placeId: 'b' },
      { kind: 'travel' },
      { kind: 'lost' },
    ]);
  });

  it('slotAngle spaces 6 slots at 60°', () => {
    expect(slotAngle(dial, { kind: 'home' })).toBe(0);
    expect(slotAngle(dial, { kind: 'work' })).toBe(60);
    expect(slotAngle(dial, { kind: 'place', placeId: 'b' })).toBe(180);
    expect(slotAngle(dial, { kind: 'lost' })).toBe(300);
  });

  it('slotAngle -1 for deleted place', () => {
    expect(slotAngle(dial, { kind: 'place', placeId: 'gone' })).toBe(-1);
  });
});
