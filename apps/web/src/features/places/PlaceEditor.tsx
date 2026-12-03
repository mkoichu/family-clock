import { placeInputSchema, type LatLng, type Place } from '@family-clock/shared';
import { useMemo, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { BigButton } from '../../ui/BigButton';
import { ConfirmButton } from '../../ui/ConfirmButton';
import { Dialog } from '../../ui/Dialog';
import { placesRepo } from '../data/repos';
import { AddressSuggestions } from '../map/AddressSuggestions';
import { useGeocoder } from '../map/geocoder';
import { MapView } from '../map/MapView';
import { resizeAvatar } from '../members/resizeAvatar';
import { EmojiSearch } from './EmojiSearch';

export const PLACE_ICONS = [
  '❤️',
  '🏠',
  '🏫',
  '🏥',
  '🛒',
  '☕',
  '🍽️',
  '🏖️',
  '🌳',
  '⛪',
  '🕍',
  '🏋️',
  '🎭',
  '🎬',
  '📚',
  '🏊',
  '⚽',
  '🚉',
  '✈️',
  '🏢',
  '🏦',
  '💊',
  '🐾',
  '🎵',
];
export const DEFAULT_RADIUS_M = 150;

export function PlaceEditor({ place, onClose }: { place?: Place; onClose(): void }) {
  const { t } = useTranslation();
  const geocode = useGeocoder();
  const [name, setName] = useState(place?.name ?? '');
  const [icon, setIcon] = useState(place?.icon ?? PLACE_ICONS[0]!);
  const [photo, setPhoto] = useState(place?.photo);
  const [radiusM, setRadiusM] = useState(place?.radiusM ?? DEFAULT_RADIUS_M);
  const [point, setPoint] = useState<LatLng | null>(place ? { lat: place.lat, lng: place.lng } : null);
  const [address, setAddress] = useState('');
  const [found, setFound] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const circle = useMemo(() => (point ? { center: point, radiusM } : null), [point, radiusM]);

  async function findAddress(text = address) {
    const r = await geocode(text.trim());
    if (r) {
      setPoint({ lat: r.lat, lng: r.lng });
      setFound(r.address);
      setError(null);
    } else setError('members.addressNotFound');
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!point) return setError('places.needLocation');
    const parsed = placeInputSchema.safeParse({ name, icon, ...(photo && { photo }), ...point, radiusM });
    if (!parsed.success)
      return setError(parsed.error.issues[0]?.path[0] === 'name' ? 'places.invalidName' : 'common.error');
    try {
      if (place) await placesRepo.update(place.id, parsed.data);
      else await placesRepo.create(parsed.data);
      onClose();
    } catch {
      setError('common.error');
    }
  }

  return (
    <Dialog title={place ? t('places.edit') : t('places.add')} onClose={onClose}>
      <form onSubmit={(e) => void save(e)} noValidate>
        <div className="field">
          <label htmlFor="place-name">{t('places.name')}</label>
          <input id="place-name" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <fieldset className="field icon-grid">
          <legend>{t('places.icon')}</legend>
          {(PLACE_ICONS.includes(icon) ? PLACE_ICONS : [icon, ...PLACE_ICONS]).map((i) => (
            <label key={i} className={i === icon ? 'icon-choice selected' : 'icon-choice'}>
              <input
                type="radio"
                name="icon"
                value={i}
                aria-label={i}
                checked={i === icon}
                onChange={() => setIcon(i)}
                className="visually-hidden"
              />
              <span aria-hidden="true">{i}</span>
            </label>
          ))}
          <EmojiSearch onPick={setIcon} />
        </fieldset>
        <div className="field">
          <label htmlFor="place-address">
            {t('places.location')} — {t('members.address')}
          </label>
          <input
            id="place-address"
            autoComplete="off"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
          <AddressSuggestions
            text={address}
            onPick={(s) => {
              setAddress(s);
              void findAddress(s);
            }}
          />
          <BigButton
            variant="secondary"
            icon="🔎"
            onClick={() => void findAddress()}
            disabled={!address.trim()}
          >
            {t('members.findAddress')}
          </BigButton>
          {found && <span>✅ {t('places.found', { address: found })}</span>}
        </div>
        <MapView
          className="map-picker"
          entries={[]}
          places={[]}
          focus={point}
          circle={circle}
          onSelectMember={() => {}}
          onPick={(p) => {
            setPoint(p);
            setFound(null);
            setError(null);
          }}
        />
        <div className="field">
          <label htmlFor="place-radius">{t('places.radius', { m: radiusM })}</label>
          <input
            id="place-radius"
            type="range"
            min={30}
            max={5000}
            step={10}
            value={radiusM}
            onChange={(e) => setRadiusM(Number(e.target.value))}
          />
        </div>
        <div className="field avatar-field">
          {photo && <img className="place-photo" src={photo} alt="" />}
          <label className="big-button secondary">
            <span aria-hidden="true">📷</span> {t('places.photo')}
            <input
              type="file"
              accept="image/*"
              className="visually-hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f)
                  resizeAvatar(f, 400)
                    .then(setPhoto)
                    .catch(() => setError('common.error'));
              }}
            />
          </label>
        </div>
        {error && (
          <p className="field-error" role="alert">
            {t(error)}
          </p>
        )}
        <div className="button-row">
          <BigButton type="submit" icon="💾">
            {t('common.save')}
          </BigButton>
          <BigButton variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </BigButton>
        </div>
      </form>
      {place && (
        <>
          <hr />
          <ConfirmButton
            label={t('common.delete')}
            question={t('places.removeConfirm', { name: place.name })}
            onConfirm={async () => {
              await placesRepo.remove(place.id);
              onClose();
            }}
          />
        </>
      )}
    </Dialog>
  );
}
