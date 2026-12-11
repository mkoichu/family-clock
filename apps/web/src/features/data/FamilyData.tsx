import {
  DEFAULT_PLACE_RADIUS_M,
  familySettingsSchema,
  placeInputSchema,
  type Location,
  type Member,
  type Place,
  type PlaceInfo,
} from '@family-clock/shared';
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useNow } from '../../lib/useNow';
import { buildFamily, parseMember, type FamilyEntry } from './family';
import { useAuth } from '../auth/useAuth';
import { useCollection } from './useCollection';
import { useLastSeen, useRtdbValue } from './useRtdbValue';

const parsePlace = (id: string, raw: unknown): Place | null => {
  const r = placeInputSchema.safeParse(raw);
  return r.success ? { ...r.data, id } : null;
};

const parseSettings = (id: string, raw: unknown) => {
  const r = familySettingsSchema.safeParse(raw);
  return id === 'family' && r.success ? r.data : null;
};

interface FamilyData {
  members: Member[];
  places: Place[];
  locations: Record<string, Location>;
  /** Current reverse-geocoded place per member (RTDB, overwritten; no history). */
  placeInfo?: Record<string, PlaceInfo>;
  /** How close counts as "at" home, work or a place (settings/family); default until someone sets it. */
  placeRadiusM?: number;
  /**
   * Set only for the admin while not on the viewers list: when each member's position was last sent
   * (seconds), and nothing about where; `locations` and `placeInfo` are then empty.
   */
  lastSeen?: Record<string, number>;
  loading: boolean;
}

export const FamilyDataContext = createContext<FamilyData | null>(null);

/** One set of live listeners for the whole signed-in app, so switching tabs never resubscribes. */
export function FamilyDataProvider({ children }: { children: ReactNode }) {
  const { seesLocations } = useAuth();
  const allMembers = useCollection('members', parseMember);
  const places = useCollection('places', parsePlace);
  const locations = useRtdbValue<Record<string, Location>>(seesLocations ? 'locations' : null);
  const placeInfo = useRtdbValue<Record<string, PlaceInfo>>(seesLocations ? 'placeInfo' : null);
  const members = useMemo(
    () => ({
      ...allMembers,
      // An old copy of the looked-up place may still sit on the member document: not for the unlisted admin.
      data: seesLocations ? allMembers.data : allMembers.data.map(({ placeInfo: _, ...m }) => m),
    }),
    [allMembers, seesLocations],
  );
  const activeIds = useMemo(
    () => (seesLocations ? null : members.data.filter((m) => m.status === 'active').map((m) => m.id)),
    [members.data, seesLocations],
  );
  const lastSeen = useLastSeen(activeIds);
  const settings = useCollection('settings', parseSettings);
  const placeRadiusM = settings.data[0]?.placeRadiusM ?? DEFAULT_PLACE_RADIUS_M;
  const value = useMemo(
    () => ({
      members: members.data,
      places: places.data,
      locations: locations ?? {},
      placeInfo: placeInfo ?? {},
      placeRadiusM,
      ...(!seesLocations && { lastSeen }),
      loading: members.loading || places.loading,
    }),
    [
      members.data,
      members.loading,
      places.data,
      places.loading,
      locations,
      placeInfo,
      placeRadiusM,
      seesLocations,
      lastSeen,
    ],
  );
  return <FamilyDataContext.Provider value={value}>{children}</FamilyDataContext.Provider>;
}

export function useFamilyData(): FamilyData {
  const ctx = useContext(FamilyDataContext);
  if (!ctx) throw new Error('useFamilyData must be used inside <FamilyDataProvider>');
  return ctx;
}

/** The family place radius; the default outside the provider (e.g. an editor rendered alone in a test). */
export function usePlaceRadius(): number {
  return useContext(FamilyDataContext)?.placeRadiusM ?? DEFAULT_PLACE_RADIUS_M;
}

export function useFamily(): {
  entries: FamilyEntry[];
  places: Place[];
  placeRadiusM: number;
  loading: boolean;
  now: number;
} {
  const { members, places, locations, placeInfo, loading } = useFamilyData();
  const placeRadiusM = usePlaceRadius();
  const now = useNow(60_000);
  const entries = useMemo(
    () => buildFamily(members, locations, places, now, placeInfo, placeRadiusM),
    [members, locations, places, now, placeInfo, placeRadiusM],
  );
  return { entries, places, placeRadiusM, loading, now };
}
