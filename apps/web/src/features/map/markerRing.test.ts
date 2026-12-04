import { describe, expect, it } from 'vitest';
import { MARKER_HEIGHT_PX, MARKER_WIDTH_PX, markerPadding, markerRing, metersPerPixel } from './markerRing';

describe('markerPadding', () => {
  it('leaves room above a point for the avatar and tag, and half a tag to each side', () => {
    const p = markerPadding(0);
    expect(p.top).toBe(MARKER_HEIGHT_PX);
    expect(p.left).toBe(MARKER_WIDTH_PX / 2);
  });
});

describe('metersPerPixel', () => {
  it("is Google's 156543 m at zoom 0 on the equator, halves per zoom, shrinks with latitude", () => {
    expect(metersPerPixel(0, 0)).toBeCloseTo(156_543.03, 1);
    expect(metersPerPixel(0, 11)).toBeCloseTo(metersPerPixel(0, 10) / 2, 6);
    expect(metersPerPixel(60, 10)).toBeCloseTo(metersPerPixel(0, 10) / 2, 3);
  });
});

describe('markerRing: the "everyone" circle must hold whole avatars and name tags, not just their points', () => {
  const zoom = 12;
  const mpp = metersPerPixel(0, zoom); // equator: 1° ≈ 111,320 m both ways, so checks can be flat
  const px = (v: number) => (v * 111_320) / mpp;
  const pins = [
    { point: { lat: 0, lng: 0 }, w: 52, h: 74 },
    { point: { lat: 0.03, lng: 0.05 }, w: 150, h: 84 }, // a long name makes the tag wider than the picture
    { point: { lat: -0.02, lng: 0.01 }, w: 52, h: 74 },
  ];

  it('every corner of every marker is inside the ring', () => {
    const ring = markerRing(pins, zoom)!;
    for (const { point, w, h } of pins)
      for (const [dx, dy] of [
        [-w / 2, 0],
        [w / 2, 0],
        [-w / 2, h], // markers rise above their point (north)
        [w / 2, h],
      ] as const)
        expect(
          Math.hypot(px(point.lng - ring.center.lng) + dx, px(point.lat - ring.center.lat) + dy),
        ).toBeLessThanOrEqual(ring.radiusM / mpp + 1e-6);
  });

  it('is bigger than the circle through the bare points, so a name tag is not cut off', () => {
    const wide = markerRing(pins, zoom)!;
    const bare = markerRing(
      pins.map((p) => ({ ...p, w: 0, h: 0 })),
      zoom,
      0,
    )!;
    expect(wide.radiusM).toBeGreaterThan(bare.radiusM);
  });

  it('keeps the margin in pixels at any zoom, so a closer look never cuts a picture off', () => {
    const one = [{ point: { lat: 0, lng: 0 }, w: 100, h: 0 }];
    for (const z of [8, 12, 16])
      expect(markerRing(one, z, 10)!.radiusM / metersPerPixel(0, z)).toBeCloseTo(50 + 10, 0);
  });

  it('is null when nobody is on the map', () => {
    expect(markerRing([], zoom)).toBeNull();
  });
});
