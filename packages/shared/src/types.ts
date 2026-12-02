export interface LatLng {
  lat: number;
  lng: number;
}

/** A location fix as reported by OwnTracks. `tst` is the fix time in epoch seconds. */
export interface Location extends LatLng {
  acc?: number;
  tst: number;
  batt?: number;
}

export type MemberStatus = 'invited' | 'active' | 'declined' | 'revoked';

export interface Address extends LatLng {
  address: string;
}

/** Reverse-geocoded info cached on the member by the enrichment function. `at` is epoch ms. */
export interface PlaceInfo extends LatLng {
  city?: string;
  placeName?: string;
  photoUri?: string;
  at: number;
}

export interface Member {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  /** Data URL of a small WebP image. */
  avatar?: string;
  home?: Address;
  work?: Address;
  status: MemberStatus;
  placeInfo?: PlaceInfo;
}

export interface Place extends LatLng {
  id: string;
  name: string;
  /** Emoji shown on the map, list and clock. */
  icon: string;
  /** Optional data URL photo. */
  photo?: string;
  radiusM: number;
}

export interface Viewer {
  email: string;
  role: 'admin' | 'viewer';
}
