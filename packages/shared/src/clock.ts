import { haversineMeters } from './geo';
import { matchPlace } from './places';
import type { Location, Member, Place } from './types';

export type ClockSlot = { kind: 'home' | 'work' | 'travel' | 'lost' } | { kind: 'place'; placeId: string };

export const MAX_MEMBERS = 30;
export const STALE_MS = 30 * 60 * 1000;
export const HOME_WORK_RADIUS_M = 150;

export function isStale(loc: Location | null, nowMs: number): boolean {
  return !loc || nowMs - loc.tst * 1000 > STALE_MS;
}

/** Where a member's clock hand points. Priority: lost, home, work, nearest special place, travel. */
export function resolveSlot(member: Member, loc: Location | null, places: Place[], nowMs: number): ClockSlot {
  if (!loc || isStale(loc, nowMs)) return { kind: 'lost' };
  if (member.home && haversineMeters(loc, member.home) <= HOME_WORK_RADIUS_M) return { kind: 'home' };
  if (member.work && haversineMeters(loc, member.work) <= HOME_WORK_RADIUS_M) return { kind: 'work' };
  const place = matchPlace(loc, places);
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

export const sameSlot = (a: ClockSlot, b: ClockSlot): boolean =>
  a.kind === b.kind && (a.kind !== 'place' || (b.kind === 'place' && a.placeId === b.placeId));

/** Degrees clockwise from 12 o'clock, evenly spaced; -1 when the slot is not on the dial. */
export function slotAngle(dial: ClockSlot[], slot: ClockSlot): number {
  const i = dial.findIndex((s) => sameSlot(s, slot));
  return i < 0 ? -1 : (360 / dial.length) * i;
}
