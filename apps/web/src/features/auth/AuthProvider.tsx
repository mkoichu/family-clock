import { ADMIN_EMAIL } from '@family-clock/shared';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut as fbSignOut,
} from 'firebase/auth';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { auth, db } from '../../lib/firebase';
import { checkAccess } from './access';
import { AuthContext, type AuthState } from './useAuth';

const isViewer = async (email: string) => (await getDoc(doc(db, 'viewers', email))).exists();

const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: 'select_account' });

async function signIn() {
  try {
    await signInWithPopup(auth, provider);
  } catch (e) {
    // Installed PWAs and some phones block popups: fall back to a full-page redirect.
    const code = (e as { code?: string }).code;
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
      await signInWithRedirect(auth, provider);
    } else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
      throw e;
    }
  }
}

const signOut = () => fbSignOut(auth);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Pick<AuthState, 'status' | 'user'>>({ status: 'loading', user: null });

  useEffect(() => {
    let latest = 0;
    return onAuthStateChanged(auth, async (user) => {
      const call = ++latest;
      if (!user) return setState({ status: 'signedOut', user: null });
      setState({ status: 'loading', user });
      const ok = await checkAccess(user, isViewer, undefined, () => call === latest);
      if (ok !== null && call === latest) setState({ status: ok ? 'viewer' : 'denied', user });
    });
  }, []);

  // Live after the first answer: a viewer removed (or added back) while the app is open gets the right
  // screen without a reload. Offline cache snapshots are not an answer; errors keep the current screen.
  const { user, status } = state;
  const checked = status === 'viewer' || status === 'denied';
  useEffect(() => {
    const email = user?.email?.toLowerCase();
    if (!checked || !email || email === ADMIN_EMAIL) return;
    return onSnapshot(
      doc(db, 'viewers', email),
      (snap) => {
        if (snap.metadata.fromCache) return;
        setState((s) => (s.user === user ? { user, status: snap.exists() ? 'viewer' : 'denied' } : s));
      },
      () => {},
    );
  }, [user, checked]);

  const value = useMemo<AuthState>(
    () => ({
      ...state,
      isAdmin: state.status === 'viewer' && state.user?.email?.toLowerCase() === ADMIN_EMAIL,
      signIn,
      signOut,
    }),
    [state],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
