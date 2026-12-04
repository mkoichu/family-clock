import { useTranslation } from 'react-i18next';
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

/** The quick icons plus the full emoji library; `name` keeps several pickers on one page apart. */
export function IconPicker({
  value,
  onChange,
  name,
}: {
  value: string;
  onChange(icon: string): void;
  name: string;
}) {
  const { t } = useTranslation();
  return (
    <fieldset className="field icon-grid">
      <legend>{t('places.icon')}</legend>
      {(PLACE_ICONS.includes(value) ? PLACE_ICONS : [value, ...PLACE_ICONS]).map((i) => (
        <label key={i} className={i === value ? 'icon-choice selected' : 'icon-choice'}>
          <input
            type="radio"
            name={name}
            value={i}
            aria-label={i}
            checked={i === value}
            onChange={() => onChange(i)}
            className="visually-hidden"
          />
          <span aria-hidden="true">{i}</span>
        </label>
      ))}
      <EmojiSearch onPick={onChange} />
    </fieldset>
  );
}
