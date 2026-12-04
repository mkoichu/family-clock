import { useRef, type TouchEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../features/auth/useAuth';

const TABS = [
  { to: '/clock', icon: '🕰️', key: 'tabs.clock' },
  { to: '/list', icon: '📋', key: 'tabs.list' },
  { to: '/map', icon: '🗺️', key: 'tabs.map' },
] as const;
const COSTS = { to: '/costs', icon: '💰', key: 'tabs.costs' } as const;

/** The view tabs; Expenses is a fourth one for the admin only. */
export const useTabs = () => (useAuth().isAdmin ? [...TABS, COSTS] : [...TABS]);

/** Where a touch must not turn into a tab change: it already means something there. */
const OWN_GESTURES = '.map, .dialog, [role="dialog"], input, textarea, select, .crop-area, .table-wrap';
const MIN_SWIPE_PX = 70;

/** Swipe left or right to go to the next or previous tab. */
export function useSwipeTabs() {
  const tabs = useTabs();
  const navigate = useNavigate();
  const here = useLocation().pathname;
  const start = useRef<{ x: number; y: number } | null>(null);
  return {
    onTouchStart(e: TouchEvent) {
      const t = e.touches[0];
      const own = (e.target as Element).closest?.(OWN_GESTURES);
      start.current = t && !own ? { x: t.clientX, y: t.clientY } : null;
    },
    onTouchEnd(e: TouchEvent) {
      const t = e.changedTouches[0];
      const s = start.current;
      start.current = null;
      if (!t || !s) return;
      const dx = t.clientX - s.x;
      const dy = t.clientY - s.y;
      if (Math.abs(dx) < MIN_SWIPE_PX || Math.abs(dy) > Math.abs(dx) / 2) return;
      const next = tabs[tabs.findIndex((tab) => tab.to === here) + (dx < 0 ? 1 : -1)];
      if (tabs.some((tab) => tab.to === here) && next) navigate(next.to);
    },
  };
}

export function TabBar() {
  const { t } = useTranslation();
  const tabs = useTabs();
  return (
    <nav className="tab-bar">
      {tabs.map((tab) => (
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
