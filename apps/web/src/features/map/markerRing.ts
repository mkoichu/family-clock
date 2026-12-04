import type { LatLng } from '@family-clock/shared';

/** An avatar marker stands ABOVE its map point: picture and name tag, about this big on screen. */
export const MARKER_WIDTH_PX = 52;
export const MARKER_HEIGHT_PX = 74;
/** Room between each marker's far corner and the ring: half the marker's diagonal (≈45), rounded up. */
export const MARKER_CLEARANCE_PX = 48;

const METERS_PER_DEGREE = 111_320;

/** Google Maps' ground resolution at a latitude and zoom. */
export const metersPerPixel = (lat: number, zoom: number) =>
  (156_543.03392 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom;

/**
 * The "everyone" circle as drawn: the smallest circle through the people's points, moved up by half a
 * marker and widened by the clearance, so every whole marker is inside at any zoom (the size of a
 * picture is fixed in pixels, so the margin is too).
 */
export function markerRing(center: LatLng, radiusM: number, zoom: number) {
  const mpp = metersPerPixel(center.lat, zoom);
  return {
    center: { lat: center.lat + (MARKER_HEIGHT_PX / 2) * (mpp / METERS_PER_DEGREE), lng: center.lng },
    radiusM: radiusM + MARKER_CLEARANCE_PX * mpp,
  };
}

/** Camera padding that keeps whole markers (standing above their points) in view. */
export const markerPadding = (extra = 16) => ({
  top: MARKER_HEIGHT_PX + extra,
  bottom: extra,
  left: MARKER_WIDTH_PX / 2 + extra,
  right: MARKER_WIDTH_PX / 2 + extra,
});

/** Camera padding that frames that ring: it reaches this far past the smallest circle on each side. */
export const ringPadding = (extra = 16) => ({
  top: MARKER_CLEARANCE_PX + MARKER_HEIGHT_PX / 2 + extra,
  bottom: MARKER_CLEARANCE_PX - MARKER_HEIGHT_PX / 2 + extra,
  left: MARKER_CLEARANCE_PX + extra,
  right: MARKER_CLEARANCE_PX + extra,
});
