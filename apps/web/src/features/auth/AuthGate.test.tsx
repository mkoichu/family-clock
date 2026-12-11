import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import '../../i18n';
import { AuthGate } from './AuthGate';
import { AuthContext, type AuthState } from './useAuth';

const base: AuthState = {
  status: 'loading',
  user: null,
  isAdmin: false,
  seesLocations: false,
  signIn: vi.fn(async () => {}),
  signOut: vi.fn(async () => {}),
};

const renderWith = (state: Partial<AuthState>) =>
  render(
    <AuthContext.Provider value={{ ...base, ...state }}>
      <AuthGate>
        <p>secret family content</p>
      </AuthGate>
    </AuthContext.Provider>,
  );

describe('AuthGate', () => {
  it('shows a loading indicator while loading', () => {
    renderWith({ status: 'loading' });
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.queryByText('secret family content')).not.toBeInTheDocument();
  });

  it('shows the login screen when signed out, and the button signs in', async () => {
    const signIn = vi.fn(async () => {});
    renderWith({ status: 'signedOut', signIn });
    expect(screen.queryByText('secret family content')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /google/i }));
    expect(signIn).toHaveBeenCalledOnce();
  });

  it('shows "no access" with a logout button when denied', async () => {
    const signOut = vi.fn(async () => {});
    renderWith({ status: 'denied', signOut });
    expect(screen.getByText(/нет доступа/i)).toBeInTheDocument();
    expect(screen.queryByText('secret family content')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /выйти/i }));
    expect(signOut).toHaveBeenCalledOnce();
  });

  it('shows children for a viewer', () => {
    renderWith({ status: 'viewer' });
    expect(screen.getByText('secret family content')).toBeInTheDocument();
  });
});
