import { TOKEN_LENGTH, type MemberStatus } from '@family-clock/shared';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useParams } from 'react-router';
import { relativeTime, setLanguage } from '../../i18n';
import { useNow } from '../../lib/useNow';
import { BigButton } from '../../ui/BigButton';
import { Card } from '../../ui/Card';
import { ConfirmButton } from '../../ui/ConfirmButton';
import { invitesApi } from '../data/repos';
import { APP_STORE_URL, buildOwnTracksConfig, ownTracksDeepLink, PLAY_STORE_URL } from './owntracksConfig';

type View =
  | { kind: 'loading' }
  | { kind: 'invalid' }
  | { kind: 'offline' }
  | { kind: 'member'; name: string; status: MemberStatus; lastSeen?: number };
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

  const tokenOk = token.length === TOKEN_LENGTH;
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

  // Until the phone's first location arrives, keep checking: every 15 s and when they return from OwnTracks.
  const waiting = view.kind === 'member' && view.status === 'active' && !view.lastSeen;
  useEffect(() => {
    if (!waiting) return;
    const check = () => {
      if (document.visibilityState !== 'visible') return;
      invitesApi
        .respond({ memberId, token, action: 'info' })
        .then((r) => setView({ kind: 'member', ...r }))
        .catch(() => {}); // the next check retries
    };
    const id = setInterval(check, 15_000);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', check);
    };
  }, [waiting, memberId, token]);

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
    body = (
      <ActiveSteps
        memberId={memberId}
        token={token}
        name={view.name}
        {...(view.lastSeen && { lastSeen: view.lastSeen })}
        onStop={() => act('revoke')}
      />
    );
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
  lastSeen,
  onStop,
}: {
  memberId: string;
  token: string;
  name: string;
  lastSeen?: number;
  onStop(): Promise<void>;
}) {
  const { t } = useTranslation();
  const os = platform();
  const now = useNow(60_000);
  const ingestUrl = `${location.origin}/api/owntracks`;
  const connect = ownTracksDeepLink(buildOwnTracksConfig({ ingestUrl, memberId, token, name }));
  return (
    <>
      <Card>
        <h2>{t('join.activeTitle')}</h2>
        {lastSeen ? (
          <p className="lead join-status ok" role="status">
            ✅ <strong>{t('join.workingTitle')}</strong>{' '}
            {t('join.workingText', { time: relativeTime(lastSeen, now) })}
          </p>
        ) : (
          <p className="lead join-status" role="status">
            ⏳ <strong>{t('join.waitingTitle')}</strong> {t('join.waitingText')}
          </p>
        )}
        <details className="join-help" open={!lastSeen}>
          <summary>{t('join.showSteps')}</summary>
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
            {/* OwnTracks (Android 2.6+, iOS 26.2.3+) refuses owntracks:// configuration links until this is on. */}
            <li>
              {os !== 'android' && <strong>{t('join.stepIosSetup')}</strong>}
              {os === 'other' && <br />}
              {os !== 'ios' && <strong>{t('join.stepAndroidSetup')}</strong>}
            </li>
            <li>
              <strong>{t('join.step2')}</strong>
              <div className="button-row">
                <a className="big-button primary" href={connect}>
                  <span aria-hidden="true">🔗</span> {t('join.step2Button')}
                </a>
              </div>
              <p className="hint">{t(os === 'ios' ? 'join.step2HintIos' : 'join.step2Hint')}</p>
            </li>
            <li>
              <strong>{t('join.step3')}</strong>
              <p className="hint">{t(os === 'ios' ? 'join.step3HintIos' : 'join.step3Hint')}</p>
            </li>
          </ol>
          <details className="hint">
            <summary>{t('join.manualTitle')}</summary>
            <p>{t('join.manualText')}</p>
            <dl className="manual-settings">
              <dt>URL</dt>
              <dd>
                <code>{ingestUrl}</code>
              </dd>
              <dt>Username / UserID</dt>
              <dd>
                <code>{memberId}</code>
              </dd>
              <dt>Password</dt>
              <dd>
                <code>{token}</code>
              </dd>
            </dl>
          </details>
        </details>
      </Card>
      <Card>
        <ConfirmButton icon="🛑" label={t('join.stop')} question={t('join.stopConfirm')} onConfirm={onStop} />
      </Card>
    </>
  );
}
