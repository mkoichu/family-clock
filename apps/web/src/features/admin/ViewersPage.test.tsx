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

const auth = (isAdmin: boolean, seesLocations = true): AuthState => ({
  status: 'viewer',
  user: null,
  isAdmin,
  seesLocations,
  signIn: async () => {},
  signOut: async () => {},
});

const renderAs = (isAdmin: boolean, seesLocations = true) =>
  render(
    <AuthContext.Provider value={auth(isAdmin, seesLocations)}>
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

  it('the admin on the list can remove themselves, after confirmation', async () => {
    renderAs(true);
    const adminRow = screen.getByText(/michaelkoichu@gmail.com/).closest('li')!;
    expect(within(adminRow).getByText('Администратор')).toBeInTheDocument();
    expect(within(adminRow).getByText(/вы видите, где все/)).toBeInTheDocument();
    await userEvent.click(within(adminRow).getByRole('button', { name: /Убрать меня/ }));
    await userEvent.click(within(adminRow).getByRole('button', { name: 'Да' }));
    expect(remove).toHaveBeenCalledWith('michaelkoichu@gmail.com');
  });

  it('the admin off the list can add themselves back', async () => {
    renderAs(true, false);
    const adminRow = screen.getByText(/michaelkoichu@gmail.com/).closest('li')!;
    expect(within(adminRow).getByText(/Не в списке/)).toBeInTheDocument();
    await userEvent.click(within(adminRow).getByRole('button', { name: /Добавить меня/ }));
    expect(add).toHaveBeenCalledWith('michaelkoichu@gmail.com');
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
