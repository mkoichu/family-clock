import { smallestEnclosingCircle, type LatLng, type Member } from '@family-clock/shared';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '../../ui/Avatar';
import { useFamily } from '../data/FamilyData';
import { MemberEditor } from '../members/MemberEditor';
import { MapView, type MapViewProps } from './MapView';

/** A fresh object each time, so focusing the same member again re-pans. */
const toLatLng = ({ lat, lng }: LatLng): LatLng => ({ lat, lng });

export function MapPage() {
  const { t } = useTranslation();
  const { entries, places, placeRadiusM } = useFamily();
  const located = useMemo(() => entries.filter((e) => e.location), [entries]);
  const unavailable = entries.filter((e) => !e.location).map((e) => e.member.name);
  const [query, setQuery] = useState('');
  const [focus, setFocus] = useState<LatLng | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [fitTo, setFitTo] = useState<MapViewProps['circle']>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [editing, setEditing] = useState<Member | null>(null);

  const q = query.trim().toLocaleLowerCase();
  const results = q ? located.filter((e) => e.member.name.toLocaleLowerCase().includes(q)) : [];

  const everyone = useMemo(() => {
    const c = smallestEnclosingCircle(located.map((e) => e.location!));
    return c && c.radiusM > 0 ? c : null;
  }, [located]);
  const circle = showAll ? everyone : null;

  /** Toggles the circle; the camera fits only on the press, so zooming in afterwards sticks. */
  function showEveryone() {
    if (showAll) {
      setShowAll(false);
      setFitTo(null);
      return;
    }
    const fresh = located; // everyone drawn on the map, a stale marker too
    setMessage(fresh.length === 0 ? t('map.nobodyToShow') : null);
    if (fresh.length === 1) setFocus(toLatLng(fresh[0]!.location!));
    setShowAll(fresh.length > 1);
    setFitTo(fresh.length > 1 && everyone ? { ...everyone } : null);
  }

  return (
    <div className="map-page">
      <div className="map-toolbar">
        <div className="map-search">
          <input
            type="search"
            className="search-input"
            placeholder={t('map.searchPlaceholder')}
            aria-label={t('map.searchPlaceholder')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {q && (
            <div className="search-results card">
              {results.length === 0 && <p>{t('map.noResults')}</p>}
              {results.map((e) => (
                <button
                  key={e.member.id}
                  type="button"
                  className="search-result"
                  onClick={() => {
                    setFocus(toLatLng(e.location!));
                    setShowAll(false);
                    setFitTo(null);
                    setQuery('');
                  }}
                >
                  <Avatar src={e.member.avatar} name={e.member.name} size={44} />
                  {e.member.name}
                </button>
              ))}
            </div>
          )}
        </div>
        <button
          type="button"
          className={`icon-circle ${showAll ? 'on' : ''}`}
          aria-label={t('map.showEveryone')}
          title={t('map.showEveryone')}
          aria-pressed={showAll}
          onClick={showEveryone}
        >
          ⭕
        </button>
      </div>
      {unavailable.length > 0 && (
        <p className="map-message unavailable" role="status" aria-label={t('map.unavailableLabel')}>
          {t('map.unavailable', { names: unavailable.join(', ') })}
        </p>
      )}
      {message && (
        <p className="map-message" role="status">
          {message}
        </p>
      )}
      <MapView
        className="map-full"
        entries={located}
        places={places}
        placeRadiusM={placeRadiusM}
        focus={focus}
        circle={circle}
        fitTo={fitTo}
        onSelectMember={(id) => setEditing(entries.find((e) => e.member.id === id)?.member ?? null)}
      />
      {editing && <MemberEditor member={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
