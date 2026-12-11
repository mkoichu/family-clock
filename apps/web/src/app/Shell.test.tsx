import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import '../i18n';
import { AuthContext } from '../features/auth/useAuth';
import { Shell } from './Shell';

const Where = () => <p data-testid="where">{useLocation().pathname}</p>;
const as = (isAdmin: boolean, ui: ReactNode, seesLocations = true) => (
  <AuthContext.Provider
    value={{
      status: 'viewer',
      user: null,
      isAdmin,
      seesLocations,
      signIn: async () => {},
      signOut: async () => {},
    }}
  >
    {ui}
  </AuthContext.Provider>
);

const renderAt = (path: string, isAdmin = false, seesLocations = true) =>
  render(
    as(
      isAdmin,
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route element={<Shell />}>
            <Route path="*" element={<Where />} />
          </Route>
        </Routes>
      </MemoryRouter>,
      seesLocations,
    ),
  );

describe('Shell crash safety', () => {
  it('a page that throws shows a reload card while the header and tabs keep working', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const Boom = (): never => {
      throw new Error('bad member');
    };
    render(
      as(
        false,
        <MemoryRouter initialEntries={['/clock']}>
          <Routes>
            <Route element={<Shell />}>
              <Route path="*" element={<Boom />} />
            </Route>
          </Routes>
        </MemoryRouter>,
      ),
    );
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Семейные часы/ })).toBeInTheDocument();
  });
});

describe('Shell navigation', () => {
  it('the title is a home link back to the clock', () => {
    renderAt('/list');
    expect(screen.getByRole('link', { name: /Семейные часы/ })).toHaveAttribute('href', '/clock');
  });

  it('special places open from the header, apart from the view tabs, and lead back to the clock', () => {
    renderAt('/list');
    expect(screen.getByRole('link', { name: /Места/ })).toHaveAttribute('href', '/places');
    renderAt('/places');
    expect(screen.getAllByRole('link', { name: /Назад/ }).at(-1)).toHaveAttribute('href', '/clock');
  });

  it('main tabs have no back button', () => {
    renderAt('/map');
    expect(screen.queryByRole('link', { name: /Назад/ })).toBeNull();
  });

  it('settings has a back button to the clock', () => {
    renderAt('/settings');
    expect(screen.getByRole('link', { name: /Назад/ })).toHaveAttribute('href', '/clock');
  });

  it('"who can view" has a back button to settings', () => {
    renderAt('/admin');
    expect(screen.getByRole('link', { name: /Назад/ })).toHaveAttribute('href', '/settings');
  });

  it('the view tabs sit at the bottom, below the page', () => {
    const { container } = renderAt('/list');
    const nav = container.querySelector('.tab-bar')!;
    const main = container.querySelector('.shell-main')!;
    expect(main.compareDocumentPosition(nav) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect([...nav.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual([
      '/clock',
      '/list',
      '/map',
    ]);
  });

  it('the admin sees the same 3 tabs, with no Expenses tab', () => {
    renderAt('/list', true);
    expect(screen.queryByRole('link', { name: /Расходы/ })).toBeNull();
  });
});

describe('Shell header', () => {
  it('the Invite button sits beside Places and Settings and opens the invite dialog', async () => {
    renderAt('/clock');
    const nav = document.querySelector<HTMLElement>('.header-links')!;
    expect(within(nav).getByRole('link', { name: /Места/ })).toBeInTheDocument();
    await userEvent.click(within(nav).getByRole('button', { name: /Пригласить/ }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

describe('Shell for the admin off the viewers list', () => {
  it('clock and map show a notice instead of positions; other pages work', () => {
    for (const path of ['/clock', '/map']) {
      const { unmount } = renderAt(path, true, false);
      expect(screen.queryByTestId('where')).toBeNull();
      expect(screen.getByText(/Местоположение видят только/)).toBeInTheDocument();
      expect(screen.getAllByRole('link', { name: 'Кто может смотреть' }).length).toBeGreaterThan(0);
      unmount();
    }
    renderAt('/list', true, false);
    expect(screen.getByTestId('where')).toHaveTextContent('/list');
  });

  it('a listed viewer sees the clock', () => {
    renderAt('/clock');
    expect(screen.getByTestId('where')).toHaveTextContent('/clock');
  });
});
