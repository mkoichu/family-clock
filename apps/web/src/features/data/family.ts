import {
  addressSchema,
  DEFAULT_PLACE_RADIUS_M,
  isStale,
  memberPlaceSchema,
  resolveSlot,
  type ClockSlot,
  type Location,
  type Member,
  type MemberStatus,
  type Place,
  type PlaceInfo,
} from '@family-clock/shared';

const STATUSES: MemberStatus[] = ['invited', 'active', 'declined', 'revoked'];

/**
 * A member document as the app can use it, or null. The rules do not check the shape of home, work or
 * own places, and one bad value there (e.g. `places: [null]`) would crash every screen, so bad ones are dropped.
 */
export function parseMember(id: string, raw: unknown): Member | null {
  const { home, work, places, ...d } = raw as Partial<Member>;
  if (typeof d.name !== 'string' || !STATUSES.includes(d.status as MemberStatus)) return null;
  const member = { ...d, id } as Member;
  for (const [key, value] of [
    ['home', home],
    ['work', work],
  ] as const) {
    const r = addressSchema.safeParse(value);
    if (r.success) member[key] = value!;
  }
  if (Array.isArray(places)) member.places = places.filter((p) => memberPlaceSchema.safeParse(p).success);
  return member;
}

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
