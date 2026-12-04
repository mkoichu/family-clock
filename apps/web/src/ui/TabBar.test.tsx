import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, it } from 'vitest';
import '../i18n';
import { AuthContext } from '../features/auth/useAuth';
import { TabBar } from './TabBar';

it('has the 3 views, clock first, with visible text and an icon, and marks the active tab', () => {
  render(
    <AuthContext.Provider
      value={{
        status: 'viewer',
        user: null,
        isAdmin: false,
        signIn: async () => {},
        signOut: async () => {},
      }}
    >
      <MemoryRouter initialEntries={['/map']}>
        <TabBar />
      </MemoryRouter>
    </AuthContext.Provider>,
  );
  const links = within(screen.getByRole('navigation')).getAllByRole('link');
  expect(links.map((l) => l.textContent?.trim())).toEqual([
    expect.stringContaining('Часы'),
    expect.stringContaining('Список'),
    expect.stringContaining('Карта'),
  ]);
  for (const l of links) expect(l.querySelector('[aria-hidden="true"]')).not.toBeNull();
  expect(screen.getByRole('link', { name: /Карта/ })).toHaveAttribute('aria-current', 'page');
  expect(screen.getByRole('link', { name: /Список/ })).not.toHaveAttribute('aria-current');
});
