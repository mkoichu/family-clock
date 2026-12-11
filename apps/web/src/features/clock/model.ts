import type { Place } from '@family-clock/shared';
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
const LENGTHS = [235, 175, 115]; // neighbours in a slot sit at different depths, so heads rarely cover each other
/** Hands sharing a slot fan out this far apart, staying grouped around their place. */
const SPREAD_DEG = 15;

/** Cities mode: the city, with the country when abroad. */
function city(entry: FamilyEntry, t: TFunction): DialSlot {
  const info = entry.member.placeInfo;
  if (!info?.city && !info?.country) return slot('somewhere', '🧭', t('slots.somewhere'));
  const abroad = !!info.countryCode && info.countryCode !== HOME_COUNTRY;
  const text = abroad ? [info.country, info.city].filter(Boolean).join(', ') : (info.city ?? info.country!);
  return slot(`city:${text}`, abroad ? '✈️' : '🏙️', text);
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
 * special places, else their city / abroad (somewhere only before the city is known). Cities mode: everyone's city (and country
 * when abroad). Only places where someone is appear on the dial.
 */
function assign(entries: FamilyEntry[], places: Place[], t: TFunction, mode: ClockMode) {
  const extra = new Map<string, DialSlot>();
  const add = (s: DialSlot) => (extra.set(s.key, s), s.key);
  const keys = entries.map((e) => {
    if (!e.location) return 'unavailable';
    if (!e.stale && inTransit(e.location)) {
      const { head, city } = transitLabel(e.member, e.location, t);
      const lines = city ? [head, `(${city})`] : [head];
      return add({ key: `transit:${lines.join('|')}`, icon: '🚗', lines, title: lines.join(' ') });
    }
    if (mode === 'world') return add(city(e, t));
    // Where they were at the fix time, so a stale member still points at where they were last seen.
    const s = e.lastSlot;
    if (s?.kind === 'home' || s?.kind === 'work') return s.kind;
    if (s?.kind === 'own') {
      const own = e.member.places?.find((p) => p.id === s.id);
      if (own) return add(slot(`own:${e.member.id}:${own.id}`, own.icon ?? '📍', own.name));
    }
    if (s?.kind === 'place' && places.some((p) => p.id === s.placeId)) return `place:${s.placeId}`;
    const code = e.member.placeInfo?.countryCode;
    // In the home country, show the city rather than a vague "somewhere".
    return code && code !== HOME_COUNTRY ? add(slot('abroad', '✈️', t('slots.abroad'))) : add(city(e, t));
  });
  const used = new Set(keys);
  const dial = mode === 'places' ? placesDial(places, t).filter((s) => used.has(s.key)) : [];
  const sortedExtra = [...extra.values()].sort((a, b) => a.title.localeCompare(b.title));
  const unavailable = keys.includes('unavailable') ? [slot('unavailable', '❓', t('slots.unavailable'))] : [];
  // "Unavailable" goes to the bottom of the evenly spaced dial: exactly 6 o'clock when the count is even.
  const others = [...dial, ...sortedExtra];
  const bottom = Math.floor((others.length + unavailable.length) / 2);
  return { dial: [...others.slice(0, bottom), ...unavailable, ...others.slice(bottom)], keys };
}

export function buildClock(
  entries: FamilyEntry[],
  places: Place[],
  t: TFunction,
  nowMs: number,
  mode: ClockMode = 'places',
) {
  const { dial, keys } = assign(entries, places, t, mode);

  const step = 360 / dial.length;
  const groups = new Map<string, number[]>();
  keys.forEach((k, i) => groups.set(k, [...(groups.get(k) ?? []), i]));

  const hands: ClockHand[] = entries.map((e, i) => {
    const key = keys[i]!;
    const slotOf = dial.find((s) => s.key === key)!;
    const group = groups.get(key)!;
    const k = group.indexOf(i);
    const spread = Math.min(step * 0.8, (group.length - 1) * SPREAD_DEG); // a crowd never spills into the next slot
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
