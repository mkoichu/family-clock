import { memberColor } from '../members/colors';
import { DEFAULT_PLACE_RADIUS_M, type LatLng } from '@family-clock/shared';
import { AdvancedMarker, Map, useMap } from '@vis.gl/react-google-maps';
import { useEffect, useRef } from 'react';
import { Avatar } from '../../ui/Avatar';
import { markerPadding, markerRing, ringPadding } from './markerRing';
import type { MapViewProps } from './MapView';

const DEFAULT_CENTER = { lat: 32.0809, lng: 34.7806 };
const MAP_ID = import.meta.env.VITE_MAPS_MAP_ID || 'DEMO_MAP_ID';

function boundsOf(center: LatLng, radiusM: number) {
  const dLat = radiusM / 111_320;
  const dLng = radiusM / (111_320 * Math.cos((center.lat * Math.PI) / 180));
  return {
    north: center.lat + dLat,
    south: center.lat - dLat,
    east: center.lng + dLng,
    west: center.lng - dLng,
  };
}

/** A google.maps.Circle bound to the map's lifetime (removed on unmount, updated in place). */
function MapCircle({
  center,
  radiusM,
  faint,
  aroundMarkers,
}: {
  center: LatLng;
  radiusM: number;
  faint?: boolean;
  /** Draw it as the ring that holds whole avatar markers (the "everyone" circle), at any zoom. */
  aroundMarkers?: boolean;
}) {
  const map = useMap();
  const circle = useRef<google.maps.Circle | null>(null);
  useEffect(() => {
    if (!map) return;
    const c = new google.maps.Circle({
      map,
      clickable: false,
      strokeColor: faint ? '#8a6d12' : '#c9a227',
      strokeWeight: faint ? 1 : 3,
      fillColor: faint ? '#c9a227' : '#1b2a4a',
      fillOpacity: faint ? 0.08 : 0.1,
    });
    circle.current = c;
    return () => c.setMap(null);
  }, [map, faint]);
  useEffect(() => {
    if (!map) return;
    // The ring around avatar markers keeps a margin in pixels, so it is redrawn when the zoom changes.
    const draw = () => {
      const shown = aroundMarkers ? markerRing(center, radiusM, map.getZoom() ?? 15) : { center, radiusM };
      circle.current?.setCenter(shown.center);
      circle.current?.setRadius(shown.radiusM);
    };
    draw();
    if (!aroundMarkers) return;
    const l = map.addListener('zoom_changed', draw);
    return () => l.remove();
  }, [center, radiusM, map, aroundMarkers]);
  return null;
}

/** Moves the camera when focus or the "everyone" circle changes, and fits everyone once at start. */
function Camera({ focus, fitTo, entries }: Pick<MapViewProps, 'focus' | 'fitTo' | 'entries'>) {
  const map = useMap();
  const fitted = useRef(false);
  useEffect(() => {
    if (!map || fitted.current || entries.length === 0) return;
    fitted.current = true;
    const b = new google.maps.LatLngBounds();
    for (const e of entries) if (e.location) b.extend(e.location);
    if (entries.length === 1) map.setCenter(b.getCenter());
    else map.fitBounds(b, markerPadding());
  }, [map, entries]);
  useEffect(() => {
    if (!map || !focus) return;
    map.panTo(focus);
    map.setZoom(Math.max(map.getZoom() ?? 15, 15));
  }, [map, focus]);
  useEffect(() => {
    if (map && fitTo) map.fitBounds(boundsOf(fitTo.center, fitTo.radiusM), ringPadding());
  }, [map, fitTo]);
  return null;
}

export function GoogleMapView({
  entries,
  places,
  placeRadiusM = DEFAULT_PLACE_RADIUS_M,
  focus,
  circle,
  fitTo,
  onSelectMember,
  onPick,
  className,
}: MapViewProps) {
  return (
    <div className={`map ${className ?? ''}`}>
      <Map
        mapId={MAP_ID}
        defaultCenter={entries[0]?.location ?? DEFAULT_CENTER}
        defaultZoom={12}
        gestureHandling="greedy"
        clickableIcons={false}
        streetViewControl={false}
        mapTypeControl={false}
        onClick={(e) => {
          const p = e.detail.latLng;
          if (p && onPick) onPick(p);
        }}
      >
        {places.map((p) => (
          <AdvancedMarker key={`place-${p.id}`} position={p} title={p.name} zIndex={1}>
            <span className="place-pin" aria-hidden="true">
              {p.icon}
            </span>
          </AdvancedMarker>
        ))}
        {places.map((p) => (
          <MapCircle key={`pc-${p.id}`} center={p} radiusM={placeRadiusM} faint />
        ))}
        {entries.map(
          ({ member, location, place, stale }) =>
            location && (
              <AdvancedMarker
                key={member.id}
                position={location}
                title={member.name}
                zIndex={10}
                onClick={() => onSelectMember(member.id)}
              >
                <span className={`member-pin ${place ? 'at-place' : ''} ${stale ? 'stale' : ''}`}>
                  <Avatar src={member.avatar} name={member.name} size={52} color={memberColor(member)} />
                  <span className="pin-label">
                    {place && `${place.icon} `}
                    {member.name}
                  </span>
                </span>
              </AdvancedMarker>
            ),
        )}
        {circle && <MapCircle center={circle.center} radiusM={circle.radiusM} aroundMarkers />}
        <Camera focus={focus} fitTo={fitTo} entries={entries} />
      </Map>
    </div>
  );
}
