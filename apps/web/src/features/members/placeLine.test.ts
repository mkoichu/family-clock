import type { Location, Member, Place } from '@family-clock/shared';
import type { TFunction } from 'i18next';
import { describe, expect, it } from 'vitest';
import type { FamilyEntry } from '../data/family';
import { placeLine } from './placeLine';

const t = ((k: string) => k) as unknown as TFunction;
const loc: Location = { lat: 32, lng: 34.8, tst: 1 };
const beach: Place = { id: 'b', name: 'Beach', icon: '🏖️', lat: 32, lng: 34.8 };
const member: Member = {
  id: 'm',
  name: 'Аня',
  status: 'active',
  places: [{ id: 'g', name: 'Gym', address: 'x', lat: 32, lng: 34.8 }],
};
const entry = (patch: Partial<FamilyEntry>): FamilyEntry => ({
  member,
  location: loc,
  slot: { kind: 'lost' },
  lastSlot: { kind: 'travel' },
  place: null,
  stale: false,
  ...patch,
});

describe('placeLine', () => {
  it('no location: unavailable', () =>
    expect(placeLine(entry({ location: null }), [], t).text).toBe('status.unavailable'));

  it('driving: travel label, even inside a place circle', () =>
    expect(
      placeLine(entry({ location: { ...loc, vel: 80 }, lastSlot: { kind: 'home' } }), [], t).text,
    ).toMatch(/^🚗 slots.travel/));

  it('a stale member still says where they were last seen', () =>
    expect(
      placeLine(entry({ stale: true, location: { ...loc, vel: 80 }, lastSlot: { kind: 'home' } }), [], t),
    ).toEqual({
      text: '🏠 slots.home',
    }));

  it('work, own place and shared place', () => {
    expect(placeLine(entry({ lastSlot: { kind: 'work' } }), [], t).text).toBe('💼 slots.work');
    expect(placeLine(entry({ lastSlot: { kind: 'own', id: 'g' } }), [], t).text).toBe('📍 Gym');
    expect(placeLine(entry({ lastSlot: { kind: 'place', placeId: 'b' } }), [beach], t).text).toBe('🏖️ Beach');
  });

  it('an own place shows its chosen icon', () => {
    const m = {
      ...entry({}).member,
      places: [{ id: 'g', name: 'Gym', icon: '🏋️', address: 'x', lat: 1, lng: 1 }],
    };
    expect(placeLine(entry({ member: m, lastSlot: { kind: 'own', id: 'g' } }), [], t).text).toBe('🏋️ Gym');
  });

  it('a removed place or own place falls back to the looked-up place, then city, then somewhere', () => {
    const info = { lat: 32, lng: 34.8, at: 1, city: 'Хайфа' };
    const withInfo = (extra: object) => ({ ...member, placeInfo: { ...info, ...extra } });
    expect(
      placeLine(
        entry({
          member: withInfo({ placeName: 'Café', photoUri: 'https://p' }),
          lastSlot: { kind: 'place', placeId: 'gone' },
        }),
        [],
        t,
      ),
    ).toEqual({ text: '📍 Café, Хайфа', photoUri: 'https://p' });
    expect(
      placeLine(entry({ member: withInfo({}), lastSlot: { kind: 'own', id: 'gone' } }), [], t).text,
    ).toBe('🏙️ Хайфа');
    expect(placeLine(entry({}), [], t).text).toBe('🧭 slots.somewhere');
  });
});
