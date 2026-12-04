import type { Member } from '@family-clock/shared';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fresh, renderWithFamily } from '../../test/renderWithFamily';
import type { MapViewProps } from './MapView';

let lastProps: MapViewProps | null = null;
vi.mock('./MapView', () => ({
  MapView: (p: MapViewProps) => {
    lastProps = p;
    return <div data-testid="map" />;
  },
}));
vi.mock('../members/MemberEditor', () => ({ MemberEditor: () => <div role="dialog" /> }));
const { MapPage } = await import('./MapPage');

const anya: Member = { id: 'a', name: 'Аня Койху', status: 'active' };
const boris: Member = { id: 'b', name: 'Борис', status: 'active' };

beforeEach(() => {
  lastProps = null;
});

describe('MapPage', () => {
  it('search "аня" finds "Аня Койху" (Cyrillic, case-insensitive)', async () => {
    renderWithFamily(<MapPage />, {
      members: [anya, boris],
      locations: { a: fresh(32, 34.8), b: fresh(31, 35) },
    });
    await userEvent.type(screen.getByRole('searchbox'), 'аня');
    expect(screen.getByRole('button', { name: /Аня Койху/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Борис/ })).toBeNull();
  });

  it('selecting a result focuses that member', async () => {
    renderWithFamily(<MapPage />, {
      members: [anya, boris],
      locations: { a: fresh(32, 34.8), b: fresh(31, 35) },
    });
    await userEvent.type(screen.getByRole('searchbox'), 'бор');
    await userEvent.click(screen.getByRole('button', { name: /Борис/ }));
    expect(lastProps!.focus).toEqual({ lat: 31, lng: 35 });
  });

  it('search with no match says nobody was found', async () => {
    renderWithFamily(<MapPage />, { members: [anya], locations: { a: fresh(32, 34.8) } });
    await userEvent.type(screen.getByRole('searchbox'), 'zzz');
    expect(screen.getByText('Никого не найдено')).toBeInTheDocument();
  });

  it('"Show everyone" is a compact round icon button, so the search box gets the room', () => {
    renderWithFamily(<MapPage />, { members: [anya], locations: { a: fresh(32, 34.8) } });
    const button = screen.getByRole('button', { name: /Показать всех/ });
    expect(button).toHaveClass('icon-circle');
    expect(button).toHaveTextContent(/^⭕$/); // the label lives in aria-label / title only
    expect(button).toHaveAttribute('title', 'Показать всех');
  });

  it('"Show everyone" with nobody on the map shows a message and no circle', async () => {
    renderWithFamily(<MapPage />, { members: [anya], locations: {} });
    await userEvent.click(screen.getByRole('button', { name: /Показать всех/ }));
    expect(screen.getByText('Сейчас никого не видно на карте')).toBeInTheDocument();
    expect(lastProps!.circle).toBeNull();
  });

  it('the circle also holds a member whose last fix is old: their faded marker is on the map', async () => {
    renderWithFamily(<MapPage />, {
      members: [anya, boris],
      locations: { a: fresh(32, 34.8), b: fresh(32.1, 34.8, 90) },
    });
    await userEvent.click(screen.getByRole('button', { name: /Показать всех/ }));
    expect(lastProps!.circle!.radiusM).toBeGreaterThan(5000);
  });

  it('"Show everyone" with one member centers on them without a circle', async () => {
    renderWithFamily(<MapPage />, { members: [anya], locations: { a: fresh(32, 34.8) } });
    await userEvent.click(screen.getByRole('button', { name: /Показать всех/ }));
    expect(lastProps!.circle).toBeNull();
    expect(lastProps!.focus).toEqual({ lat: 32, lng: 34.8 });
  });

  it('"Show everyone" with two members draws the enclosing circle', async () => {
    renderWithFamily(<MapPage />, {
      members: [anya, boris],
      locations: { a: fresh(32, 34.8), b: fresh(32.1, 34.8) },
    });
    await userEvent.click(screen.getByRole('button', { name: /Показать всех/ }));
    expect(lastProps!.circle!.radiusM).toBeGreaterThan(5000);
    expect(lastProps!.circle!.radiusM).toBeLessThan(6000);
  });

  it('"Show everyone" fits the view once per press, not on every re-render', async () => {
    renderWithFamily(<MapPage />, {
      members: [anya, boris],
      locations: { a: fresh(32, 34.8), b: fresh(32.1, 34.8) },
    });
    await userEvent.click(screen.getByRole('button', { name: /Показать всех/ }));
    const fit = lastProps!.fitTo;
    expect(fit!.radiusM).toBeGreaterThan(5000);
    await userEvent.type(screen.getByRole('searchbox'), 'x'); // any re-render
    expect(lastProps!.fitTo).toBe(fit);
  });

  it('pressing "Show everyone" again turns the circle off', async () => {
    renderWithFamily(<MapPage />, {
      members: [anya, boris],
      locations: { a: fresh(32, 34.8), b: fresh(32.1, 34.8) },
    });
    const button = screen.getByRole('button', { name: /Показать всех/ });
    await userEvent.click(button);
    expect(button).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(button);
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(lastProps!.circle).toBeNull();
    expect(lastProps!.fitTo).toBeNull();
  });

  it('lists members without location data as unavailable', () => {
    renderWithFamily(<MapPage />, { members: [anya, boris], locations: { a: fresh(32, 34.8) } });
    expect(screen.getByRole('status', { name: /Недоступно/ })).toHaveTextContent('Борис');
  });

  it('no "unavailable" strip when everyone has a location', () => {
    renderWithFamily(<MapPage />, { members: [anya], locations: { a: fresh(32, 34.8) } });
    expect(screen.queryByRole('status', { name: /Недоступно/ })).toBeNull();
  });

  it('passes only members with a location to the map', () => {
    renderWithFamily(<MapPage />, { members: [anya, boris], locations: { a: fresh(32, 34.8) } });
    expect(lastProps!.entries.map((e) => e.member.id)).toEqual(['a']);
  });
});
