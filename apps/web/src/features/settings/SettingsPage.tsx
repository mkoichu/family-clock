import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { KEEP_AWAKE } from '../../app/Shell';
import { setLanguage, type Lang } from '../../i18n';
import { setPref, usePref } from '../../lib/prefs';
import { BigButton } from '../../ui/BigButton';
import { Card } from '../../ui/Card';
import { useAuth } from '../auth/useAuth';

const LANGS: { lang: Lang; label: string }[] = [
  { lang: 'ru', label: 'Русский' },
  { lang: 'en', label: 'English' },
];

export function SettingsPage() {
  const { t, i18n } = useTranslation();
  const { user, isAdmin, signOut } = useAuth();
  const keepAwake = usePref(KEEP_AWAKE);
  return (
    <div className="settings-list">
      <h2>{t('settings.title')}</h2>
      <Card>
        <h3>{t('settings.language')}</h3>
        <div className="button-row" role="group" aria-label={t('settings.language')}>
          {LANGS.map(({ lang, label }) => (
            <BigButton
              key={lang}
              variant={i18n.language === lang ? 'primary' : 'secondary'}
              aria-pressed={i18n.language === lang}
              onClick={() => setLanguage(lang)}
            >
              {label}
            </BigButton>
          ))}
        </div>
      </Card>
      <Card>
        <label className="toggle-row">
          <input
            type="checkbox"
            checked={keepAwake}
            onChange={(e) => setPref(KEEP_AWAKE, e.target.checked)}
          />
          <span>
            <strong>{t('settings.keepScreenOn')}</strong>
            <br />
            <span className="muted">{t('settings.keepScreenOnHint')}</span>
          </span>
        </label>
      </Card>
      <Card className="button-row">
        <Link to="/places" className="big-button secondary">
          <span aria-hidden="true">📍</span> {t('settings.places')}
        </Link>
        {isAdmin && (
          <Link to="/admin" className="big-button secondary">
            <span aria-hidden="true">👥</span> {t('settings.viewers')}
          </Link>
        )}
      </Card>
      <Card>
        <p className="muted">{t('settings.signedInAs', { email: user?.email ?? '' })}</p>
        <BigButton icon="🚪" variant="danger" onClick={() => void signOut()}>
          {t('auth.signOut')}
        </BigButton>
      </Card>
    </div>
  );
}
