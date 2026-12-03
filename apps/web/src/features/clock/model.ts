import { haversineMeters, resolveSlot, type Place } from '@family-clock/shared';
import type { TFunction } from 'i18next';
import { relativeTime } from '../../i18n';
import type { FamilyEntry } from '../data/family';
import { memberColor } from '../members/colors';
import { inTransit, transitLabel } from '../members/transit';

export interface DialSlot {
  key: string;
  icon: string;
  /** One or two short lines under the icon (truncated by the face); `title` has the full text. */
  lines: string[];
  title: string;
}

export interface ClockHand {
  id: string;
  name: string;
  avatar?: string | undefined;
  color: string;
  angle: number;
  length: number;
  stale: boolean;
  title: string;
}

const HOME_COUNTRY = 'IL';
/** Cached place info this far from the current fix is stale for the place name; the city still holds. */
const PLACE_INFO_RADIUS_M = 300;
/** More slots than this and the rim gets cramped: "elsewhere" slots merge into cities. */
const MAX_SLOTS = 12;
const LENGTHS = [245, 180, 115]; // neighbours in a slot sit at different depths, so heads rarely cover each other
/** Hands sharing a slot spread over at most this fraction of the slot, and never closer than SPREAD_DEG. */
const SPREAD_SHARE = 0.85;
const SPREAD_DEG = 26;

function elsewhere(entry: FamilyEntry, withPlace: boolean, t: TFunction): DialSlot {
  const info = entry.member.placeInfo;
  const loc = entry.location!;
  const near = info && haversineMeters(info, loc) <= PLACE_INFO_RADIUS_M;
  const abroad = !!info?.countryCode && info.countryCode !== HOME_COUNTRY;
  const area = abroad ? [info?.country, info?.city].filter(Boolean).join(', ') : (info?.city ?? '');
  const place = withPlace && near ? info?.placeName : undefined;
  const lines = [area, place].filter((s): s is string => !!s);
  if (lines.length === 0) {
    return slot('somewhere', '🧭', t('slots.somewhere'));
  }
  return {
    key: `at:${abroad ? info!.countryCode : ''}|${area}|${place ?? ''}`,
    icon: abroad ? '✈️' : place ? '📍' : '🏙️',
    lines,
    title: lines.join(' · '),
  };
}

export type ClockMode = 'places' | 'world';

const slot = (key: string, icon: string, text: string): DialSlot => ({
  key,
  icon,
  lines: [text],
  title: text,
});

/** Places mode: the family's own places, always on the dial. */
function placesDial(places: Place[], t: TFunction): DialSlot[] {
  return [
    slot('home', '🏠', t('slots.home')),
    slot('work', '💼', t('slots.work')),
    ...[...places]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((p) => slot(`place:${p.id}`, p.icon, p.name)),
  ];
}

/**
 * Each member's slot key (as of their last fix) and the dial that holds them. Places mode: home, work,
 * special places, else somewhere / abroad. World mode: the real country, city and place for everyone.
 */
function assign(entries: FamilyEntry[], places: Place[], t: TFunction, mode: ClockMode, withPlace: boolean) {
  const extra = new Map<string, DialSlot>();
  const add = (s: DialSlot) => (extra.set(s.key, s), s.key);
  const keys = entries.map((e) => {
    if (!e.location) return 'unavailable';
    if (!e.stale && inTransit(e.location)) {
      const { head, city } = transitLabel(e.member, e.location, t);
      const lines = city ? [head, `(${city})`] : [head];
      return add({ key: `transit:${lines.join('|')}`, icon: '🚗', lines, title: lines.join(' ') });
    }
    if (mode === 'world') return add(elsewhere(e, withPlace, t));
    // Where they were at the fix time, so a stale member still points at where they were last seen.
    const s = resolveSlot(e.member, e.location, places, e.location.tst * 1000);
    if (s.kind === 'home' || s.kind === 'work') return s.kind;
    if (s.kind === 'place' && places.some((p) => p.id === s.placeId)) return `place:${s.placeId}`;
    const code = e.member.placeInfo?.countryCode;
    return code && code !== HOME_COUNTRY
      ? add(slot('abroad', '✈️', t('slots.abroad')))
      : add(slot('somewhere', '🧭', t('slots.somewhere')));
  });
  const dial = mode === 'places' ? placesDial(places, t) : [];
  const sortedExtra = [...extra.values()].sort((a, b) => a.title.localeCompare(b.title));
  const unavailable = keys.includes('unavailable') ? [slot('unavailable', '❓', t('slots.unavailable'))] : [];
  return { dial: [...dial, ...sortedExtra, ...unavailable], keys };
}

export function buildClock(
  entries: FamilyEntry[],
  places: Place[],
  t: TFunction,
  nowMs: number,
  mode: ClockMode = 'places',
) {
  let { dial, keys } = assign(entries, places, t, mode, true);
  if (dial.length > MAX_SLOTS) ({ dial, keys } = assign(entries, places, t, mode, false));

  const step = 360 / dial.length;
  const groups = new Map<string, number[]>();
  keys.forEach((k, i) => groups.set(k, [...(groups.get(k) ?? []), i]));

  const hands: ClockHand[] = entries.map((e, i) => {
    const key = keys[i]!;
    const slotOf = dial.find((s) => s.key === key)!;
    const group = groups.get(key)!;
    const k = group.indexOf(i);
    const spread = Math.min(step * SPREAD_SHARE, (group.length - 1) * SPREAD_DEG);
    const offset = group.length > 1 ? (k / (group.length - 1) - 0.5) * spread : 0;
    const seen =
      e.location && e.stale
        ? ` · ${t('status.lastSeen', { time: relativeTime(e.location.tst * 1000, nowMs) })}`
        : '';
    return {
      id: e.member.id,
      name: e.member.name,
      avatar: e.member.avatar,
      color: memberColor(e.member),
      angle: dial.indexOf(slotOf) * step + offset,
      length: LENGTHS[k % LENGTHS.length]!,
      stale: e.stale,
      title: `${e.member.name} — ${slotOf.title}${seen}`,
    };
  });
  return { dial, hands };
}
