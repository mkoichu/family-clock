import { describe, expect, it } from 'vitest';
import {
  MARKER_CLEARANCE_PX,
  MARKER_HEIGHT_PX,
  MARKER_WIDTH_PX,
  markerPadding,
  markerRing,
  metersPerPixel,
  ringPadding,
} from './markerRing';

describe('camera padding', () => {
  it('leaves room above a point for the avatar and tag, and frames the ring on every side', () => {
    expect(markerPadding().top).toBeGreaterThanOrEqual(MARKER_HEIGHT_PX);
    const p = ringPadding(0);
    expect(p.left).toBe(MARKER_CLEARANCE_PX);
    expect(p.top).toBe(MARKER_CLEARANCE_PX + MARKER_HEIGHT_PX / 2); // the ring is moved up by half a marker
    expect(p.bottom).toBe(MARKER_CLEARANCE_PX - MARKER_HEIGHT_PX / 2);
  });
});

describe('metersPerPixel', () => {
  it("is Google's 156543 m at zoom 0 on the equator, halves per zoom, shrinks with latitude", () => {
    expect(metersPerPixel(0, 0)).toBeCloseTo(156_543.03, 1);
    expect(metersPerPixel(0, 11)).toBeCloseTo(metersPerPixel(0, 10) / 2, 6);
    expect(metersPerPixel(60, 10)).toBeCloseTo(metersPerPixel(0, 10) / 2, 3);
  });
});

describe('markerRing: the "everyone" circle must hold whole avatars, not just their map points', () => {
  const zoom = 12;
  const center = { lat: 0, lng: 0 }; // equator: 1° ≈ 111,320 m both ways, so the check can be flat
  const mpp = metersPerPixel(0, zoom);
  const R = 3000; // m, the smallest circle through the people's points
  const ring = markerRing(center, R, zoom);
  const toPx = (lat: number, lng: number) => [(lng * 111_320) / mpp, (lat * 111_320) / mpp] as const;

  it('every corner of every marker (width × height, standing above its point) is inside the ring', () => {
    const [cx, cy] = toPx(ring.center.lat, ring.center.lng);
    const rPx = ring.radiusM / mpp;
    for (let deg = 0; deg < 360; deg += 15) {
      const px = (R / mpp) * Math.sin((deg * Math.PI) / 180); // a person on the smallest circle
      const py = (R / mpp) * Math.cos((deg * Math.PI) / 180);
      for (const [dx, dy] of [
        [-MARKER_WIDTH_PX / 2, 0],
        [MARKER_WIDTH_PX / 2, 0],
        [-MARKER_WIDTH_PX / 2, MARKER_HEIGHT_PX], // map y points north, markers rise above the point
        [MARKER_WIDTH_PX / 2, MARKER_HEIGHT_PX],
      ] as const)
        expect(Math.hypot(px + dx - cx, py + dy - cy)).toBeLessThanOrEqual(rPx + 1e-6);
    }
  });

  it('keeps the clearance in pixels at any zoom, so a closer look never cuts a picture off', () => {
    for (const z of [8, 12, 16]) {
      const r = markerRing(center, 500, z);
      expect(r.radiusM - 500).toBeCloseTo(MARKER_CLEARANCE_PX * metersPerPixel(0, z), 6);
    }
  });
});
