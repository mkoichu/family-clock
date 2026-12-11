import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

/** A configured place at a glance: icon, name, address (and a detail line), with a small ✏️ to edit it. */
export function PlaceSummary({
  icon,
  name,
  address,
  detail,
  onEdit,
}: {
  icon: ReactNode;
  name: string;
  address?: string;
  detail?: string;
  onEdit(): void;
}) {
  const { t } = useTranslation();
  return (
    <div className="place-summary">
      <span className="place-summary-icon" aria-hidden="true">
        {icon}
      </span>
      <span className="place-summary-text">
        <strong>{name}</strong>
        {address && <span>{address}</span>}
        {detail && <span className="muted">{detail}</span>}
      </span>
      <button
        type="button"
        className="edit-button"
        aria-label={t('places.editOne', { name })}
        onClick={onEdit}
      >
        ✏️
      </button>
    </div>
  );
}
