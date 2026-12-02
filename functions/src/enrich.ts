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
import { firestore } from './lib/admin';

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

async function fetchCity(loc: LatLng, key: string, fetchFn: typeof fetch): Promise<string | undefined> {
  const url =
    `https://maps.googleapis.com/maps/api/geocode/json?latlng=${loc.lat},${loc.lng}` +
    `&result_type=locality&language=${LANGUAGE}&key=${key}`;
  const data = (await getJson(fetchFn, url)) as {
    results?: { address_components?: { long_name: string; types: string[] }[] }[];
  };
  return data.results?.[0]?.address_components?.find((c) => c.types.includes('locality'))?.long_name;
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
  const [city, nearby] = await Promise.allSettled([
    fetchCity(loc, apiKey, fetchFn),
    fetchNearby(loc, apiKey, fetchFn),
  ]);
  for (const r of [city, nearby]) if (r.status === 'rejected') logger.warn('enrichment failed', r.reason);
  return {
    lat: loc.lat,
    lng: loc.lng,
    ...(city.status === 'fulfilled' && city.value && { city: city.value }),
    ...(nearby.status === 'fulfilled' && nearby.value),
  };
}

export const onLocationWritten = onValueWritten(
  { ref: 'locations/{memberId}', secrets: [mapsServerKey], maxInstances: 2 },
  async (event) => {
    const loc = event.data.after.val() as Location | null;
    const key = mapsServerKey.value();
    if (!loc || !key || key === 'disabled') return; // 'disabled': emulator stub, see scripts/ensure-emulator-secrets.mjs
    const ref = firestore().doc(`members/${event.params.memberId}`);
    const member = await ref.get();
    if (!member.exists) return;
    const now = Date.now();
    const known = [member.get('home'), member.get('work')].filter(Boolean) as LatLng[];
    if (!shouldEnrich(member.get('placeInfo') as PlaceInfo | undefined, loc, now, known)) return;
    const info = await fetchPlaceInfo(loc, key);
    await ref
      .update({ placeInfo: { ...info, at: now } })
      .catch((e: unknown) => logger.warn('member gone', e));
  },
);
