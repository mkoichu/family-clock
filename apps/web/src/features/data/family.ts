import {
  DEFAULT_PLACE_RADIUS_M,
  isStale,
  resolveSlot,
  type ClockSlot,
  type Location,
  type Member,
  type Place,
  type PlaceInfo,
} from '@family-clock/shared';

export interface FamilyEntry {
  member: Member;
  location: Location | null;
  slot: ClockSlot;
  /** Where they were at the time of their last fix (so a stale entry still says where); null without one. */
  lastSlot: ClockSlot | null;
  place: Place | null;
  stale: boolean;
}

/** The single view model behind the List, Map and Clock: active members with where they are. */
export function buildFamily(
  members: Member[],
  locations: Record<string, Location>,
  places: Place[],
  nowMs: number,
  placeInfo: Record<string, PlaceInfo> = {},
  radiusM = DEFAULT_PLACE_RADIUS_M,
): FamilyEntry[] {
  return members
    .filter((m) => m.status === 'active')
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((m) => {
      const info = placeInfo[m.id];
      const member = info ? { ...m, placeInfo: info } : m;
      const location = locations[member.id] ?? null;
      const slot = resolveSlot(member, location, places, nowMs, radiusM);
      const lastSlot = location && resolveSlot(member, location, places, location.tst * 1000, radiusM);
      const place = slot.kind === 'place' ? (places.find((p) => p.id === slot.placeId) ?? null) : null;
      return { member, location, slot, lastSlot, place, stale: isStale(location, nowMs) };
    });
}
