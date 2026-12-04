import { act, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useAuth } from './useAuth';

const VIEWER = 'grandma@gmail.com';
let authed: (u: unknown) => void = () => {};
let viewerDoc: (s: { exists(): boolean; metadata: { fromCache: boolean } }) => void = () => {};
const off = vi.fn();
vi.mock('../../lib/firebase', () => ({ auth: {}, db: {} }));
vi.mock('firebase/auth', () => ({
  GoogleAuthProvider: class {
    setCustomParameters() {}
  },
  onAuthStateChanged: (_a: unknown, cb: (u: unknown) => void) => {
    authed = cb;
    return () => {};
  },
  signInWithPopup: vi.fn(),
  signInWithRedirect: vi.fn(),
  signOut: vi.fn(),
}));
vi.mock('firebase/firestore', () => ({
  doc: (_db: unknown, ...path: string[]) => path.join('/'),
  getDoc: async () => ({ exists: () => true }),
  onSnapshot: (_ref: unknown, next: typeof viewerDoc) => {
    viewerDoc = next;
    return off;
  },
}));

const { AuthProvider } = await import('./AuthProvider');
const Status = () => <p>{useAuth().status}</p>;
const snap = (exists: boolean, fromCache = false) => ({ exists: () => exists, metadata: { fromCache } });

it('a viewer removed (or added back) while the app is open sees the right screen without a reload', async () => {
  const { unmount } = render(
    <AuthProvider>
      <Status />
    </AuthProvider>,
  );
  await act(async () => authed({ email: VIEWER, emailVerified: true }));
  expect(screen.getByText('viewer')).toBeInTheDocument();
  act(() => viewerDoc(snap(false, true))); // offline cache: not an answer
  expect(screen.getByText('viewer')).toBeInTheDocument();
  act(() => viewerDoc(snap(false)));
  expect(screen.getByText('denied')).toBeInTheDocument();
  act(() => viewerDoc(snap(true)));
  expect(screen.getByText('viewer')).toBeInTheDocument();
  unmount();
  expect(off).toHaveBeenCalled();
});
