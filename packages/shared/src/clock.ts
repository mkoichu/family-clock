import { haversineMeters } from './geo';
import { matchPlace } from './places';
import type { Location, Member, Place } from './types';

export type ClockSlot =
  | { kind: 'home' | 'work' | 'travel' | 'lost' }
  | { kind: 'place'; placeId: string }
  | { kind: 'own'; id: string }; // one of the member's own places

export const STALE_MS = 30 * 60 * 1000;
/** How close counts as "at" home, work or a place, until the family changes it in Settings. */
export const DEFAULT_PLACE_RADIUS_M = 150;

export function isStale(loc: Location | null, nowMs: number): boolean {
  return !loc || nowMs - loc.tst * 1000 > STALE_MS;
}

/**
 * Where a member's clock hand points. Priority: lost, home, work, their own places, the nearest shared
 * place, travel; so a personal place wins where its circle overlaps a shared one. The family radius serves all, except a place with its own radius.
 */
export function resolveSlot(
  member: Member,
  loc: Location | null,
  places: Place[],
  nowMs: number,
  radiusM = DEFAULT_PLACE_RADIUS_M,
): ClockSlot {
  if (!loc || isStale(loc, nowMs)) return { kind: 'lost' };
  if (member.home && haversineMeters(loc, member.home) <= (member.home.customRadiusM ?? radiusM))
    return { kind: 'home' };
  if (member.work && haversineMeters(loc, member.work) <= (member.work.customRadiusM ?? radiusM))
    return { kind: 'work' };
  const own = matchPlace(loc, member.places ?? [], radiusM);
  if (own) return { kind: 'own', id: own.id };
  const place = matchPlace(loc, places, radiusM);
  return place ? { kind: 'place', placeId: place.id } : { kind: 'travel' };
}

export function buildDial(places: Place[]): ClockSlot[] {
  const sorted = [...places].sort((a, b) => a.name.localeCompare(b.name));
  return [
    { kind: 'home' },
    { kind: 'work' },
    ...sorted.map((p): ClockSlot => ({ kind: 'place', placeId: p.id })),
    { kind: 'travel' },
    { kind: 'lost' },
  ];
}

const slotId = (s: ClockSlot) => (s.kind === 'place' ? s.placeId : s.kind === 'own' ? s.id : '');

export const sameSlot = (a: ClockSlot, b: ClockSlot): boolean => a.kind === b.kind && slotId(a) === slotId(b);

/** Degrees clockwise from 12 o'clock, evenly spaced; -1 when the slot is not on the dial. */
export function slotAngle(dial: ClockSlot[], slot: ClockSlot): number {
  const i = dial.findIndex((s) => sameSlot(s, slot));
  return i < 0 ? -1 : (360 / dial.length) * i;
}
