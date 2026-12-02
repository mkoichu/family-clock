import { haversineMeters } from './geo';
import type { LatLng, Place } from './types';

/** The nearest special place whose radius contains `p`, or null. */
export function matchPlace(p: LatLng, places: Place[]): Place | null {
  let best: Place | null = null;
  let bestDist = Infinity;
  for (const place of places) {
    const d = haversineMeters(p, place);
    if (d <= place.radiusM && d < bestDist) {
      best = place;
      bestDist = d;
    }
  }
  return best;
}
