import type { Address } from '@family-clock/shared';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { useCallback, useMemo } from 'react';
import i18n from '../../i18n';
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

/** Full address texts for what was typed so far; geocoding the picked text gives its coordinates. */
export type Suggest = (text: string) => Promise<string[]>;

function useGoogleSuggest(): Suggest {
  const lib = useMapsLibrary('places');
  // One token per form: Google bills the typing session once, not per keystroke batch.
  const sessionToken = useMemo(() => lib && new lib.AutocompleteSessionToken(), [lib]);
  return useCallback(
    async (input: string) => {
      if (!lib || !sessionToken) return [];
      try {
        const { suggestions } = await lib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input,
          sessionToken,
          language: i18n.language,
        });
        return suggestions.flatMap((s) => (s.placePrediction ? [s.placePrediction.text.toString()] : []));
      } catch {
        return []; // offline or the key lacks Places API (New): typing and "Find" still work
      }
    },
    [lib, sessionToken],
  );
}

function useStubSuggest(): Suggest {
  return useCallback(async (text: string) => (/nowhere/i.test(text) ? [] : [`${text}, Тель-Авив`]), []);
}

export const useAddressSuggest: () => Suggest = MAP_PROVIDER === 'stub' ? useStubSuggest : useGoogleSuggest;

export const useGeocoder: () => Geocode = MAP_PROVIDER === 'stub' ? useStubGeocoder : useGoogleGeocoder;
