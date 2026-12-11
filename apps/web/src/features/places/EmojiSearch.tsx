import ruData from 'emoji-picker-element-data/ru/cldr/data.json?url';
import enData from 'emoji-picker-element-data/en/cldr/data.json?url';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

/** `onPick` should be stable (a state setter). A button that opens the phone-style emoji library with search, loaded only when asked. */
export function EmojiSearch({ onPick }: { onPick(emoji: string): void }) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const ru = i18n.language === 'ru';

  useEffect(() => {
    if (!open) return;
    let picker: HTMLElement | undefined;
    let live = true;
    void Promise.all([
      import('emoji-picker-element'),
      ru ? import('emoji-picker-element/i18n/ru_RU').then((m) => m.default) : undefined,
    ]).then(([{ Picker }, strings]) => {
      if (!live || !box.current) return;
      picker = new Picker({
        locale: ru ? 'ru' : 'en',
        dataSource: ru ? ruData : enData,
        ...(strings && { i18n: strings }),
      });
      picker.addEventListener('emoji-click', (e) => {
        const emoji = (e as CustomEvent<{ unicode?: string }>).detail.unicode;
        if (emoji) onPick(emoji);
        setOpen(false);
      });
      box.current.append(picker);
    });
    return () => {
      live = false;
      picker?.remove();
    };
  }, [open, ru, onPick]);

  return (
    <>
      <button
        type="button"
        className="big-button secondary"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span aria-hidden="true">🔍</span> {t('places.chooseIcon')}
      </button>
      {open && <div ref={box} className="emoji-search" />}
    </>
  );
}
