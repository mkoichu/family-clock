import { useTranslation } from 'react-i18next';
import { Link, Outlet, useLocation } from 'react-router';
import { MapsProvider } from '../features/map/MapsProvider';
import { usePref } from '../lib/prefs';
import { useWakeLock } from '../lib/useWakeLock';
import { TabBar } from '../ui/TabBar';

export const KEEP_AWAKE = 'keepAwake';

/** Pages outside the tab bar, and where their back button leads (never browser history: it can leave the app). */
const PARENT: Record<string, string> = { '/settings': '/list', '/admin': '/settings' };

export function Shell() {
  const { t } = useTranslation();
  useWakeLock(usePref(KEEP_AWAKE));
  const parent = PARENT[useLocation().pathname];
  return (
    <div className="shell">
      <header className="shell-header">
        {parent ? (
          <Link to={parent} className="back-button">
            <span aria-hidden="true">←</span> {t('common.back')}
          </Link>
        ) : (
          <h1>
            <Link to="/list" className="home-link">
              🕰️ {t('app.title')}
            </Link>
          </h1>
        )}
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
