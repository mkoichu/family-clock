import type { Location, Member, Place } from '@family-clock/shared';
import { describe, expect, it } from 'vitest';
import { buildFamily, parseMember } from './family';

const NOW = 1_800_000_000_000;
const fresh = (lat: number, lng: number): Location => ({ lat, lng, tst: NOW / 1000 - 60 });
const beach: Place = { id: 'b', name: 'Beach', icon: '🏖️', lat: 32.05, lng: 34.75, radiusM: 500 };
const m = (id: string, name: string, status: Member['status'] = 'active'): Member => ({ id, name, status });

describe('buildFamily', () => {
  const members = [m('2', 'Яна'), m('1', 'Аня'), m('3', 'Invited', 'invited'), m('4', 'Gone', 'revoked')];

  it('keeps only active members, sorted by name', () => {
    expect(buildFamily(members, {}, [], NOW).map((e) => e.member.name)).toEqual(['Аня', 'Яна']);
  });

  it('a member without a location is lost and stale', () => {
    const [entry] = buildFamily([m('1', 'Аня')], {}, [], NOW);
    expect(entry).toMatchObject({ location: null, slot: { kind: 'lost' }, place: null, stale: true });
  });

  it('a member inside a special place gets that place', () => {
    const [entry] = buildFamily([m('1', 'Аня')], { '1': fresh(32.05, 34.75) }, [beach], NOW);
    expect(entry).toMatchObject({ slot: { kind: 'place', placeId: 'b' }, place: beach, stale: false });
  });

  it("uses the family radius (not the place's old one) and remembers the slot at the time of the fix", () => {
    const lastHour = { lat: 32.0527, lng: 34.75, tst: (NOW - 120 * 60_000) / 1000 }; // ≈ 300 m from the beach
    const [narrow] = buildFamily([m('1', 'Аня')], { '1': lastHour }, [beach], NOW, {}, 150);
    expect(narrow).toMatchObject({ slot: { kind: 'lost' }, lastSlot: { kind: 'travel' } });
    const [wide] = buildFamily([m('1', 'Аня')], { '1': lastHour }, [beach], NOW, {}, 400);
    expect(wide).toMatchObject({ slot: { kind: 'lost' }, lastSlot: { kind: 'place', placeId: 'b' } });
    expect(buildFamily([m('1', 'Аня')], {}, [], NOW)[0]!.lastSlot).toBeNull();
  });

  it('recomputes staleness from now', () => {
    const loc = fresh(33, 35);
    expect(buildFamily([m('1', 'A')], { '1': loc }, [], NOW)[0]!.stale).toBe(false);
    expect(buildFamily([m('1', 'A')], { '1': loc }, [], NOW + 31 * 60_000)[0]!.stale).toBe(true);
  });

  it("attaches each member's current place info from the live store", () => {
    const info = { lat: 32, lng: 34.8, city: 'Тель-Авив', at: NOW };
    const [entry] = buildFamily([m('1', 'Аня')], {}, [], NOW, { '1': info });
    expect(entry!.member.placeInfo).toEqual(info);
  });
});

describe('parseMember', () => {
  const home = { address: 'Home st 1', lat: 32, lng: 34.8 };
  const own = { id: 'g', name: 'Gym', address: 'Gym st 2', lat: 32.1, lng: 34.8 };

  it('keeps a well-formed member', () => {
    expect(parseMember('1', { name: 'Аня', status: 'active', home, places: [own] })).toEqual({
      id: '1',
      name: 'Аня',
      status: 'active',
      home,
      places: [own],
    });
  });

  it('rejects a member without a name or a known status', () => {
    expect(parseMember('1', { status: 'active' })).toBeNull();
    expect(parseMember('1', { name: 'Аня', status: 'boss' })).toBeNull();
  });

  it('drops malformed home, work and own places instead of crashing every screen', () => {
    const raw = { name: 'Аня', status: 'active', home: 'x', work: { lat: 'a' }, places: [null, own, 7] };
    const member = parseMember('1', raw)!;
    expect(member).toEqual({ id: '1', name: 'Аня', status: 'active', places: [own] });
    expect(() => buildFamily([member], { '1': fresh(32, 34.8) }, [], NOW)).not.toThrow();
  });

  it('drops a places field that is not a list', () => {
    expect(parseMember('1', { name: 'Аня', status: 'active', places: { a: 1 } })).not.toHaveProperty(
      'places',
    );
  });
});
