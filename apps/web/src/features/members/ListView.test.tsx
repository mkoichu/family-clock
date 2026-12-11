import type { Member, Place } from '@family-clock/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { fresh, renderWithFamily } from '../../test/renderWithFamily';

vi.mock('./MemberEditor', () => ({
  MemberEditor: ({ member }: { member: Member }) => <div role="dialog">editing {member.name}</div>,
}));
const { ListView } = await import('./ListView');

const beach: Place = { id: 'b', name: 'Пляж', icon: '🏖️', lat: 32.05, lng: 34.75, radiusM: 500 };
const anya: Member = {
  id: 'a',
  name: 'Аня',
  status: 'active',
  home: { address: 'Дом', lat: 31, lng: 34 },
  placeInfo: {
    lat: 32.05,
    lng: 34.75,
    city: 'Тель-Авив',
    placeName: 'Cafe',
    photoUri: 'https://x/p.jpg',
    at: 1,
  },
};
const row = (name: string) => screen.getByRole('button', { name: new RegExp(name) });

describe('ListView', () => {
  it('someone driving shows 🚗 В дороге with the direction and the city passed', () => {
    renderWithFamily(<ListView />, {
      members: [anya],
      locations: { a: { ...fresh(32.06, 34.76), vel: 80, cog: 180 } },
    });
    expect(within(row('Аня')).getByText('🚗 В дороге ↓ Ю (Тель-Авив)')).toBeInTheDocument();
  });

  it("a member's own place shows by its name", () => {
    const gym = { id: 'g1', name: 'Спортзал', address: 'Herzl 1', lat: 32.1, lng: 34.9 };
    renderWithFamily(<ListView />, {
      members: [{ ...anya, places: [gym] }],
      locations: { a: fresh(32.1, 34.9) },
    });
    expect(within(row('Аня')).getByText('📍 Спортзал')).toBeInTheDocument();
  });

  it('the search box filters people by name, sharing or not', async () => {
    renderWithFamily(<ListView />, {
      members: [
        anya,
        { id: 'b', name: 'Боря', status: 'active' },
        { id: 'c', name: 'Вера', status: 'invited' },
      ],
      locations: { a: fresh(32.05, 34.75) },
    });
    await userEvent.type(screen.getByRole('searchbox'), 'бор');
    expect(row('Боря')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Аня/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Вера/ })).toBeNull();
    await userEvent.clear(screen.getByRole('searchbox'));
    await userEvent.type(screen.getByRole('searchbox'), 'zzz');
    expect(screen.getByText('Никого не найдено')).toBeInTheDocument();
  });

  it('shows the special place over the city and the Google place', () => {
    renderWithFamily(<ListView />, {
      members: [anya],
      places: [beach],
      locations: { a: fresh(32.05, 34.75) },
    });
    const r = row('Аня');
    expect(within(r).getByText(/Пляж/)).toBeInTheDocument();
    expect(within(r).queryByText(/Тель-Авив/)).not.toBeInTheDocument();
  });

  it('shows "Дома" when at home, even inside a special place', () => {
    const home = { address: 'Дом', lat: 32.05, lng: 34.75 };
    renderWithFamily(<ListView />, {
      members: [{ ...anya, home }],
      places: [beach],
      locations: { a: fresh(32.05, 34.75) },
    });
    expect(within(row('Аня')).getByText(/Дома/)).toBeInTheDocument();
  });

  it('shows the Google place name, city and photo when travelling', () => {
    renderWithFamily(<ListView />, { members: [anya], locations: { a: fresh(32.05, 34.75) } });
    const r = row('Аня');
    expect(within(r).getByText(/Cafe/)).toBeInTheDocument();
    expect(within(r).getByText(/Тель-Авив/)).toBeInTheDocument();
    expect(r.querySelector('img[src="https://x/p.jpg"]')).not.toBeNull();
  });

  it('shows "Unavailable" when there is no location data', () => {
    renderWithFamily(<ListView />, { members: [{ id: 'z', name: 'Зоя', status: 'active' }] });
    expect(within(row('Зоя')).getByText('❓ Недоступно — нет данных о местоположении')).toBeInTheDocument();
  });

  it('shows "last seen" for a stale location', () => {
    renderWithFamily(<ListView />, { members: [anya], locations: { a: fresh(33, 35, 90) } });
    expect(within(row('Аня')).getByText(/Последний раз/)).toBeInTheDocument();
  });

  it('shows "updated … ago" for a fresh location', () => {
    renderWithFamily(<ListView />, { members: [anya], locations: { a: fresh(33, 35, 5) } });
    expect(within(row('Аня')).getByText(/Обновлено 5 минут назад/)).toBeInTheDocument();
  });

  it('lists invited members separately with their status', () => {
    renderWithFamily(<ListView />, { members: [anya, { id: 'i', name: 'Ира', status: 'invited' }] });
    expect(screen.getByText('Ожидают ответа')).toBeInTheDocument();
    expect(within(row('Ира')).getByText('Приглашение отправлено')).toBeInTheDocument();
  });

  it('shows the empty state', () => {
    renderWithFamily(<ListView />);
    expect(screen.getByText(/Пока никого нет/)).toBeInTheDocument();
  });

  it('tapping a row opens the editor', async () => {
    renderWithFamily(<ListView />, { members: [anya] });
    await userEvent.click(row('Аня'));
    expect(screen.getByRole('dialog')).toHaveTextContent('editing Аня');
  });
});

describe('ListView for the admin off the viewers list', () => {
  it('shows only whether a position is shared and when, never where', () => {
    const boris: Member = { ...anya, id: 'b', name: 'Боря' };
    renderWithFamily(<ListView />, {
      members: [anya, boris],
      lastSeen: { a: fresh(0, 0, 5).tst },
    });
    expect(row('Аня')).toHaveTextContent('Местоположение передаётся');
    expect(row('Аня')).toHaveTextContent(/Обновлено/);
    expect(row('Боря')).toHaveTextContent('Недоступно');
    expect(row('Боря')).not.toHaveTextContent(/Обновлено|Последний раз/);
  });

  it('an old position reads as "last seen"', () => {
    renderWithFamily(<ListView />, { members: [anya], lastSeen: { a: fresh(0, 0, 120).tst } });
    expect(row('Аня')).toHaveTextContent(/Последний раз/);
  });
});
