import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithFamily } from '../../test/renderWithFamily';

const setPlaceRadius = vi.fn(async () => {});
beforeEach(() => setPlaceRadius.mockClear());
vi.mock('../data/repos', () => ({ settingsRepo: { setPlaceRadius } }));
let isAdmin = false;
vi.mock('../auth/useAuth', () => ({
  useAuth: () => ({ user: { email: 'lkoichu@gmail.com' }, isAdmin, signOut: vi.fn() }),
}));

const { SettingsPage } = await import('./SettingsPage');

describe('SettingsPage: family place radius', () => {
  it('moving the slider changes nothing until Save is pressed', async () => {
    renderWithFamily(<SettingsPage />, { placeRadiusM: 200 });
    const slider = screen.getByRole('slider', { name: /Радиус мест: 200 м/ });
    expect(slider).toHaveValue('200');
    expect(screen.getByText(/дом, работа и все места/i)).toBeInTheDocument();
    const save = screen.getByRole('button', { name: /Сохранить/ });
    expect(save).toBeDisabled(); // nothing to save yet
    fireEvent.change(slider, { target: { value: '500' } });
    expect(screen.getByRole('slider', { name: /Радиус мест: 500 м/ })).toBeInTheDocument();
    expect(setPlaceRadius).not.toHaveBeenCalled();
    expect(save).toBeEnabled();
    await userEvent.click(save);
    expect(setPlaceRadius).toHaveBeenCalledWith(500);
    expect(await screen.findByText(/Сохранено/)).toBeInTheDocument();
  });

  it('a failed save says so and keeps the Save button', async () => {
    setPlaceRadius.mockRejectedValueOnce(new Error('offline'));
    renderWithFamily(<SettingsPage />);
    fireEvent.change(screen.getByRole('slider'), { target: { value: '300' } });
    await userEvent.click(screen.getByRole('button', { name: /Сохранить/ }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Сохранить/ })).toBeEnabled();
  });

  it('defaults to 150 m before anyone changed it', () => {
    renderWithFamily(<SettingsPage />);
    expect(screen.getByRole('slider', { name: /Радиус мест: 150 м/ })).toHaveValue('150');
  });
});

describe('SettingsPage: admin-only links', () => {
  it('a viewer sees neither "Who can view" nor "Architecture"', () => {
    isAdmin = false;
    renderWithFamily(<SettingsPage />);
    expect(screen.queryByRole('link', { name: /Кто может смотреть/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /Архитектура/ })).toBeNull();
  });

  it('the admin sees both', () => {
    isAdmin = true;
    renderWithFamily(<SettingsPage />);
    expect(screen.getByRole('link', { name: /Кто может смотреть/ })).toHaveAttribute('href', '/admin');
    expect(screen.getByRole('link', { name: /Архитектура/ })).toHaveAttribute('href', '/architecture');
    isAdmin = false;
  });
});
