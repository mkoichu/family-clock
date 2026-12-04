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
  it('the dial shows only places where someone is', () => {
    expect(clock([], {}, [beach]).dial).toEqual([]);
    const { dial } = clock(
      [m('a', 'Аня', { home }), m('b', 'Боря')],
      { a: at(31, 34), b: at(32.05, 34.75) },
      [beach],
    );
    expect(dial.map((s) => s.key)).toEqual(['home', 'place:b']);
    expect(dial[0]).toMatchObject({ icon: '🏠', lines: ['Дома'] });
  });

  it("a member's own place is a dial slot named after it, apart from other people's places of the same name", () => {
    const gym = (id: string, lat: number) => ({ id, name: 'Спортзал', address: 'x', lat, lng: 34 });
    const { dial, hands } = clock(
      [m('a', 'Аня', { places: [gym('g', 32.1)] }), m('b', 'Боря', { places: [gym('g', 32.2)] })],
      { a: at(32.1, 34), b: at(32.2, 34) },
    );
    expect(dial.map((s) => [s.key, s.icon, s.lines])).toEqual([
      ['own:a:g', '📍', ['Спортзал']],
      ['own:b:g', '📍', ['Спортзал']],
    ]);
    expect(hands.map((h) => h.angle)).toEqual([0, 180]);
  });

  it('a member at home points at Home', () => {
    const { hands } = clock([m('a', 'Аня', { home })], { a: at(31, 34) });
    expect(hands[0]).toMatchObject({ id: 'a', angle: 0, stale: false });
    expect(hands[0]!.title).toContain('Аня');
    expect(hands[0]!.title).toContain('Дома');
  });

  it('elsewhere in Israel: one "somewhere" slot, added only when needed', () => {
    const { dial, hands } = clock([m('a', 'Аня', { placeInfo: tlvCafe() })], { a: at(32.08, 34.78) });
    expect(dial.map((s) => s.key)).toEqual(['somewhere']);
    expect(dial[0]).toMatchObject({ icon: '🧭', lines: ['Где-то'] });
    expect(hands[0]!.angle).toBe(0);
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

  it("'Unavailable' sits at the bottom (six o'clock) or the slot nearest it; slots stay evenly spaced", () => {
    const angleOf = (n: number) => {
      const places = Array.from({ length: n - 1 }, (_, i) => ({
        ...beach,
        id: `p${i}`,
        name: `P${i}`,
        lat: i,
      }));
      const members = [m('u', 'Нет'), ...places.map((p) => m(p.id, p.id))];
      const locations = Object.fromEntries(places.map((p) => [p.id, at(p.lat, p.lng)]));
      const { dial, hands } = clock(members, locations, places);
      expect(dial).toHaveLength(n);
      return hands.find((h) => h.id === 'u')!.angle;
    };
    expect(angleOf(4)).toBe(180);
    expect(angleOf(6)).toBe(180);
    expect(angleOf(3)).toBe(120); // odd: the slot closest to the bottom
    expect(angleOf(5)).toBe(144);
  });

  it('a stale member points where last seen, marked stale', () => {
    const { hands } = clock([m('a', 'Аня', { home })], { a: at(31, 34, 120) });
    expect(hands[0]).toMatchObject({ angle: 0, stale: true });
    expect(hands[0]!.title).toMatch(/Последний раз/);
  });

  it('members at the same place share one slot: close together, at different lengths', () => {
    const members = ['a', 'b', 'c'].map((id) => m(id, id, { home }));
    const { dial, hands } = clock(members, { a: at(31, 34), b: at(31, 34), c: at(31, 34) });
    expect(dial).toHaveLength(1);
    const off = (angle: number) => Math.abs(((angle + 540) % 360) - 180);
    expect(new Set(hands.map((h) => h.angle)).size).toBe(3);
    for (const h of hands) expect(off(h.angle)).toBeLessThanOrEqual(15); // grouped, not scattered
    expect(hands[0]!.length).not.toBe(hands[1]!.length);
    expect(hands[1]!.length).not.toBe(hands[2]!.length);
    expect(Math.max(...hands.map((h) => h.length))).toBeGreaterThanOrEqual(230); // long, easy-to-follow hands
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

  describe('cities mode: only the city, and the country when abroad', () => {
    const world = (members: Member[], locations: Record<string, Location>, places: Place[] = []) =>
      clock(members, locations, places, 'world');

    it('in Israel: just the city', () => {
      const { dial, hands } = world([m('a', 'Аня', { placeInfo: tlvCafe() })], { a: at(32.08, 34.78) });
      expect(dial).toEqual([expect.objectContaining({ icon: '🏙️', lines: ['Тель-Авив'] })]);
      expect(hands[0]!.angle).toBe(0);
    });

    it('abroad: country and city', () => {
      const { dial } = world([m('a', 'Аня', { placeInfo: rome })], { a: at(41.89, 12.49) });
      expect(dial[0]).toMatchObject({ icon: '✈️', lines: ['Италия, Рим'] });
    });

    it('at home, in a special place or at another cafe in the same city: one city slot', () => {
      const members = [
        m('a', 'Аня', { home, placeInfo: tlvCafe(31, 34) }),
        m('b', 'Боря', { placeInfo: { ...tlvCafe(), placeName: 'Другое кафе' } }),
      ];
      const { dial } = world(members, { a: at(31, 34), b: at(32.08, 34.78) }, [beach]);
      expect(dial.map((s) => s.lines)).toEqual([['Тель-Авив']]);
    });

    it('no city yet: one "somewhere" slot; no location: "Unavailable"', () => {
      const { dial } = world([m('a', 'Аня'), m('b', 'Боря')], { a: at(32.5, 35) });
      expect(dial.map((s) => s.key)).toEqual(['somewhere', 'unavailable']);
    });
  });
});
