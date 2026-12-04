import { haversineMeters, type LatLng, type Location, type PlaceInfo } from '@family-clock/shared';
import { defineSecret } from 'firebase-functions/params';
import { onValueWritten } from 'firebase-functions/database';
import { logger } from 'firebase-functions';
import { FieldValue } from 'firebase-admin/firestore';
import { firestore, rtdb } from './lib/admin';

// Keeps Geocoding inside its free monthly quota however often phones post.
const MOVE_THRESHOLD_M = 150;
const MIN_INTERVAL_MS = 10 * 60 * 1000;
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
/** Place names and cities are fetched in the default UI language. */
const LANGUAGE = 'ru';

const mapsServerKey = defineSecret('MAPS_SERVER_KEY');

/** Also at home or work: the clock's addresses mode shows the city there too. */
export function shouldEnrich(prev: PlaceInfo | undefined, loc: Location, nowMs: number): boolean {
  if (!prev) return true;
  const age = nowMs - prev.at;
  return age > MAX_AGE_MS || (age > MIN_INTERVAL_MS && haversineMeters(prev, loc) > MOVE_THRESHOLD_M);
}

async function getJson(fetchFn: typeof fetch, url: string, init?: RequestInit): Promise<unknown> {
  const res = await fetchFn(url, init);
  if (!res.ok) throw new Error(`${res.status} from ${url.split('?')[0]}`);
  return res.json();
}

type Area = Pick<PlaceInfo, 'city' | 'country' | 'countryCode'>;

async function fetchArea(loc: LatLng, key: string, fetchFn: typeof fetch): Promise<Area> {
  const url =
    `https://maps.googleapis.com/maps/api/geocode/json?latlng=${loc.lat},${loc.lng}` +
    `&result_type=locality|country&language=${LANGUAGE}&key=${key}`;
  const data = (await getJson(fetchFn, url)) as {
    results?: { address_components?: { long_name: string; short_name: string; types: string[] }[] }[];
  };
  const parts = (data.results ?? []).flatMap((r) => r.address_components ?? []);
  const city = parts.find((c) => c.types.includes('locality'));
  const country = parts.find((c) => c.types.includes('country'));
  return {
    ...(city && { city: city.long_name }),
    ...(country && { country: country.long_name, countryCode: country.short_name }),
  };
}

/**
 * Reverse-geocodes a location to its city and country, best-effort: a failure leaves them out.
 * Places Nearby (place name + photo) was dropped: its $32/1,000 calls were the biggest cost risk.
 */
export async function fetchPlaceInfo(
  loc: LatLng,
  apiKey: string,
  fetchFn: typeof fetch = fetch,
): Promise<Omit<PlaceInfo, 'at'>> {
  try {
    return { lat: loc.lat, lng: loc.lng, ...(await fetchArea(loc, apiKey, fetchFn)) };
  } catch (e) {
    logger.warn('enrichment failed', e);
    return { lat: loc.lat, lng: loc.lng };
  }
}

export interface EnrichDeps {
  /** null when the member no longer exists; `legacy`: old place info still on the member document. */
  getMember(id: string): Promise<{ legacy: boolean; active: boolean } | null>;
  getPlaceInfo(id: string): Promise<PlaceInfo | undefined>;
  setPlaceInfo(id: string, info: PlaceInfo): Promise<void>;
  dropLegacyPlaceInfo(id: string): Promise<void>;
  /** Deletes the member's location and place info. */
  dropLiveData(id: string): Promise<void>;
  /** Absent without a Maps key (emulators): nothing is looked up. */
  lookup?: (loc: LatLng) => Promise<Omit<PlaceInfo, 'at'>>;
}

/**
 * Keeps one current place info per member in RTDB (overwritten, never a history, and outside the
 * Firestore backups). Older versions stored it on the member document; that copy is removed here.
 */
export async function enrichLocation(deps: EnrichDeps, id: string, loc: Location, nowMs: number) {
  const member = await deps.getMember(id);
  if (!member) return;
  // A fix still in flight when they pressed "Stop sharing" lands after its cleanup: remove it again.
  if (!member.active) return deps.dropLiveData(id);
  if (member.legacy) await deps.dropLegacyPlaceInfo(id);
  if (!deps.lookup || !shouldEnrich(await deps.getPlaceInfo(id), loc, nowMs)) return;
  const info = await deps.lookup(loc);
  // Re-check: the member may have been removed (cleanupDeletedMember already ran) or stopped sharing meanwhile.
  const now = await deps.getMember(id);
  if (now?.active) await deps.setPlaceInfo(id, { ...info, at: nowMs });
  else if (now) await deps.dropLiveData(id);
}

const firebaseEnrichDeps = (key: string | undefined): EnrichDeps => ({
  getMember: async (id) => {
    const doc = await firestore().doc(`members/${id}`).get();
    if (!doc.exists) return null;
    return { legacy: doc.get('placeInfo') !== undefined, active: doc.get('status') === 'active' };
  },
  getPlaceInfo: async (id) =>
    ((await rtdb().ref(`placeInfo/${id}`).get()).val() as PlaceInfo | null) ?? undefined,
  setPlaceInfo: async (id, info) => {
    await rtdb().ref(`placeInfo/${id}`).set(info);
  },
  dropLegacyPlaceInfo: async (id) => {
    await firestore()
      .doc(`members/${id}`)
      .update({ placeInfo: FieldValue.delete() })
      .catch((e: unknown) => logger.warn('member gone', e));
  },
  dropLiveData: async (id) => {
    await rtdb()
      .ref()
      .update({ [`locations/${id}`]: null, [`placeInfo/${id}`]: null });
  },
  // 'disabled': emulator stub, see scripts/ensure-emulator-secrets.mjs
  ...(key && key !== 'disabled' && { lookup: (loc: LatLng) => fetchPlaceInfo(loc, key) }),
});

export const onLocationWritten = onValueWritten(
  { ref: 'locations/{memberId}', secrets: [mapsServerKey], maxInstances: 2 },
  async (event) => {
    const loc = event.data.after.val() as Location | null;
    if (!loc) return;
    await enrichLocation(firebaseEnrichDeps(mapsServerKey.value()), event.params.memberId, loc, Date.now());
  },
);
