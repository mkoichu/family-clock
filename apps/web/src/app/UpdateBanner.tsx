import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { startIdleUpdater } from '../lib/idleUpdater';

const CHECK_EVERY_MS = 60 * 60_000;

/** Offers new versions, and applies them automatically after 5 idle minutes. */
export function UpdateBanner() {
  const { t } = useTranslation();
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (registration) setInterval(() => void registration.update(), CHECK_EVERY_MS);
    },
  });

  useEffect(
    () => (needRefresh ? startIdleUpdater(() => void updateServiceWorker(true)) : undefined),
    [needRefresh, updateServiceWorker],
  );

  if (!needRefresh) return null;
  return (
    <div className="banner" role="status">
      <span>{t('settings.update')}</span>
      <button type="button" className="big-button secondary" onClick={() => void updateServiceWorker(true)}>
        {t('settings.updateNow')}
      </button>
    </div>
  );
}
