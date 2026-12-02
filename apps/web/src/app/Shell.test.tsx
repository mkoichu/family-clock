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
  it('the title is a home link back to the list', () => {
    renderAt('/clock');
    expect(screen.getByRole('link', { name: /Семейные часы/ })).toHaveAttribute('href', '/list');
  });

  it('main tabs have no back button', () => {
    renderAt('/map');
    expect(screen.queryByRole('link', { name: /Назад/ })).toBeNull();
  });

  it('settings has a back button to the list', () => {
    renderAt('/settings');
    expect(screen.getByRole('link', { name: /Назад/ })).toHaveAttribute('href', '/list');
  });

  it('"who can view" has a back button to settings', () => {
    renderAt('/admin');
    expect(screen.getByRole('link', { name: /Назад/ })).toHaveAttribute('href', '/settings');
  });
});
