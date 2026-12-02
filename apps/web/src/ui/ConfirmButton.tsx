import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BigButton } from './BigButton';

interface Props {
  icon?: string;
  label: string;
  question: string;
  onConfirm(): void | Promise<void>;
}

/** A destructive action that asks "are you sure?" inline with big Yes / No buttons. */
export function ConfirmButton({ icon = '🗑️', label, question, onConfirm }: Props) {
  const { t } = useTranslation();
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <BigButton icon={icon} variant="danger" onClick={() => setAsking(true)}>
        {label}
      </BigButton>
    );
  }
  return (
    <div className="confirm card" role="group" aria-label={question}>
      <p>
        <strong>{question}</strong>
      </p>
      <div className="button-row">
        <BigButton variant="danger" onClick={() => void onConfirm()}>
          {t('common.yes')}
        </BigButton>
        <BigButton variant="secondary" onClick={() => setAsking(false)}>
          {t('common.no')}
        </BigButton>
      </div>
    </div>
  );
}
