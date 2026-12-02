import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BigButton } from '../../ui/BigButton';
import { useAuth } from './useAuth';

export function LoginScreen() {
  const { t } = useTranslation();
  const { signIn } = useAuth();
  const [error, setError] = useState(false);
  return (
    <main className="center-screen">
      <div className="hero-clock" aria-hidden="true">
        🕰️
      </div>
      <h1 className="display">{t('app.title')}</h1>
      <p className="lead">{t('auth.tagline')}</p>
      <BigButton
        icon="🔑"
        onClick={() => {
          setError(false);
          signIn().catch(() => setError(true));
        }}
      >
        {t('auth.signIn')}
      </BigButton>
      {error && <p role="alert">{t('common.error')}</p>}
    </main>
  );
}
