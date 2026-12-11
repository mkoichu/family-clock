import type { User } from 'firebase/auth';
import { createContext, useContext } from 'react';

export interface AuthState {
  status: 'loading' | 'signedOut' | 'denied' | 'viewer';
  user: User | null;
  isAdmin: boolean;
  /** On the viewers list, so allowed to see where people are. Only the admin can be signed in without it. */
  seesLocations: boolean;
  signIn(): Promise<void>;
  signOut(): Promise<void>;
}

export const AuthContext = createContext<AuthState | null>(null);

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
