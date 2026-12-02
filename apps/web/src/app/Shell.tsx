import { useTranslation } from 'react-i18next';
import { Link, Outlet } from 'react-router';
import { MapsProvider } from '../features/map/MapsProvider';
import { usePref } from '../lib/prefs';
import { useWakeLock } from '../lib/useWakeLock';
import { TabBar } from '../ui/TabBar';

export const KEEP_AWAKE = 'keepAwake';

export function Shell() {
  const { t } = useTranslation();
  useWakeLock(usePref(KEEP_AWAKE));
  return (
    <div className="shell">
      <header className="shell-header">
        <h1>🕰️ {t('app.title')}</h1>
        <Link to="/settings" className="icon-button" aria-label={t('settings.title')}>
          ⚙️
        </Link>
      </header>
      <main className="shell-main">
        <MapsProvider>
          <Outlet />
        </MapsProvider>
      </main>
      <TabBar />
    </div>
  );
}
