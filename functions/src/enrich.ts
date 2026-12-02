import {
  HOME_WORK_RADIUS_M,
  haversineMeters,
  type LatLng,
  type Location,
  type PlaceInfo,
} from '@family-clock/shared';
import { defineSecret } from 'firebase-functions/params';
import { onValueWritten } from 'firebase-functions/database';
import { logger } from 'firebase-functions';
import { FieldValue } from 'firebase-admin/firestore';
import { firestore, rtdb } from './lib/admin';

// Keeps Geocoding/Places inside the free monthly quota: OwnTracks posts every 60 s.
const MOVE_THRESHOLD_M = 150;
const MIN_INTERVAL_MS = 10 * 60 * 1000;
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
/** Place names and cities are fetched in the default UI language. */
const LANGUAGE = 'ru';

const mapsServerKey = defineSecret('MAPS_SERVER_KEY');

/** `known`: the member's home/work, where the List shows that label instead of place info. */
export function shouldEnrich(
  prev: PlaceInfo | undefined,
  loc: Location,
  nowMs: number,
  known: LatLng[] = [],
): boolean {
  if (known.some((k) => haversineMeters(k, loc) <= HOME_WORK_RADIUS_M)) return false;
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

async function fetchNearby(
  loc: LatLng,
  key: string,
  fetchFn: typeof fetch,
): Promise<{ placeName?: string; photoUri?: string }> {
  const data = (await getJson(fetchFn, 'https://places.googleapis.com/v1/places:searchNearby', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'X-Goog-Api-Key': key,
      'X-Goog-FieldMask': 'places.displayName,places.photos',
    },
    body: JSON.stringify({
      locationRestriction: { circle: { center: { latitude: loc.lat, longitude: loc.lng }, radius: 50 } },
      maxResultCount: 1,
      rankPreference: 'DISTANCE',
      languageCode: LANGUAGE,
    }),
  })) as { places?: { displayName?: { text?: string }; photos?: { name: string }[] }[] };

  const place = data.places?.[0];
  const placeName = place?.displayName?.text;
  if (!placeName) return {};
  const photo = place.photos?.[0]?.name;
  if (!photo) return { placeName };
  try {
    const media = (await getJson(
      fetchFn,
      `https://places.googleapis.com/v1/${photo}/media?maxWidthPx=400&skipHttpRedirect=true&key=${key}`,
    )) as { photoUri?: string };
    return media.photoUri ? { placeName, photoUri: media.photoUri } : { placeName };
  } catch (e) {
    logger.warn('place photo failed', e);
    return { placeName };
  }
}

/** Reverse-geocodes a location. Every part is best-effort: failures leave that field out. */
export async function fetchPlaceInfo(
  loc: LatLng,
  apiKey: string,
  fetchFn: typeof fetch = fetch,
): Promise<Omit<PlaceInfo, 'at'>> {
  const [area, nearby] = await Promise.allSettled([
    fetchArea(loc, apiKey, fetchFn),
    fetchNearby(loc, apiKey, fetchFn),
  ]);
  for (const r of [area, nearby]) if (r.status === 'rejected') logger.warn('enrichment failed', r.reason);
  return {
    lat: loc.lat,
    lng: loc.lng,
    ...(area.status === 'fulfilled' && area.value),
    ...(nearby.status === 'fulfilled' && nearby.value),
  };
}

export interface EnrichDeps {
  /** null when the member no longer exists; `legacy`: old place info still on the member document. */
  getMember(id: string): Promise<{ known: LatLng[]; legacy: boolean } | null>;
  getPlaceInfo(id: string): Promise<PlaceInfo | undefined>;
  setPlaceInfo(id: string, info: PlaceInfo): Promise<void>;
  dropLegacyPlaceInfo(id: string): Promise<void>;
  lookup(loc: LatLng): Promise<Omit<PlaceInfo, 'at'>>;
}

/**
 * Keeps one current place info per member in RTDB (overwritten, never a history, and outside the
 * Firestore backups). Older versions stored it on the member document; that copy is removed here.
 */
export async function enrichLocation(deps: EnrichDeps, id: string, loc: Location, nowMs: number) {
  const member = await deps.getMember(id);
  if (!member) return;
  if (member.legacy) await deps.dropLegacyPlaceInfo(id);
  if (!shouldEnrich(await deps.getPlaceInfo(id), loc, nowMs, member.known)) return;
  const info = await deps.lookup(loc);
  // Re-check: the member may have been removed during the lookup (cleanupDeletedMember already ran).
  if (await deps.getMember(id)) await deps.setPlaceInfo(id, { ...info, at: nowMs });
}

const firebaseEnrichDeps = (key: string): EnrichDeps => ({
  getMember: async (id) => {
    const doc = await firestore().doc(`members/${id}`).get();
    if (!doc.exists) return null;
    const known = [doc.get('home'), doc.get('work')].filter(Boolean) as LatLng[];
    return { known, legacy: doc.get('placeInfo') !== undefined };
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
  lookup: (loc) => fetchPlaceInfo(loc, key),
});

export const onLocationWritten = onValueWritten(
  { ref: 'locations/{memberId}', secrets: [mapsServerKey], maxInstances: 2 },
  async (event) => {
    const loc = event.data.after.val() as Location | null;
    const key = mapsServerKey.value();
    if (!loc || !key || key === 'disabled') return; // 'disabled': emulator stub, see scripts/ensure-emulator-secrets.mjs
    await enrichLocation(firebaseEnrichDeps(key), event.params.memberId, loc, Date.now());
  },
);
