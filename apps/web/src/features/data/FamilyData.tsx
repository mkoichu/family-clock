import {
  placeInputSchema,
  type Location,
  type Member,
  type MemberStatus,
  type Place,
  type PlaceInfo,
} from '@family-clock/shared';
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useNow } from '../../lib/useNow';
import { buildFamily, type FamilyEntry } from './family';
import { useCollection } from './useCollection';
import { useRtdbValue } from './useRtdbValue';

const STATUSES: MemberStatus[] = ['invited', 'active', 'declined', 'revoked'];

const parseMember = (id: string, raw: unknown): Member | null => {
  const d = raw as Partial<Member>;
  return typeof d.name === 'string' && STATUSES.includes(d.status as MemberStatus)
    ? ({ ...d, id } as Member)
    : null;
};
const parsePlace = (id: string, raw: unknown): Place | null => {
  const r = placeInputSchema.safeParse(raw);
  return r.success ? { ...r.data, id } : null;
};

interface FamilyData {
  members: Member[];
  places: Place[];
  locations: Record<string, Location>;
  /** Current reverse-geocoded place per member (RTDB, overwritten; no history). */
  placeInfo?: Record<string, PlaceInfo>;
  loading: boolean;
}

export const FamilyDataContext = createContext<FamilyData | null>(null);

/** One set of live listeners for the whole signed-in app, so switching tabs never resubscribes. */
export function FamilyDataProvider({ children }: { children: ReactNode }) {
  const members = useCollection('members', parseMember);
  const places = useCollection('places', parsePlace);
  const locations = useRtdbValue<Record<string, Location>>('locations');
  const placeInfo = useRtdbValue<Record<string, PlaceInfo>>('placeInfo');
  const value = useMemo(
    () => ({
      members: members.data,
      places: places.data,
      locations: locations ?? {},
      placeInfo: placeInfo ?? {},
      loading: members.loading || places.loading,
    }),
    [members.data, members.loading, places.data, places.loading, locations, placeInfo],
  );
  return <FamilyDataContext.Provider value={value}>{children}</FamilyDataContext.Provider>;
}

export function useFamilyData(): FamilyData {
  const ctx = useContext(FamilyDataContext);
  if (!ctx) throw new Error('useFamilyData must be used inside <FamilyDataProvider>');
  return ctx;
}

export function useFamily(): { entries: FamilyEntry[]; places: Place[]; loading: boolean; now: number } {
  const { members, places, locations, placeInfo, loading } = useFamilyData();
  const now = useNow(60_000);
  const entries = useMemo(
    () => buildFamily(members, locations, places, now, placeInfo),
    [members, locations, places, now, placeInfo],
  );
  return { entries, places, loading, now };
}
