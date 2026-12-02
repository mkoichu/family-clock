import type { Member, Place } from '@family-clock/shared';
import { screen } from '@testing-library/react';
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

  it('a member inside a deleted place points at "on the way"', () => {
    // Dial without the beach: home, work, travel, lost → travel at 180°.
    renderWithFamily(<ClockPage />, { members: [anya], places: [], locations: { a: fresh(32.05, 34.75) } });
    expect(angleOf('Аня')).toBe(180);
  });

  it('a member without a location points at "Lost?"', () => {
    renderWithFamily(<ClockPage />, { members: [anya], places: [beach] });
    // Dial: home, work, beach, travel, lost → lost at 288°.
    expect(angleOf('Аня')).toBe(288);
  });

  it('has a text summary for screen readers', () => {
    renderWithFamily(<ClockPage />, { members: [anya], locations: { a: fresh(31, 34) } });
    expect(screen.getByText('Аня — Дома')).toBeInTheDocument();
  });

  it('leaves no timers behind after unmount', () => {
    vi.useFakeTimers();
    const { unmount } = renderWithFamily(<ClockPage />, { members: [anya] });
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
