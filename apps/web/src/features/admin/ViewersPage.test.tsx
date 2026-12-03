import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '../../i18n';
import { AuthContext, type AuthState } from '../auth/useAuth';

const add = vi.fn(async () => {});
const remove = vi.fn(async () => {});
vi.mock('../data/repos', () => ({ viewersRepo: { add, remove } }));
vi.mock('../data/useCollection', () => ({
  useCollection: () => ({
    data: [{ email: 'lkoichu@gmail.com', role: 'viewer' }],
    loading: false,
    error: null,
  }),
}));
const { ViewersPage } = await import('./ViewersPage');

const auth = (isAdmin: boolean): AuthState => ({
  status: 'viewer',
  user: null,
  isAdmin,
  signIn: async () => {},
  signOut: async () => {},
});

const renderAs = (isAdmin: boolean) =>
  render(
    <AuthContext.Provider value={auth(isAdmin)}>
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route path="/admin" element={<ViewersPage />} />
          <Route path="/clock" element={<p>clock page</p>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );

beforeEach(() => {
  add.mockClear();
  remove.mockClear();
});

describe('ViewersPage', () => {
  it('is hidden from non-admins, who are redirected to the clock', () => {
    renderAs(false);
    expect(screen.getByText('clock page')).toBeInTheDocument();
  });

  it('shows the admin row without a remove control', () => {
    renderAs(true);
    const adminRow = screen.getByText('michaelkoichu@gmail.com').closest('li')!;
    expect(within(adminRow).getByText('Администратор')).toBeInTheDocument();
    expect(within(adminRow).queryByRole('button')).toBeNull();
  });

  it('removes a viewer after confirmation', async () => {
    renderAs(true);
    const row = screen.getByText('lkoichu@gmail.com').closest('li')!;
    await userEvent.click(within(row).getByRole('button', { name: /Убрать/ }));
    expect(remove).not.toHaveBeenCalled();
    await userEvent.click(within(row).getByRole('button', { name: 'Да' }));
    expect(remove).toHaveBeenCalledWith('lkoichu@gmail.com');
  });

  it('adds a viewer', async () => {
    renderAs(true);
    await userEvent.type(screen.getByLabelText(/Gmail/i), 'Foo@Gmail.com');
    await userEvent.click(screen.getByRole('button', { name: /Добавить/ }));
    expect(add).toHaveBeenCalledWith('Foo@Gmail.com');
  });

  it('rejects an invalid email without calling the repo', async () => {
    renderAs(true);
    await userEvent.type(screen.getByLabelText(/Gmail/i), 'nope');
    await userEvent.click(screen.getByRole('button', { name: /Добавить/ }));
    expect(screen.getByText('Неверный адрес почты')).toBeInTheDocument();
    expect(add).not.toHaveBeenCalled();
  });
});
