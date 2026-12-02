import {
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
): FamilyEntry[] {
  return members
    .filter((m) => m.status === 'active')
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((m) => {
      const info = placeInfo[m.id];
      const member = info ? { ...m, placeInfo: info } : m;
      const location = locations[member.id] ?? null;
      const slot = resolveSlot(member, location, places, nowMs);
      const place = slot.kind === 'place' ? (places.find((p) => p.id === slot.placeId) ?? null) : null;
      return { member, location, slot, place, stale: isStale(location, nowMs) };
    });
}
