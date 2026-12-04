import { Component, useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { BigButton } from './BigButton';

/** An always-on screen nobody touches still recovers: reload once this long after a crash. */
export const RELOAD_AFTER_MS = 60_000;
// Stable, so re-renders above a crashed screen (live data keeps arriving) do not restart the timer.
const reloadPage = () => location.reload();

function Crashed({ reload }: { reload(): void }) {
  const { t } = useTranslation();
  useEffect(() => {
    const id = setTimeout(reload, RELOAD_AFTER_MS);
    return () => clearTimeout(id);
  }, [reload]);
  return (
    <div className="card" role="alert">
      <p className="lead">{t('common.crashed')}</p>
      <BigButton icon="🔄" onClick={reload}>
        {t('common.reload')}
      </BigButton>
    </div>
  );
}

/** Keeps one bad render (e.g. bad data) from blanking the whole app. */
export class ErrorBoundary extends Component<
  { children: ReactNode; reload?: () => void },
  { failed: boolean }
> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    if (!this.state.failed) return this.props.children;
    return <Crashed reload={this.props.reload ?? reloadPage} />;
  }
}
