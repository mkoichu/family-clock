import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { BigButton } from '../../ui/BigButton';
import { LoginScreen } from './LoginScreen';
import { useAuth } from './useAuth';

export function AuthGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { status, user, signOut } = useAuth();
  if (status === 'loading') {
    return (
      <main className="center-screen" role="status">
        <div className="hero-clock spin" aria-hidden="true">
          🕰️
        </div>
        <p className="lead">{t('common.loading')}</p>
      </main>
    );
  }
  if (status === 'signedOut') return <LoginScreen />;
  if (status === 'denied') {
    return (
      <main className="center-screen">
        <h1 className="display">{t('auth.noAccessTitle')}</h1>
        <p className="lead">{t('auth.noAccessText', { email: user?.email ?? '' })}</p>
        <BigButton icon="🚪" variant="secondary" onClick={() => void signOut()}>
          {t('auth.signOut')}
        </BigButton>
      </main>
    );
  }
  return <>{children}</>;
}
