import { haversineMeters } from './geo';
import type { LatLng, Place } from './types';

/** The nearest special place within `radiusM` (the family-wide radius) of `p`, or null. */
export function matchPlace(p: LatLng, places: Place[], radiusM: number): Place | null {
  let best: Place | null = null;
  let bestDist = Infinity;
  for (const place of places) {
    const d = haversineMeters(p, place);
    if (d <= radiusM && d < bestDist) {
      best = place;
      bestDist = d;
    }
  }
  return best;
}
