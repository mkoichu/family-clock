import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';
import '../i18n';
import { Shell } from './Shell';

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<Shell />}>
          <Route path="*" element={<p>page</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );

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
});
