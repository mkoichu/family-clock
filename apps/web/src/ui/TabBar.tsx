import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';

const TABS = [
  { to: '/list', icon: '📋', key: 'tabs.list' },
  { to: '/map', icon: '🗺️', key: 'tabs.map' },
  { to: '/clock', icon: '🕰️', key: 'tabs.clock' },
  { to: '/places', icon: '📍', key: 'tabs.places' },
] as const;

export function TabBar() {
  const { t } = useTranslation();
  return (
    <nav className="tab-bar">
      {TABS.map((tab) => (
        <NavLink key={tab.to} to={tab.to} className="tab">
          <span className="tab-icon" aria-hidden="true">
            {tab.icon}
          </span>
          <span>{t(tab.key)}</span>
        </NavLink>
      ))}
    </nav>
  );
}
