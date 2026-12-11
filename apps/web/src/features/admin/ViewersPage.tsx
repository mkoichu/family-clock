import { ADMIN_EMAIL, emailSchema, type Viewer } from '@family-clock/shared';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate } from 'react-router';
import { BigButton } from '../../ui/BigButton';
import { Card } from '../../ui/Card';
import { ConfirmButton } from '../../ui/ConfirmButton';
import { useAuth } from '../auth/useAuth';
import { viewersRepo } from '../data/repos';
import { useCollection } from '../data/useCollection';

const parseViewer = (id: string): Viewer => ({ email: id, role: 'viewer' });

export function ViewersPage() {
  const { isAdmin } = useAuth();
  if (!isAdmin) return <Navigate to="/clock" replace />;
  return <ViewersAdmin />;
}

function ViewersAdmin() {
  const { t } = useTranslation();
  const { data: viewers } = useCollection('viewers', parseViewer);
  const { seesLocations } = useAuth();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!emailSchema.safeParse(email).success) return setError('admin.invalidEmail');
    try {
      await viewersRepo.add(email);
      setEmail('');
      setError(null);
    } catch {
      setError('common.error');
    }
  }

  return (
    <div className="settings-list">
      <h2>{t('admin.title')}</h2>
      <ul className="viewer-list">
        <li className="card viewer-row">
          <span>
            {ADMIN_EMAIL} · <strong>{t('admin.adminLabel')}</strong>
            <br />
            <span className="muted">{t(seesLocations ? 'admin.adminSees' : 'admin.adminBlind')}</span>
          </span>
          {seesLocations ? (
            <ConfirmButton
              icon="✖️"
              label={t('admin.removeSelf')}
              question={t('admin.removeConfirm', { email: ADMIN_EMAIL })}
              onConfirm={() => viewersRepo.remove(ADMIN_EMAIL)}
            />
          ) : (
            <BigButton icon="➕" variant="secondary" onClick={() => void viewersRepo.add(ADMIN_EMAIL)}>
              {t('admin.addSelf')}
            </BigButton>
          )}
        </li>
        {viewers
          .filter((v) => v.email !== ADMIN_EMAIL)
          .map((v) => (
            <li key={v.email} className="card viewer-row">
              <span>{v.email}</span>
              <ConfirmButton
                icon="✖️"
                label={t('admin.remove')}
                question={t('admin.removeConfirm', { email: v.email })}
                onConfirm={() => viewersRepo.remove(v.email)}
              />
            </li>
          ))}
      </ul>
      <Card>
        <form onSubmit={(e) => void add(e)} noValidate>
          <div className="field">
            <label htmlFor="viewer-email">{t('admin.emailLabel')}</label>
            <input
              id="viewer-email"
              type="email"
              placeholder={t('admin.emailPlaceholder')}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            {error && <span className="field-error">{t(error)}</span>}
          </div>
          <BigButton type="submit" icon="➕">
            {t('admin.add')}
          </BigButton>
        </form>
      </Card>
    </div>
  );
}
