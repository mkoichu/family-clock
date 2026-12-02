import { ADMIN_EMAIL } from '@family-clock/shared';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut as fbSignOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { auth, db } from '../../lib/firebase';
import { AuthContext, type AuthState } from './useAuth';

const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: 'select_account' });

async function hasAccess(user: User): Promise<boolean> {
  const email = user.email?.toLowerCase();
  if (!email || !user.emailVerified) return false;
  if (email === ADMIN_EMAIL) return true;
  try {
    return (await getDoc(doc(db, 'viewers', email))).exists();
  } catch {
    return false;
  }
}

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
      const ok = await hasAccess(user);
      if (call === latest) setState({ status: ok ? 'viewer' : 'denied', user });
    });
  }, []);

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
