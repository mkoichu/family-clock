import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderWithFamily } from '../../test/renderWithFamily';

const setPlaceRadius = vi.fn(async () => {});
vi.mock('../data/repos', () => ({ settingsRepo: { setPlaceRadius } }));
vi.mock('../auth/useAuth', () => ({
  useAuth: () => ({ user: { email: 'lkoichu@gmail.com' }, isAdmin: false, signOut: vi.fn() }),
}));

const { SettingsPage } = await import('./SettingsPage');

describe('SettingsPage: family place radius', () => {
  it('shows the current radius and saves a new one for the whole family', () => {
    renderWithFamily(<SettingsPage />, { placeRadiusM: 200 });
    const slider = screen.getByRole('slider', { name: /Радиус мест: 200 м/ });
    expect(slider).toHaveValue('200');
    expect(screen.getByText(/дом, работа и все места/i)).toBeInTheDocument();
    fireEvent.change(slider, { target: { value: '500' } });
    expect(setPlaceRadius).toHaveBeenCalledWith(500);
  });

  it('defaults to 150 m before anyone changed it', () => {
    renderWithFamily(<SettingsPage />);
    expect(screen.getByRole('slider', { name: /Радиус мест: 150 м/ })).toHaveValue('150');
  });
});
