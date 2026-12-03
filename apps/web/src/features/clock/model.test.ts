import type { Location, Member, Place, PlaceInfo } from '@family-clock/shared';
import { beforeAll, describe, expect, it } from 'vitest';
import i18n from '../../i18n';
import { buildFamily } from '../data/family';
import { memberColor } from '../members/colors';
import { buildClock } from './model';

const NOW = 1_800_000_000_000;
const at = (lat: number, lng: number, agoMin = 1): Location => ({
  lat,
  lng,
  tst: (NOW - agoMin * 60_000) / 1000,
});
const beach: Place = { id: 'b', name: 'Пляж', icon: '🏖️', lat: 32.05, lng: 34.75, radiusM: 500 };
const home = { address: 'Дом', lat: 31, lng: 34 };
const info = (lat: number, lng: number, extra: Partial<PlaceInfo>): PlaceInfo => ({
  lat,
  lng,
  at: NOW,
  ...extra,
});
const tlvCafe = (lat = 32.08, lng = 34.78) =>
  info(lat, lng, { city: 'Тель-Авив', country: 'Израиль', countryCode: 'IL', placeName: 'Cafe Xoxo' });
const rome = info(41.89, 12.49, {
  city: 'Рим',
  country: 'Италия',
  countryCode: 'IT',
  placeName: 'Колизей',
});
const m = (id: string, name: string, extra: Partial<Member> = {}): Member => ({
  id,
  name,
  status: 'active',
  ...extra,
});

const clock = (
  members: Member[],
  locations: Record<string, Location>,
  places: Place[] = [],
  mode: 'places' | 'world' = 'places',
) => buildClock(buildFamily(members, locations, places, NOW), places, i18n.t, NOW, mode);

beforeAll(() => i18n.changeLanguage('ru'));

describe('buildClock', () => {
  it('dial has Home, Work and special places, and no "Lost" or "On the way"', () => {
    const { dial } = clock([], {}, [beach]);
    expect(dial.map((s) => s.key)).toEqual(['home', 'work', 'place:b']);
    expect(dial[0]).toMatchObject({ icon: '🏠', lines: ['Дома'] });
  });

  it('a member at home points at Home', () => {
    const { hands } = clock([m('a', 'Аня', { home })], { a: at(31, 34) });
    expect(hands[0]).toMatchObject({ id: 'a', angle: 0, stale: false });
    expect(hands[0]!.title).toContain('Аня');
    expect(hands[0]!.title).toContain('Дома');
  });

  it('elsewhere in Israel: one "somewhere" slot, added only when needed', () => {
    const { dial, hands } = clock([m('a', 'Аня', { placeInfo: tlvCafe() })], { a: at(32.08, 34.78) });
    expect(dial.map((s) => s.key)).toEqual(['home', 'work', 'somewhere']);
    expect(dial.at(-1)).toMatchObject({ icon: '🧭', lines: ['Где-то'] });
    expect(hands[0]!.angle).toBe((360 / 3) * 2);
  });

  it('abroad: one "abroad" slot', () => {
    const { dial } = clock([m('a', 'Аня', { placeInfo: rome })], { a: at(41.89, 12.49) });
    expect(dial.at(-1)).toMatchObject({ key: 'abroad', icon: '✈️', lines: ['За границей'] });
  });

  it('a member without any location points at "Unavailable", which appears only when needed', () => {
    expect(clock([], {}).dial.map((s) => s.key)).not.toContain('unavailable');
    const { dial, hands } = clock([m('a', 'Аня')], {});
    expect(dial.at(-1)).toMatchObject({ key: 'unavailable', icon: '❓', lines: ['Недоступно'] });
    expect(hands[0]).toMatchObject({ id: 'a', angle: (360 / dial.length) * (dial.length - 1) });
    expect(hands[0]!.title).toBe('Аня — Недоступно');
  });

  it('a stale member points where last seen, marked stale', () => {
    const { hands } = clock([m('a', 'Аня', { home })], { a: at(31, 34, 120) });
    expect(hands[0]).toMatchObject({ angle: 0, stale: true });
    expect(hands[0]!.title).toMatch(/Последний раз/);
  });

  it('members at the same place share one slot; their hands spread inside it at different lengths', () => {
    const members = ['a', 'b', 'c'].map((id) => m(id, id, { placeInfo: tlvCafe() }));
    const { dial, hands } = clock(members, { a: at(32.08, 34.78), b: at(32.08, 34.78), c: at(32.08, 34.78) });
    expect(dial).toHaveLength(3);
    const step = 360 / dial.length;
    const center = step * 2;
    expect(new Set(hands.map((h) => h.angle)).size).toBe(3);
    for (const h of hands) expect(Math.abs(h.angle - center)).toBeLessThanOrEqual(step * 0.35);
    expect(hands[0]!.length).not.toBe(hands[1]!.length);
    expect(hands[1]!.length).not.toBe(hands[2]!.length);
    expect(Math.max(...hands.map((h) => h.length))).toBeGreaterThanOrEqual(240); // long, easy-to-follow hands
  });

  it('each hand carries the member color', () => {
    const { hands } = clock([m('a', 'Аня', { home, color: '#a3306b' }), m('b', 'Боря', { home })], {
      a: at(31, 34),
      b: at(31, 34),
    });
    expect(hands.find((h) => h.id === 'a')!.color).toBe('#a3306b');
    expect(hands.find((h) => h.id === 'b')!.color).toBe(memberColor({ id: 'b' }));
  });

  describe('on the road (fresh fix at 30 km/h or more)', () => {
    const driving = (agoMin = 1): Location => ({ ...at(32.2, 34.85, agoMin), vel: 90, cog: 45 });
    const near = { ...tlvCafe(32.1, 34.8), placeName: 'Cafe' }; // ~13 km back: the city still counts

    it.each(['places', 'world'] as const)(
      '%s mode: 🚗 "В дороге", the direction and the city passed',
      (mode) => {
        const { dial, hands } = clock([m('a', 'Аня', { home, placeInfo: near })], { a: driving() }, [], mode);
        const slot = dial.find((s) => s.icon === '🚗')!;
        expect(slot.lines).toEqual(['В дороге ↗ СВ', '(Тель-Авив)']);
        expect(hands[0]!.title).toBe('Аня — В дороге ↗ СВ (Тель-Авив)');
      },
    );

    it('a far-away last city is left out; a stale fix is not "on the road"', () => {
      const rome = { ...tlvCafe(41.9, 12.5) };
      expect(clock([m('a', 'Аня', { placeInfo: rome })], { a: driving() }).dial.at(-1)!.lines).toEqual([
        'В дороге ↗ СВ',
      ]);
      expect(clock([m('a', 'Аня')], { a: driving(120) }).dial.map((s) => s.icon)).not.toContain('🚗');
    });
  });

  describe('world mode: where on earth, not which kind of place', () => {
    const world = (members: Member[], locations: Record<string, Location>, places: Place[] = []) =>
      clock(members, locations, places, 'world');

    it('in Israel: a slot with the city and the place, no country', () => {
      const { dial, hands } = world([m('a', 'Аня', { placeInfo: tlvCafe() })], { a: at(32.08, 34.78) });
      expect(dial).toHaveLength(1);
      expect(dial[0]).toMatchObject({ icon: '📍', lines: ['Тель-Авив', 'Cafe Xoxo'] });
      expect(hands[0]!.angle).toBe(0);
    });

    it('abroad: country, city and place', () => {
      const { dial } = world([m('a', 'Аня', { placeInfo: rome })], { a: at(41.89, 12.49) });
      expect(dial[0]).toMatchObject({ icon: '✈️', lines: ['Италия, Рим', 'Колизей'] });
    });

    it('at home or in a special place it still shows the real city, not the label', () => {
      const atHome = { ...tlvCafe(31, 34), placeName: 'Улица Герцля' };
      const { dial } = world([m('a', 'Аня', { home, placeInfo: atHome })], { a: at(31, 34) }, [beach]);
      expect(dial.map((s) => s.lines)).toEqual([['Тель-Авив', 'Улица Герцля']]);
    });

    it('place info far from the current fix keeps only the city', () => {
      const { dial } = world([m('a', 'Аня', { placeInfo: tlvCafe() })], { a: at(32.1, 34.78) });
      expect(dial[0]).toMatchObject({ icon: '🏙️', lines: ['Тель-Авив'] });
    });

    it('no place info yet: one "somewhere" slot; no location: "Unavailable"', () => {
      const { dial } = world([m('a', 'Аня'), m('b', 'Боря')], { a: at(32.5, 35) });
      expect(dial.map((s) => s.key)).toEqual(['somewhere', 'unavailable']);
    });

    it('too many places on the dial merge into cities', () => {
      const members = Array.from({ length: 14 }, (_, i) =>
        m(`m${i}`, `M${i}`, { placeInfo: { ...tlvCafe(32 + i / 100, 34.78), placeName: `Cafe ${i}` } }),
      );
      const locations = Object.fromEntries(members.map((x, i) => [x.id, at(32 + i / 100, 34.78)]));
      const { dial } = world(members, locations);
      expect(dial.map((s) => s.key)).toEqual([expect.stringContaining('Тель-Авив')]);
    });
  });
});
