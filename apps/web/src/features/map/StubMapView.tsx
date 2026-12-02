import { useTranslation } from 'react-i18next';
import type { MapViewProps } from './MapView';

/** Plain-HTML stand-in for the map; e2e tests drive it through these buttons. */
export function StubMapView({
  entries,
  places,
  focus,
  circle,
  onSelectMember,
  onPick,
  className,
}: MapViewProps) {
  const { t } = useTranslation();
  return (
    <div className={`map stub-map ${className ?? ''}`} data-testid="stub-map">
      {entries.map((e) => (
        <button
          key={e.member.id}
          type="button"
          data-testid={`marker-${e.member.id}`}
          onClick={() => onSelectMember(e.member.id)}
        >
          {e.place?.icon ?? '📍'} {e.member.name}
        </button>
      ))}
      {places.map((p) => (
        <span key={p.id} data-testid={`place-${p.id}`}>
          {p.icon} {p.name}
        </span>
      ))}
      {focus && (
        <p data-testid="focus">
          focus {focus.lat.toFixed(4)},{focus.lng.toFixed(4)}
        </p>
      )}
      {circle && <p data-testid="circle">circle {Math.round(circle.radiusM)} m</p>}
      {onPick && (
        <button type="button" onClick={() => onPick({ lat: 32.0809, lng: 34.7806 })}>
          {t('map.tapToPick')}
        </button>
      )}
    </div>
  );
}
