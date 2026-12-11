export interface LatLng {
  lat: number;
  lng: number;
}

/** A location fix as reported by OwnTracks. `tst` is the fix time in epoch seconds. */
export interface Location extends LatLng {
  acc?: number;
  tst: number;
  batt?: number;
  /** Speed in km/h and heading in degrees, when the phone knows them (moving). */
  vel?: number;
  cog?: number;
}

export type MemberStatus = 'invited' | 'active' | 'declined' | 'revoked';

export interface Address extends LatLng {
  address: string;
}

/** Reverse-geocoded info cached on the member by the enrichment function. `at` is epoch ms. */
export interface PlaceInfo extends LatLng {
  city?: string;
  country?: string;
  /** ISO 3166-1 alpha-2, e.g. "IL". */
  countryCode?: string;
  placeName?: string;
  photoUri?: string;
  at: number;
}

/** Home or work: an address with, optionally, its own radius overriding the family radius. */
export interface PersonalAddress extends Address {
  customRadiusM?: number;
}

/** A place only this person has (a gym, a friend's flat), looked up by address. */
export interface MemberPlace extends Address {
  id: string;
  name: string;
  icon?: string; // an emoji; 📍 when unset
  /** This place's own radius, overriding the family radius. */
  customRadiusM?: number;
}

export interface Member {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  /** Data URL of a small WebP image. */
  avatar?: string;
  /** #rrggbb for the clock hand and map marker; a palette color by position when unset. */
  color?: string;
  home?: PersonalAddress;
  work?: PersonalAddress;
  places?: MemberPlace[];
  status: MemberStatus;
  placeInfo?: PlaceInfo;
}

export interface Place extends LatLng {
  id: string;
  name: string;
  /** Emoji shown on the map, list and clock. */
  icon: string;
  /** The looked-up address, when the place was found by one (not picked on the map). */
  address?: string;
  /** Optional data URL photo. */
  photo?: string;
  /** Legacy per-place radius, now ignored: one family radius (Settings) applies to every place. */
  radiusM?: number;
  /** This place's own radius, overriding the family radius. */
  customRadiusM?: number;
}

export interface Viewer {
  email: string;
  role: 'admin' | 'viewer';
}
