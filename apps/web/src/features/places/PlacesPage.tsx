import type { Place } from '@family-clock/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BigButton } from '../../ui/BigButton';
import { useFamilyData, usePlaceRadius } from '../data/FamilyData';
import { PlaceEditor } from './PlaceEditor';

export function PlacesPage() {
  const { t } = useTranslation();
  const { places } = useFamilyData();
  const familyM = usePlaceRadius();
  const [editing, setEditing] = useState<Place | 'new' | null>(null);
  const sorted = [...places].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div className="member-list">
      <h2>{t('places.title')}</h2>
      <BigButton icon="➕" onClick={() => setEditing('new')}>
        {t('places.add')}
      </BigButton>
      {sorted.length === 0 && <p className="lead">{t('places.empty')}</p>}
      {sorted.map((p) => (
        <button key={p.id} type="button" className="member-row card" onClick={() => setEditing(p)}>
          {p.photo ? (
            <img className="place-photo" src={p.photo} alt="" />
          ) : (
            <span className="place-icon" aria-hidden="true">
              {p.icon}
            </span>
          )}
          <span className="member-text">
            <strong className="member-name">
              {p.icon} {p.name}
            </strong>
            <span className="muted">
              {p.customRadiusM
                ? `⭕ ${t('places.radius', { m: p.customRadiusM })}`
                : t('places.familyRadius', { m: familyM })}
            </span>
          </span>
        </button>
      ))}
      {editing && (
        <PlaceEditor {...(editing !== 'new' && { place: editing })} onClose={() => setEditing(null)} />
      )}
    </div>
  );
}
