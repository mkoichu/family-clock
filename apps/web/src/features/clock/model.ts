import { haversineMeters, resolveSlot, type Place } from '@family-clock/shared';
import type { TFunction } from 'i18next';
import { relativeTime } from '../../i18n';
import type { FamilyEntry } from '../data/family';
import { memberColor } from '../members/colors';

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
const LENGTHS = [205, 115]; // alternate far apart so heads sharing a slot never cover each other
/** Hands sharing a slot spread over at most this fraction of the slot, and never closer than SPREAD_DEG. */
const SPREAD_SHARE = 0.7;
const SPREAD_DEG = 22;

function elsewhere(entry: FamilyEntry, withPlace: boolean, t: TFunction): DialSlot {
  const info = entry.member.placeInfo;
  const loc = entry.location!;
  const near = info && haversineMeters(info, loc) <= PLACE_INFO_RADIUS_M;
  const abroad = !!info?.countryCode && info.countryCode !== HOME_COUNTRY;
  const area = abroad ? [info?.country, info?.city].filter(Boolean).join(', ') : (info?.city ?? '');
  const place = withPlace && near ? info?.placeName : undefined;
  const lines = [area, place].filter((s): s is string => !!s);
  if (lines.length === 0) {
    const text = t('slots.somewhere');
    return { key: 'somewhere', icon: '🧭', lines: [text], title: text };
  }
  return {
    key: `at:${abroad ? info!.countryCode : ''}|${area}|${place ?? ''}`,
    icon: abroad ? '✈️' : place ? '📍' : '🏙️',
    lines,
    title: lines.join(' · '),
  };
}

function fixedDial(places: Place[], t: TFunction): DialSlot[] {
  const text = (k: string) => t(k);
  return [
    { key: 'home', icon: '🏠', lines: [text('slots.home')], title: text('slots.home') },
    { key: 'work', icon: '💼', lines: [text('slots.work')], title: text('slots.work') },
    ...[...places]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((p) => ({ key: `place:${p.id}`, icon: p.icon, lines: [p.name], title: p.name })),
  ];
}

/** Where each located member is on the clock (as of their last fix), and the dial that holds them. */
function assign(entries: FamilyEntry[], places: Place[], t: TFunction, withPlace: boolean) {
  const dial = fixedDial(places, t);
  const extra = new Map<string, DialSlot>();
  const keys = entries.map((e) => {
    // Where they were at the fix time, so a stale member still points at where they were last seen.
    const slot = resolveSlot(e.member, e.location!, places, e.location!.tst * 1000);
    if (slot.kind === 'home' || slot.kind === 'work') return slot.kind;
    if (slot.kind === 'place' && places.some((p) => p.id === slot.placeId)) return `place:${slot.placeId}`;
    const s = elsewhere(e, withPlace, t);
    extra.set(s.key, s);
    return s.key;
  });
  const sortedExtra = [...extra.values()].sort((a, b) => a.title.localeCompare(b.title));
  return { dial: [...dial, ...sortedExtra], keys };
}

export function buildClock(entries: FamilyEntry[], places: Place[], t: TFunction, nowMs: number) {
  const located = entries.filter((e) => e.location);
  let { dial, keys } = assign(located, places, t, true);
  if (dial.length > MAX_SLOTS) ({ dial, keys } = assign(located, places, t, false));

  const step = 360 / dial.length;
  const groups = new Map<string, number[]>();
  keys.forEach((k, i) => groups.set(k, [...(groups.get(k) ?? []), i]));

  const hands: ClockHand[] = located.map((e, i) => {
    const key = keys[i]!;
    const slot = dial.find((s) => s.key === key)!;
    const group = groups.get(key)!;
    const k = group.indexOf(i);
    const spread = Math.min(step * SPREAD_SHARE, (group.length - 1) * SPREAD_DEG);
    const offset = group.length > 1 ? (k / (group.length - 1) - 0.5) * spread : 0;
    const seen = e.stale
      ? ` · ${t('status.lastSeen', { time: relativeTime(e.location!.tst * 1000, nowMs) })}`
      : '';
    return {
      id: e.member.id,
      name: e.member.name,
      avatar: e.member.avatar,
      color: memberColor(e.member),
      angle: dial.indexOf(slot) * step + offset,
      length: LENGTHS[k % LENGTHS.length]!,
      stale: e.stale,
      title: `${e.member.name} — ${slot.title}${seen}`,
    };
  });
  return { dial, hands };
}
