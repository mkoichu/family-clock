import type { Member, Place } from '@family-clock/shared';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fresh, renderWithFamily } from '../../test/renderWithFamily';

vi.mock('../members/MemberEditor', () => ({ MemberEditor: () => <div role="dialog" /> }));
const { ClockPage } = await import('./ClockPage');

const beach: Place = { id: 'b', name: 'Пляж', icon: '🏖️', lat: 32.05, lng: 34.75, radiusM: 500 };
const home = { address: 'Дом', lat: 31, lng: 34 };
const anya: Member = { id: 'a', name: 'Аня', status: 'active', home };

afterEach(() => vi.useRealTimers());

const angleOf = (name: string) =>
  Number(
    /rotate\((-?[\d.]+)deg\)/.exec(
      screen.getByRole('button', { name: new RegExp(name) }).getAttribute('style')!,
    )![1],
  );

describe('ClockPage', () => {
  it('points a member at home to the Home slot (0°)', () => {
    renderWithFamily(<ClockPage />, { members: [anya], places: [beach], locations: { a: fresh(31, 34) } });
    expect(angleOf('Аня')).toBe(0);
  });

  it('has no "Lost" or "On the way" on the dial', () => {
    renderWithFamily(<ClockPage />, { members: [anya], places: [beach], locations: { a: fresh(31, 34) } });
    expect(screen.queryByText('Потерялся?')).toBeNull();
    expect(screen.queryByText('В пути')).toBeNull();
  });

  it('a member somewhere unknown gets a "Somewhere" slot, not "Lost"', () => {
    renderWithFamily(<ClockPage />, { members: [anya], places: [], locations: { a: fresh(32.5, 35) } });
    expect(screen.getAllByText('Где-то').length).toBeGreaterThan(0);
  });

  it('a toggle switches between the family places and cities, and remembers it', async () => {
    localStorage.clear();
    const { unmount } = renderWithFamily(<ClockPage />, {
      members: [anya],
      places: [beach],
      locations: { a: fresh(31, 34) },
    });
    expect(screen.getByRole('button', { name: /Места/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Дома', { selector: 'text' })).toBeInTheDocument();
    expect(screen.queryByText('Пляж', { selector: 'text' })).toBeNull(); // nobody there: not on the dial
    await userEvent.click(screen.getByRole('button', { name: /Города/ }));
    expect(screen.getByRole('button', { name: /Города/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText('Пляж', { selector: 'text' })).toBeNull();
    expect(screen.queryByText('Дома', { selector: 'text' })).toBeNull();
    expect(screen.getByText('Где-то', { selector: 'text' })).toBeInTheDocument(); // no city looked up yet
    unmount();
    renderWithFamily(<ClockPage />, { members: [anya], places: [beach], locations: { a: fresh(31, 34) } });
    expect(screen.getByRole('button', { name: /Города/ })).toHaveAttribute('aria-pressed', 'true');
    localStorage.clear();
  });

  it('a member without location points at "Unavailable"', () => {
    renderWithFamily(<ClockPage />, { members: [anya] });
    expect(screen.getByRole('button', { name: 'Аня — Недоступно' })).toBeInTheDocument();
  });

  it('has a text summary for screen readers', () => {
    renderWithFamily(<ClockPage />, { members: [anya], locations: { a: fresh(31, 34) } });
    expect(screen.getByText('Аня — Дома', { selector: 'li' })).toBeInTheDocument();
  });

  it('leaves no timers behind after unmount', () => {
    vi.useFakeTimers();
    const { unmount } = renderWithFamily(<ClockPage />, { members: [anya] });
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
