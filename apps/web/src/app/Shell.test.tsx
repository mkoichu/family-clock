import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import '../i18n';
import { AuthContext } from '../features/auth/useAuth';
import { Shell } from './Shell';

const Where = () => <p data-testid="where">{useLocation().pathname}</p>;
const as = (isAdmin: boolean, ui: ReactNode) => (
  <AuthContext.Provider
    value={{ status: 'viewer', user: null, isAdmin, signIn: async () => {}, signOut: async () => {} }}
  >
    {ui}
  </AuthContext.Provider>
);

const renderAt = (path: string, isAdmin = false) =>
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

  it('the view tabs sit above the page, as one horizontal strip', () => {
    const { container } = renderAt('/list');
    const nav = container.querySelector('.tab-bar')!;
    const main = container.querySelector('.shell-main')!;
    expect(nav.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect([...nav.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual([
      '/clock',
      '/list',
      '/map',
    ]);
  });

  it('Expenses is a fourth tab for the admin only', () => {
    renderAt('/list', true);
    expect(screen.getByRole('link', { name: /Расходы/ })).toHaveAttribute('href', '/costs');
  });

  describe('swiping sideways moves to the next tab', () => {
    const swipe = (container: HTMLElement, from: number, to: number, dy = 5, target?: Element) => {
      const main = target ?? container.querySelector('.shell-main')!;
      fireEvent.touchStart(main, { touches: [{ clientX: from, clientY: 100 }] });
      fireEvent.touchEnd(main, { changedTouches: [{ clientX: to, clientY: 100 + dy }] });
    };

    it('left goes forward, right goes back, and the ends stay put', () => {
      const { container } = renderAt('/list');
      swipe(container, 300, 100);
      expect(screen.getByTestId('where')).toHaveTextContent('/map');
      swipe(container, 300, 100);
      expect(screen.getByTestId('where')).toHaveTextContent('/map'); // last tab
      swipe(container, 100, 300);
      swipe(container, 100, 300);
      expect(screen.getByTestId('where')).toHaveTextContent('/clock');
      swipe(container, 100, 300);
      expect(screen.getByTestId('where')).toHaveTextContent('/clock'); // first tab
    });

    it('a small move, a mostly vertical scroll, or a touch on a map or a slider does nothing', () => {
      const { container } = renderAt('/list');
      swipe(container, 200, 170);
      swipe(container, 300, 100, 150);
      const map = document.createElement('div');
      map.className = 'map';
      container.querySelector('.shell-main')!.append(map);
      swipe(container, 300, 100, 5, map);
      expect(screen.getByTestId('where')).toHaveTextContent('/list');
    });

    it('the Expenses tab joins the swipe order for the admin', () => {
      const { container } = renderAt('/map', true);
      swipe(container, 300, 100);
      expect(screen.getByTestId('where')).toHaveTextContent('/costs');
    });
  });
});
