import type { LatLng, Place } from '@family-clock/shared';
import type { FamilyEntry } from '../data/family';
import { GoogleMapView } from './GoogleMapView';
import { MAP_PROVIDER } from './provider';
import { StubMapView } from './StubMapView';

type Circle = { center: LatLng; radiusM: number };

export interface MapViewProps {
  entries: FamilyEntry[];
  places: Place[];
  /** The family radius drawn around every place (default 150 m). */
  placeRadiusM?: number;
  /** Pan here when it changes (a new object re-pans to the same point). */
  focus: LatLng | null;
  /** Drawn and kept up to date as people move. */
  circle: Circle | null;
  /** Fit the camera to this when it changes (a new object per "Show everyone" press). */
  fitTo?: Circle | null;
  onSelectMember(id: string): void;
  onPick?(p: LatLng): void;
  className?: string;
}

/** The map, behind one interface: Google in the app, a stub in tests and key-less development. */
export const MapView: (p: MapViewProps) => React.ReactNode =
  MAP_PROVIDER === 'stub' ? StubMapView : GoogleMapView;
