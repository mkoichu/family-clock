import type { Member } from '@family-clock/shared';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';
import '../../i18n';
import { buildFamily } from '../data/family';

vi.mock('@vis.gl/react-google-maps', () => ({
  Map: ({ children }: { children: ReactNode }) => <div data-testid="gmap">{children}</div>,
  AdvancedMarker: ({ children, title }: { children: ReactNode; title?: string }) => (
    <div data-testid="marker" title={title}>
      {children}
    </div>
  ),
  useMap: () => null,
}));
const { GoogleMapView } = await import('./GoogleMapView');

const NOW = Date.now();
const members: Member[] = [
  { id: 'a', name: 'Аня', status: 'active' },
  { id: 'b', name: 'Борис', status: 'active' },
];
const at = (lat: number) => ({ lat, lng: 34.8, tst: Math.floor(NOW / 1000) });
const props = (lat: number) => ({
  entries: buildFamily(members, { a: at(lat), b: at(31) }, [], NOW),
  places: [{ id: 'p', name: 'Пляж', icon: '🏖️', lat: 32, lng: 34.7, radiusM: 200 }],
  focus: null,
  circle: null,
  onSelectMember: () => {},
});

it('renders one marker per member plus one per place, and keeps the count on location updates', () => {
  const { rerender } = render(<GoogleMapView {...props(32)} />);
  expect(screen.getAllByTestId('marker')).toHaveLength(3);
  for (let i = 1; i <= 5; i++) rerender(<GoogleMapView {...props(32 + i / 1000)} />);
  expect(screen.getAllByTestId('marker')).toHaveLength(3);
  expect(screen.getByTitle('Аня')).toBeInTheDocument();
});
