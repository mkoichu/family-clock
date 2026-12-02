import { describe, expect, it } from 'vitest';
import { haversineMeters, smallestEnclosingCircle } from './geo';
import type { LatLng } from './types';

const TEL_AVIV = { lat: 32.0853, lng: 34.7818 };
const JERUSALEM = { lat: 31.7683, lng: 35.2137 };

/** Deterministic PRNG so failures are reproducible. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('haversineMeters', () => {
  it('Tel Aviv–Jerusalem ≈ 54 km', () => {
    expect(haversineMeters(TEL_AVIV, JERUSALEM) / 1000).toBeCloseTo(53.9, 0);
  });

  it('same point = 0', () => {
    expect(haversineMeters(TEL_AVIV, TEL_AVIV)).toBe(0);
  });

  it('is symmetric', () => {
    expect(haversineMeters(TEL_AVIV, JERUSALEM)).toBeCloseTo(haversineMeters(JERUSALEM, TEL_AVIV), 6);
  });
});

describe('smallestEnclosingCircle', () => {
  it('of [] is null', () => {
    expect(smallestEnclosingCircle([])).toBeNull();
  });

  it('of one point has radius 0 at that point', () => {
    expect(smallestEnclosingCircle([TEL_AVIV])).toEqual({ center: TEL_AVIV, radiusM: 0 });
  });

  it('of two points: center is midpoint, radius is half the distance', () => {
    const c = smallestEnclosingCircle([TEL_AVIV, JERUSALEM])!;
    const half = haversineMeters(TEL_AVIV, JERUSALEM) / 2;
    expect(Math.abs(c.radiusM - half)).toBeLessThan(half * 0.005);
    expect(Math.abs(haversineMeters(c.center, TEL_AVIV) - haversineMeters(c.center, JERUSALEM))).toBeLessThan(
      half * 0.005,
    );
  });

  it('ignores duplicate points', () => {
    expect(smallestEnclosingCircle([TEL_AVIV, TEL_AVIV, TEL_AVIV])!.radiusM).toBe(0);
  });

  it('encloses all of 30 random points and is minimal (≥2 points on the boundary)', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const rnd = mulberry32(seed);
      const pts: LatLng[] = Array.from({ length: 30 }, () => ({
        lat: 31.5 + rnd() * 1.5,
        lng: 34.5 + rnd() * 1.5,
      }));
      const c = smallestEnclosingCircle(pts)!;
      const dists = pts.map((p) => haversineMeters(c.center, p));
      for (const d of dists) expect(d).toBeLessThanOrEqual(c.radiusM + 1e-6);
      const onBoundary = dists.filter((d) => c.radiusM - d <= c.radiusM * 0.005);
      expect(onBoundary.length).toBeGreaterThanOrEqual(2);
    }
  });
});
