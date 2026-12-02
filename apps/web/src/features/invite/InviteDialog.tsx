import type { Member } from '@family-clock/shared';
import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { BigButton } from '../../ui/BigButton';
import { Dialog } from '../../ui/Dialog';
import { invitesApi } from '../data/repos';
import { buildInviteLink, gmailComposeUrl, whatsappUrl } from './shareLinks';

type Target = Pick<Member, 'id' | 'name' | 'email' | 'phone'>;

/** New invite (asks for a name) or a fresh link for an existing member; then share it three ways. */
export function InviteDialog({ member, onClose }: { member?: Target; onClose(): void }) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  // An existing member gets a fresh link straight away, so start busy.
  const [busy, setBusy] = useState(!!member);

  const create = (req: { name: string }) =>
    invitesApi
      .create(req)
      .then(({ memberId, token }) => setLink(buildInviteLink(location.origin, memberId, token)))
      .catch((e: { code?: string }) =>
        setError(e.code === 'functions/resource-exhausted' ? 'invite.full' : 'common.error'),
      )
      .finally(() => setBusy(false));

  const memberId = member?.id;
  useEffect(() => {
    if (!memberId) return;
    let live = true;
    invitesApi
      .create({ memberId })
      .then(({ token }) => live && setLink(buildInviteLink(location.origin, memberId, token)))
      .catch(() => live && setError('common.error'))
      .finally(() => live && setBusy(false));
    return () => {
      live = false;
    };
  }, [memberId]);

  const who = member?.name ?? name.trim();
  const message = link ? t('invite.message', { name: who, link }) : '';

  return (
    <Dialog title={t('invite.title')} onClose={onClose}>
      {!link && !member && (
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            if (!name.trim()) return;
            setBusy(true);
            setError(null);
            void create({ name: name.trim() });
          }}
        >
          <div className="field">
            <label htmlFor="invite-name">{t('invite.nameLabel')}</label>
            <input id="invite-name" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          </div>
          <BigButton type="submit" icon="✉️" disabled={busy || !name.trim()}>
            {t('invite.create')}
          </BigButton>
        </form>
      )}
      {busy && <p role="status">{t('common.loading')}</p>}
      {error && (
        <p className="field-error" role="alert">
          {t(error)}
        </p>
      )}
      {link && (
        <div className="share">
          <h3>{t('invite.shareTitle')}</h3>
          <input
            className="share-link"
            readOnly
            value={link}
            aria-label={t('invite.copy')}
            onFocus={(e) => e.target.select()}
          />
          <div className="share-buttons">
            <a
              className="big-button primary"
              href={gmailComposeUrl(member?.email ?? '', t('invite.subject'), message)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <span aria-hidden="true">📧</span> {t('invite.gmail')}
            </a>
            <a
              className="big-button primary whatsapp"
              href={whatsappUrl(message, member?.phone)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <span aria-hidden="true">💬</span> {t('invite.whatsapp')}
            </a>
            <BigButton
              variant="secondary"
              icon="📋"
              onClick={() =>
                void navigator.clipboard
                  .writeText(link)
                  .then(() => setCopied(true))
                  .catch(() => setError('common.error'))
              }
            >
              {t('invite.copy')}
            </BigButton>
          </div>
          {copied && <p role="status">✅ {t('invite.copied')}</p>}
        </div>
      )}
    </Dialog>
  );
}
