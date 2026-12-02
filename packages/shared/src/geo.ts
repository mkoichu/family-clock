import type { LatLng } from './types';

const EARTH_RADIUS_M = 6_371_008.8;
const toRad = (deg: number) => (deg * Math.PI) / 180;
const toDeg = (rad: number) => (rad * 180) / Math.PI;

/** Great-circle distance in metres. */
export function haversineMeters(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

interface Point {
  x: number;
  y: number;
}
interface Circle {
  c: Point;
  r: number;
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const contains = (circle: Circle, p: Point) => dist(circle.c, p) <= circle.r * (1 + 1e-9) + 1e-9;

function circleFrom2(a: Point, b: Point): Circle {
  const c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  return { c, r: dist(c, a) };
}

function circleFrom3(a: Point, b: Point, p: Point): Circle {
  const bx = b.x - a.x;
  const by = b.y - a.y;
  const cx = p.x - a.x;
  const cy = p.y - a.y;
  const d = 2 * (bx * cy - by * cx);
  if (Math.abs(d) < 1e-12) {
    // Collinear: the circle through the two farthest-apart points.
    const pairs: [Point, Point][] = [
      [a, b],
      [a, p],
      [b, p],
    ];
    return pairs.map(([u, v]) => circleFrom2(u, v)).reduce((m, k) => (k.r > m.r ? k : m));
  }
  const ux = (cy * (bx * bx + by * by) - by * (cx * cx + cy * cy)) / d;
  const uy = (bx * (cx * cx + cy * cy) - cx * (bx * bx + by * by)) / d;
  const c = { x: a.x + ux, y: a.y + uy };
  return { c, r: dist(c, a) };
}

/** Welzl's algorithm, iterative form with a random shuffle (expected O(n)). */
function welzl(input: Point[]): Circle {
  const pts = [...input];
  for (let i = pts.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pts[i], pts[j]] = [pts[j]!, pts[i]!];
  }
  let circle: Circle = { c: pts[0]!, r: 0 };
  for (let i = 1; i < pts.length; i++) {
    const pi = pts[i]!;
    if (contains(circle, pi)) continue;
    circle = { c: pi, r: 0 };
    for (let j = 0; j < i; j++) {
      const pj = pts[j]!;
      if (contains(circle, pj)) continue;
      circle = circleFrom2(pi, pj);
      for (let k = 0; k < j; k++) {
        const pk = pts[k]!;
        if (!contains(circle, pk)) circle = circleFrom3(pi, pj, pk);
      }
    }
  }
  return circle;
}

/**
 * Smallest circle enclosing all points, or null for none.
 * shortcut: center found on a local equirectangular projection; for continent-wide spans the center
 * may be slightly off-optimal (radius is still exact haversine, so every point is enclosed).
 * Switch to a spherical algorithm if the family spans continents.
 */
export function smallestEnclosingCircle(points: LatLng[]): { center: LatLng; radiusM: number } | null {
  const unique = [...new Map(points.map((p) => [`${p.lat},${p.lng}`, p])).values()];
  if (unique.length === 0) return null;
  if (unique.length === 1) return { center: unique[0]!, radiusM: 0 };

  const refLat = toRad(unique.reduce((s, p) => s + p.lat, 0) / unique.length);
  const kx = Math.cos(refLat);
  const projected = unique.map((p) => ({ x: toRad(p.lng) * kx, y: toRad(p.lat) }));
  const { c } = welzl(projected);
  const center = { lat: toDeg(c.y), lng: toDeg(c.x / kx) };
  const radiusM = Math.max(...unique.map((p) => haversineMeters(center, p)));
  return { center, radiusM };
}
