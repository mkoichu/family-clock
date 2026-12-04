import { useTranslation } from 'react-i18next';
import { Link, Outlet, useLocation } from 'react-router';
import { MapsProvider } from '../features/map/MapsProvider';
import { usePref } from '../lib/prefs';
import { useWakeLock } from '../lib/useWakeLock';
import { ErrorBoundary } from '../ui/ErrorBoundary';
import { TabBar, useSwipeTabs } from '../ui/TabBar';

export const KEEP_AWAKE = 'keepAwake';

/** Pages outside the tab bar, and where their back button leads (never browser history: it can leave the app). */
const PARENT: Record<string, string> = { '/settings': '/clock', '/places': '/clock', '/admin': '/settings' };

export function Shell() {
  const { t } = useTranslation();
  useWakeLock(usePref(KEEP_AWAKE));
  const { pathname } = useLocation();
  const parent = PARENT[pathname];
  const swipe = useSwipeTabs();
  return (
    <div className="shell">
      <header className="shell-header">
        {parent ? (
          <Link to={parent} className="back-button">
            <span aria-hidden="true">←</span> {t('common.back')}
          </Link>
        ) : (
          <h1>
            <Link to="/clock" className="home-link">
              🕰️ <span className="app-title">{t('app.title')}</span>
            </Link>
          </h1>
        )}
        <nav className="header-links">
          {/* Special places edit data, so they sit apart from the three view tabs. */}
          <Link to="/places" className="places-link">
            <span aria-hidden="true">📍</span> {t('tabs.places')}
          </Link>
          <Link to="/settings" className="icon-button" aria-label={t('settings.title')}>
            ⚙️
          </Link>
        </nav>
      </header>
      <TabBar />
      <main className="shell-main" {...swipe}>
        <MapsProvider>
          {/* Keyed by page: a crash on one tab leaves the header and tabs working, and another tab starts fresh. */}
          <ErrorBoundary key={pathname}>
            <Outlet />
          </ErrorBoundary>
        </MapsProvider>
      </main>
    </div>
  );
}
