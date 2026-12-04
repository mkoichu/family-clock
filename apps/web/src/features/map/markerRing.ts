import { smallestEnclosingCircle, type LatLng } from '@family-clock/shared';

/** A marker stands ABOVE its map point, centred on it. Used when its real size can't be measured. */
export const MARKER_WIDTH_PX = 130; // a name tag is as wide as the name, so this is the generous case
export const MARKER_HEIGHT_PX = 90;
/** Space left between the ring and the farthest marker corner. */
export const RING_MARGIN_PX = 10;

const METERS_PER_DEGREE = 111_320;

/** Google Maps' ground resolution at a latitude and zoom. */
export const metersPerPixel = (lat: number, zoom: number) =>
  (156_543.03392 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom;

/** A marker on the map: its point, and the size on screen of the picture plus name tag above it. */
export type Pin = { point: LatLng; w: number; h: number };

/**
 * The "everyone" circle as drawn: the smallest circle holding every corner of every whole marker
 * (picture and name tag), not just the points they stand on. Markers keep their pixel size at any
 * zoom, so the ring is worked out for the current zoom and redrawn when it changes.
 */
export function markerRing(pins: Pin[], zoom: number, margin = RING_MARGIN_PX) {
  const corners = pins.flatMap(({ point, w, h }) => {
    const mpp = metersPerPixel(point.lat, zoom);
    const dLat = (h * mpp) / METERS_PER_DEGREE;
    const dLng = (w / 2) * (mpp / (METERS_PER_DEGREE * Math.cos((point.lat * Math.PI) / 180)));
    return [
      { lat: point.lat, lng: point.lng - dLng },
      { lat: point.lat, lng: point.lng + dLng },
      { lat: point.lat + dLat, lng: point.lng - dLng },
      { lat: point.lat + dLat, lng: point.lng + dLng },
    ];
  });
  const c = smallestEnclosingCircle(corners);
  return c && { center: c.center, radiusM: c.radiusM + margin * metersPerPixel(c.center.lat, zoom) };
}

/** Camera padding that keeps whole markers (standing above their points) in view. */
export const markerPadding = (extra = 16) => ({
  top: MARKER_HEIGHT_PX + extra,
  bottom: extra,
  left: MARKER_WIDTH_PX / 2 + extra,
  right: MARKER_WIDTH_PX / 2 + extra,
});
