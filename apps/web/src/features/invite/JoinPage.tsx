import type { MemberStatus } from '@family-clock/shared';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useParams } from 'react-router';
import { setLanguage } from '../../i18n';
import { BigButton } from '../../ui/BigButton';
import { Card } from '../../ui/Card';
import { ConfirmButton } from '../../ui/ConfirmButton';
import { invitesApi } from '../data/repos';
import { APP_STORE_URL, buildOwnTracksConfig, ownTracksDeepLink, PLAY_STORE_URL } from './owntracksConfig';

type View =
  | { kind: 'loading' }
  | { kind: 'invalid' }
  | { kind: 'offline' }
  | { kind: 'member'; name: string; status: MemberStatus };
type Action = 'accept' | 'decline' | 'revoke';

/** Only a rejected token means a dead link; anything else (offline, cold start) is worth a retry. */
const errorView = (e: unknown): View =>
  (e as { code?: string }).code === 'functions/permission-denied' ? { kind: 'invalid' } : { kind: 'offline' };

const platform = (): 'ios' | 'android' | 'other' => {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua)) return 'ios';
  return /Android/.test(ua) ? 'android' : 'other';
};

/** Public page behind the invite link: join, decline, connect OwnTracks, or stop sharing. */
export function JoinPage() {
  const { t, i18n } = useTranslation();
  const { memberId = '' } = useParams();
  const token = new URLSearchParams(useLocation().hash.slice(1)).get('t') ?? '';
  const [view, setView] = useState<View>({ kind: 'loading' });
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!localStorage.getItem('lang'))
      void i18n.changeLanguage(navigator.language.startsWith('ru') ? 'ru' : 'en');
  }, [i18n]);

  const tokenOk = token.length === 43;
  useEffect(() => {
    if (!tokenOk) return;
    let live = true;
    invitesApi
      .respond({ memberId, token, action: 'info' })
      .then((r) => live && setView({ kind: 'member', ...r }))
      .catch((e: unknown) => live && setView(errorView(e)));
    return () => {
      live = false;
    };
  }, [memberId, token, tokenOk, attempt]);

  const retry = () => {
    setView({ kind: 'loading' });
    setAttempt((n) => n + 1);
  };

  async function act(action: Action) {
    setBusy(true);
    try {
      setView({ kind: 'member', ...(await invitesApi.respond({ memberId, token, action })) });
    } catch (e) {
      // failed-precondition: the link changed state elsewhere (another tab); show where it stands now.
      if ((e as { code?: string }).code === 'functions/failed-precondition') retry();
      else setView(errorView(e));
    } finally {
      setBusy(false);
    }
  }

  const langToggle = (
    <div className="button-row lang-toggle">
      {(['ru', 'en'] as const).map((l) => (
        <BigButton
          key={l}
          variant={i18n.language === l ? 'primary' : 'secondary'}
          onClick={() => setLanguage(l)}
        >
          {l === 'ru' ? 'Русский' : 'English'}
        </BigButton>
      ))}
    </div>
  );

  let body;
  if (!tokenOk || view.kind === 'invalid')
    body = (
      <Card>
        <h2>{t('join.invalidTitle')}</h2>
        <p className="lead">{t('join.invalidText')}</p>
      </Card>
    );
  else if (view.kind === 'offline')
    body = (
      <Card>
        <h2>{t('join.offlineTitle')}</h2>
        <p className="lead">{t('join.offlineText')}</p>
        <BigButton icon="🔄" onClick={retry}>
          {t('join.retry')}
        </BigButton>
      </Card>
    );
  else if (view.kind === 'loading') body = <p role="status">{t('common.loading')}</p>;
  else if (view.status === 'active')
    body = <ActiveSteps memberId={memberId} token={token} name={view.name} onStop={() => act('revoke')} />;
  else {
    const [title, text, joinLabel] =
      view.status === 'declined'
        ? [t('join.declinedTitle'), t('join.declinedText'), t('join.rejoin')]
        : view.status === 'revoked'
          ? [t('join.stoppedTitle'), t('join.stoppedText'), t('join.rejoin')]
          : [t('join.hello', { name: view.name }), t('join.intro'), t('join.accept')];
    body = (
      <Card>
        <h2>{title}</h2>
        <p className="lead">{text}</p>
        <div className="button-row">
          <BigButton icon="✨" disabled={busy} onClick={() => void act('accept')}>
            {joinLabel}
          </BigButton>
          {view.status === 'invited' && (
            <BigButton variant="secondary" disabled={busy} onClick={() => void act('decline')}>
              {t('join.decline')}
            </BigButton>
          )}
        </div>
      </Card>
    );
  }

  return (
    <main className="join-page">
      <div className="hero-clock" aria-hidden="true">
        🕰️
      </div>
      <h1 className="display">{t('join.title')}</h1>
      {langToggle}
      {body}
    </main>
  );
}

function ActiveSteps({
  memberId,
  token,
  name,
  onStop,
}: {
  memberId: string;
  token: string;
  name: string;
  onStop(): Promise<void>;
}) {
  const { t } = useTranslation();
  const os = platform();
  const connect = ownTracksDeepLink(
    buildOwnTracksConfig({ ingestUrl: `${location.origin}/api/owntracks`, memberId, token, name }),
  );
  return (
    <>
      <Card>
        <h2>{t('join.activeTitle')}</h2>
        <p className="lead">{t('join.activeText')}</p>
        <ol className="join-steps">
          <li>
            <strong>{t('join.step1')}</strong>
            <div className="button-row">
              {os !== 'android' && (
                <a className={`big-button ${os === 'ios' ? 'primary' : 'secondary'}`} href={APP_STORE_URL}>
                  <span aria-hidden="true">🍎</span> {t('join.step1AppStore')}
                </a>
              )}
              {os !== 'ios' && (
                <a
                  className={`big-button ${os === 'android' ? 'primary' : 'secondary'}`}
                  href={PLAY_STORE_URL}
                >
                  <span aria-hidden="true">🤖</span> {t('join.step1Play')}
                </a>
              )}
            </div>
          </li>
          {os !== 'ios' && (
            // OwnTracks for Android (2.6+) refuses owntracks:// configuration links until this is on.
            <li>
              <strong>{t('join.stepAndroidSetup')}</strong>
            </li>
          )}
          <li>
            <strong>{t('join.step2')}</strong>
            <div className="button-row">
              <a className="big-button primary" href={connect}>
                <span aria-hidden="true">🔗</span> {t('join.step2Button')}
              </a>
            </div>
            <p className="hint">{t('join.step2Hint')}</p>
          </li>
          <li>
            <strong>{t('join.step3')}</strong>
            {os !== 'ios' && <p className="hint">{t('join.step3Hint')}</p>}
          </li>
        </ol>
      </Card>
      <Card>
        <ConfirmButton icon="🛑" label={t('join.stop')} question={t('join.stopConfirm')} onConfirm={onStop} />
      </Card>
    </>
  );
}
