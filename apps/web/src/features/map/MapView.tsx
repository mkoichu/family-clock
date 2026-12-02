import type { LatLng, Place } from '@family-clock/shared';
import type { FamilyEntry } from '../data/family';
import { GoogleMapView } from './GoogleMapView';
import { MAP_PROVIDER } from './provider';
import { StubMapView } from './StubMapView';

export interface MapViewProps {
  entries: FamilyEntry[];
  places: Place[];
  /** Pan here when it changes (a new object re-pans to the same point). */
  focus: LatLng | null;
  circle: { center: LatLng; radiusM: number } | null;
  onSelectMember(id: string): void;
  onPick?(p: LatLng): void;
  className?: string;
}

/** The map, behind one interface: Google in the app, a stub in tests and key-less development. */
export const MapView: (p: MapViewProps) => React.ReactNode =
  MAP_PROVIDER === 'stub' ? StubMapView : GoogleMapView;
