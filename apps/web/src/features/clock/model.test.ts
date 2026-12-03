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
  mode: 'places' | 'types' = 'places',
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

  it('in Israel: a slot with the city and the place, no country', () => {
    const { dial, hands } = clock([m('a', 'Аня', { placeInfo: tlvCafe() })], { a: at(32.08, 34.78) });
    const slot = dial.at(-1)!;
    expect(slot).toMatchObject({ icon: '📍', lines: ['Тель-Авив', 'Cafe Xoxo'] });
    expect(hands[0]!.angle).toBe((360 / 3) * 2);
  });

  it('abroad: country, city and place', () => {
    const rome = info(41.89, 12.49, {
      city: 'Рим',
      country: 'Италия',
      countryCode: 'IT',
      placeName: 'Колизей',
    });
    const { dial } = clock([m('a', 'Аня', { placeInfo: rome })], { a: at(41.89, 12.49) });
    expect(dial.at(-1)).toMatchObject({ icon: '✈️', lines: ['Италия, Рим', 'Колизей'] });
  });

  it('place info far from the current fix keeps only the city', () => {
    const { dial } = clock([m('a', 'Аня', { placeInfo: tlvCafe() })], { a: at(32.1, 34.78) });
    expect(dial.at(-1)).toMatchObject({ icon: '🏙️', lines: ['Тель-Авив'] });
  });

  it('no place info yet: one "somewhere" slot', () => {
    const { dial } = clock([m('a', 'Аня')], { a: at(32.5, 35) });
    expect(dial.at(-1)).toMatchObject({ key: 'somewhere', icon: '🧭', lines: ['Где-то'] });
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
  });

  it('too many places on the dial merge into cities', () => {
    const members = Array.from({ length: 12 }, (_, i) =>
      m(`m${i}`, `M${i}`, { placeInfo: { ...tlvCafe(32 + i / 100, 34.78), placeName: `Cafe ${i}` } }),
    );
    const locations = Object.fromEntries(members.map((x, i) => [x.id, at(32 + i / 100, 34.78)]));
    const { dial } = clock(members, locations);
    expect(dial.map((s) => s.key)).toEqual(['home', 'work', expect.stringContaining('Тель-Авив')]);
  });

  it('each hand carries the member color', () => {
    const { hands } = clock([m('a', 'Аня', { home, color: '#a3306b' }), m('b', 'Боря', { home })], {
      a: at(31, 34),
      b: at(31, 34),
    });
    expect(hands.find((h) => h.id === 'a')!.color).toBe('#a3306b');
    expect(hands.find((h) => h.id === 'b')!.color).toBe(memberColor({ id: 'b' }));
  });

  describe('types mode', () => {
    const rome = info(41.89, 12.49, {
      city: 'Рим',
      country: 'Италия',
      countryCode: 'IT',
      placeName: 'Колизей',
    });
    const members = [
      m('h', 'Дом', { home }),
      m('p', 'Пляж', {}),
      m('i', 'Израиль', { placeInfo: tlvCafe() }),
      m('a', 'Абroad', { placeInfo: rome }),
      m('u', 'Нет'),
    ];
    const locations = {
      h: at(31, 34),
      p: at(32.05, 34.75),
      i: at(32.08, 34.78),
      a: at(41.89, 12.49),
    };

    it('dial: Home, Work, Special place, In Israel, Abroad, then Unavailable when needed', () => {
      const { dial } = clock(members, locations, [beach], 'types');
      expect(dial.map((s) => s.key)).toEqual(['home', 'work', 'special', 'israel', 'abroad', 'unavailable']);
      expect(dial.map((s) => s.icon)).toEqual(['🏠', '💼', '⭐', '📍', '✈️', '❓']);
    });

    it('each member points at their type', () => {
      const { dial, hands } = clock(members, locations, [beach], 'types');
      const slotOf = (id: string) =>
        dial[Math.round(hands.find((h) => h.id === id)!.angle / (360 / dial.length))]!.key;
      expect(['h', 'p', 'i', 'a', 'u'].map(slotOf)).toEqual([
        'home',
        'special',
        'israel',
        'abroad',
        'unavailable',
      ]);
    });

    it('unknown country counts as Israel', () => {
      const { dial, hands } = clock([m('x', 'X')], { x: at(32.5, 35) }, [], 'types');
      expect(dial[Math.round(hands[0]!.angle / (360 / dial.length))]!.key).toBe('israel');
    });
  });
});
