import { useTranslation } from 'react-i18next';

/** A checkbox that, when on, shows a slider for this place's own radius instead of the family one. */
export function RadiusOverride({
  id,
  value,
  familyM,
  onChange,
}: {
  id: string;
  value: number | undefined;
  familyM: number;
  onChange(m: number | undefined): void;
}) {
  const { t } = useTranslation();
  return (
    <div className="field">
      <label className="toggle-row">
        <input
          type="checkbox"
          checked={value !== undefined}
          onChange={(e) => onChange(e.target.checked ? familyM : undefined)}
        />
        <span>
          <strong>{t('places.customRadius')}</strong>
          <br />
          <span className="muted">
            {value === undefined
              ? t('places.familyRadius', { m: familyM })
              : t('places.radius', { m: value })}
          </span>
        </span>
      </label>
      {value !== undefined && (
        <input
          id={id}
          type="range"
          min={50}
          max={2000}
          step={50}
          value={value}
          aria-label={t('places.radius', { m: value })}
          onChange={(e) => onChange(Number(e.target.value))}
        />
      )}
    </div>
  );
}
