import { memberColor } from '../members/colors';
import { DEFAULT_PLACE_RADIUS_M, type LatLng } from '@family-clock/shared';
import { AdvancedMarker, Map, useMap } from '@vis.gl/react-google-maps';
import { useEffect, useRef } from 'react';
import { Avatar } from '../../ui/Avatar';
import { markerPadding, markerRing, MARKER_HEIGHT_PX, MARKER_WIDTH_PX } from './markerRing';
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
function MapCircle({ center, radiusM, faint }: { center: LatLng; radiusM: number; faint?: boolean }) {
  const map = useMap();
  const circle = useRef<google.maps.Circle | null>(null);
  useEffect(() => {
    if (!map) return;
    const c = new google.maps.Circle({
      map,
      clickable: false,
      strokeColor: '#8a6d12',
      strokeWeight: 1,
      fillColor: '#c9a227',
      fillOpacity: 0.08,
    });
    circle.current = c;
    return () => c.setMap(null);
  }, [map, faint]);
  useEffect(() => {
    circle.current?.setCenter(center);
    circle.current?.setRadius(radiusM);
  }, [center, radiusM, map]);
  return null;
}

/** The size on screen of a member's picture and name tag, as drawn (a long name makes it wide). */
function pinsOf(map: google.maps.Map, entries: MapViewProps['entries']) {
  return entries.flatMap(({ member, location }) => {
    if (!location) return [];
    const el = map.getDiv().querySelector<HTMLElement>(`[data-pin="${CSS.escape(member.id)}"]`);
    // a few pixels for the gold ring and shadow around a picture
    return [
      {
        point: location,
        w: (el?.offsetWidth ?? MARKER_WIDTH_PX) + 8,
        h: (el?.offsetHeight ?? MARKER_HEIGHT_PX) + 8,
      },
    ];
  });
}

function boundsOfRing(r: { center: LatLng; radiusM: number }) {
  return boundsOf(r.center, r.radiusM);
}

/** The "everyone" ring around whole markers; redrawn on zoom (marker size is fixed in pixels). With
 *  `fit`, also frames it: a few passes, as the ring changes size with the zoom it is framed at. */
function EveryoneRing({ entries, fit }: { entries: MapViewProps['entries']; fit: unknown }) {
  const map = useMap();
  const circle = useRef<google.maps.Circle | null>(null);
  const ringNow = () => (map ? markerRing(pinsOf(map, entries), map.getZoom() ?? 15) : null);
  useEffect(() => {
    if (!map) return;
    const c = new google.maps.Circle({
      map,
      clickable: false,
      strokeColor: '#c9a227',
      strokeWeight: 3,
      fillColor: '#1b2a4a',
      fillOpacity: 0.1,
    });
    circle.current = c;
    return () => c.setMap(null);
  }, [map]);
  useEffect(() => {
    if (!map) return;
    const draw = () => {
      const r = ringNow();
      if (!r) return;
      circle.current?.setCenter(r.center);
      circle.current?.setRadius(r.radiusM);
    };
    draw();
    const l = map.addListener('zoom_changed', draw);
    return () => l.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, entries]);
  useEffect(() => {
    if (!map || !fit) return;
    let passes = 0;
    const frame = () => {
      const r = ringNow();
      if (r) map.fitBounds(boundsOfRing(r), 16);
    };
    frame();
    const l = map.addListener('idle', () => {
      const r = ringNow();
      const view = map.getBounds();
      const b = r && boundsOfRing(r);
      const inside =
        view &&
        b &&
        view.contains({ lat: b.north, lng: b.east }) &&
        view.contains({ lat: b.south, lng: b.west });
      if (inside || ++passes > 3) l.remove();
      else frame();
    });
    return () => l.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, fit]);
  return null;
}

/** Moves the camera when focus changes, and fits everyone once at start. */
function Camera({ focus, entries }: Pick<MapViewProps, 'focus' | 'entries'>) {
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
          <MapCircle key={`pc-${p.id}`} center={p} radiusM={p.customRadiusM ?? placeRadiusM} faint />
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
                <span
                  data-pin={member.id}
                  className={`member-pin ${place ? 'at-place' : ''} ${stale ? 'stale' : ''}`}
                >
                  <Avatar src={member.avatar} name={member.name} size={52} color={memberColor(member)} />
                  <span className="pin-label">
                    {place && `${place.icon} `}
                    {member.name}
                  </span>
                </span>
              </AdvancedMarker>
            ),
        )}
        {circle && <EveryoneRing entries={entries} fit={fitTo} />}
        <Camera focus={focus} entries={entries} />
      </Map>
    </div>
  );
}
