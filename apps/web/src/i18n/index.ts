import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './en.json';
import ru from './ru.json';

export type Lang = 'ru' | 'en';
const STORAGE_KEY = 'lang';

const stored = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;

void i18n.use(initReactI18next).init({
  resources: { ru: { translation: ru }, en: { translation: en } },
  lng: stored === 'en' ? 'en' : 'ru',
  fallbackLng: 'ru',
  interpolation: { escapeValue: false }, // React escapes
});

export function setLanguage(lang: Lang) {
  localStorage.setItem(STORAGE_KEY, lang);
  void i18n.changeLanguage(lang);
  document.documentElement.lang = lang;
}

/** "5 minutes ago" in the current language, from epoch ms. */
export function relativeTime(fromMs: number, nowMs: number): string {
  const minutes = Math.round((nowMs - fromMs) / 60_000);
  if (minutes < 1) return i18n.t('status.justNow');
  const rtf = new Intl.RelativeTimeFormat(i18n.language, { numeric: 'auto' });
  if (minutes < 60) return rtf.format(-minutes, 'minute');
  const hours = Math.round(minutes / 60);
  if (hours < 48) return rtf.format(-hours, 'hour');
  return rtf.format(-Math.round(hours / 24), 'day');
}

export default i18n;
