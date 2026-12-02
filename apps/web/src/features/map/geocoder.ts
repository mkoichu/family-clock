import type { Address } from '@family-clock/shared';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { useCallback } from 'react';
import { MAP_PROVIDER } from './provider';

export type Geocode = (address: string) => Promise<Address | null>;

function useGoogleGeocoder(): Geocode {
  const lib = useMapsLibrary('geocoding');
  return useCallback(
    async (address: string) => {
      if (!lib) return null;
      try {
        const { results } = await new lib.Geocoder().geocode({ address });
        const r = results[0];
        return r
          ? { address: r.formatted_address, lat: r.geometry.location.lat(), lng: r.geometry.location.lng() }
          : null;
      } catch {
        return null; // ZERO_RESULTS rejects
      }
    },
    [lib],
  );
}

/** Deterministic fake: same text, same point near Tel Aviv; "nowhere" is not found. */
function useStubGeocoder(): Geocode {
  return useCallback(async (address: string) => {
    if (/nowhere/i.test(address)) return null;
    let h = 0;
    for (const ch of address) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return { address, lat: 32 + (h % 1000) / 10_000, lng: 34.75 + ((h >> 10) % 1000) / 10_000 };
  }, []);
}

export const useGeocoder: () => Geocode = MAP_PROVIDER === 'stub' ? useStubGeocoder : useGoogleGeocoder;
