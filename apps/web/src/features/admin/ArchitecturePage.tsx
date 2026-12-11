import { doc, getDoc } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate } from 'react-router';
import { db } from '../../lib/firebase';
import { useAuth } from '../auth/useAuth';

/**
 * docs/stack-and-architecture.html, published to Firestore by scripts/publish-architecture.mjs. It lives
 * there, not in Hosting or the bundle, because both are public: the rules let only the admin read it.
 */
export function ArchitecturePage() {
  const { isAdmin } = useAuth();
  if (!isAdmin) return <Navigate to="/clock" replace />;
  return <Architecture />;
}

function Architecture() {
  const { t } = useTranslation();
  const [html, setHtml] = useState<string | null | 'failed'>(null);
  useEffect(() => {
    let live = true;
    getDoc(doc(db, 'adminDocs', 'architecture'))
      .then((snap) => {
        const v: unknown = snap.get('html');
        if (live) setHtml(typeof v === 'string' ? v : 'failed');
      })
      .catch(() => live && setHtml('failed'));
    return () => {
      live = false;
    };
  }, []);

  if (html === 'failed')
    return (
      <p role="alert" className="field-error">
        {t('common.error')}
      </p>
    );
  if (html === null) return <p className="lead">…</p>;
  return (
    <div className="architecture-page">
      <iframe
        className="architecture-frame"
        title={t('settings.architecture')}
        // Links (Google consoles, pricing pages) refuse to load in a frame: open them in a new tab.
        srcDoc={html.replace('<head>', '<head><base target="_blank" />')}
      />
    </div>
  );
}
