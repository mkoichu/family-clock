import { useTranslation } from 'react-i18next';
import { EmojiSearch } from './EmojiSearch';

/** The chosen icon, large, beside one button that opens the whole emoji library. */
export function IconPicker({ value, onChange }: { value: string; onChange(icon: string): void }) {
  const { t } = useTranslation();
  return (
    <div className="field icon-pick" role="group" aria-label={t('places.icon')}>
      <span className="icon-current" role="img" aria-label={`${t('places.icon')}: ${value}`}>
        {value}
      </span>
      <EmojiSearch onPick={onChange} />
    </div>
  );
}
