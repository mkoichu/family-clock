import { haversineMeters } from './geo';
import type { LatLng } from './types';

/** The nearest place within its own radius, else `radiusM` (the family-wide radius), of `p`, or null. */
export function matchPlace<T extends LatLng & { customRadiusM?: number }>(
  p: LatLng,
  places: T[],
  radiusM: number,
): T | null {
  let best: T | null = null;
  let bestDist = Infinity;
  for (const place of places) {
    const d = haversineMeters(p, place);
    if (d <= (place.customRadiusM ?? radiusM) && d < bestDist) {
      best = place;
      bestDist = d;
    }
  }
  return best;
}
