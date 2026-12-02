import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';
import { AuthContext } from '../features/auth/useAuth';

vi.mock('../features/auth/AuthProvider', () => ({
  AuthProvider: ({ children }: { children: ReactNode }) => (
    <AuthContext.Provider
      value={{
        status: 'signedOut',
        user: null,
        isAdmin: false,
        signIn: async () => {},
        signOut: async () => {},
      }}
    >
      {children}
    </AuthContext.Provider>
  ),
}));
vi.mock('../lib/firebase', () => ({ auth: {}, db: {}, rtdb: {}, functions: {} }));
vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({ needRefresh: [false, () => {}], updateServiceWorker: async () => {} }),
}));

it('renders the app title on the login screen', async () => {
  const { App } = await import('./App');
  render(<App />);
  expect(screen.getByText(/Family Clock|Семейные часы/)).toBeInTheDocument();
});
