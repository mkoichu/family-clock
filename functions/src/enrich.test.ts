import type { Location, PlaceInfo } from '@family-clock/shared';
import { describe, expect, it } from 'vitest';
import { enrichLocation, fetchPlaceInfo, shouldEnrich, type EnrichDeps } from './enrich';

const NOW = 1_800_000_000_000;
const prev: PlaceInfo = {
  lat: 32,
  lng: 34.8,
  city: 'Тель-Авив',
  country: 'Израиль',
  countryCode: 'IL',
  at: NOW - 60_000,
};
const at = (dLatMeters: number): Location => ({ lat: 32 + dLatMeters / 111_195, lng: 34.8, tst: NOW / 1000 });

describe('shouldEnrich', () => {
  const min = 60_000;
  const old = (ms: number) => ({ ...prev, at: NOW - ms });
  it('true without previous info', () => expect(shouldEnrich(undefined, at(0), NOW)).toBe(true));
  it('false after a 149 m move', () => expect(shouldEnrich(old(11 * min), at(149), NOW)).toBe(false));
  it('true after a 151 m move once 10 min have passed', () =>
    expect(shouldEnrich(old(11 * min), at(151), NOW)).toBe(true));
  it('false after a 151 m move within 10 min of the last lookup (driving)', () =>
    expect(shouldEnrich(old(9 * min), at(151), NOW)).toBe(false));
  it('false for a member sitting still for 23 h', () =>
    expect(shouldEnrich(old(23 * 60 * min), at(0), NOW)).toBe(false));
  it('true once the info is 25 h old', () => expect(shouldEnrich(old(25 * 60 * min), at(0), NOW)).toBe(true));
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const geocode = {
  status: 'OK',
  results: [
    {
      address_components: [
        { long_name: 'Тель-Авив', short_name: 'Тель-Авив', types: ['locality', 'political'] },
        { long_name: 'Израиль', short_name: 'IL', types: ['country', 'political'] },
      ],
    },
  ],
};
const nearby = {
  places: [{ displayName: { text: 'Cafe Xoxo' }, photos: [{ name: 'places/abc/photos/p1' }] }],
};
const media = { photoUri: 'https://lh3.googleusercontent.com/p1' };

/** Routes stubbed Google API calls by URL and records them. */
function stub(routes: { geocode?: () => Response; nearby?: () => Response; media?: () => Response }) {
  const calls: string[] = [];
  const fetchFn = async (input: string | URL | Request, _init?: RequestInit) => {
    const url = String(input);
    calls.push(url);
    if (url.includes('/geocode/')) return (routes.geocode ?? (() => json(geocode)))();
    if (url.includes(':searchNearby')) return (routes.nearby ?? (() => json(nearby)))();
    if (url.includes('/media')) return (routes.media ?? (() => json(media)))();
    throw new Error(`unexpected ${url}`);
  };
  return { fetchFn: fetchFn as typeof fetch, calls };
}

const TLV = { city: 'Тель-Авив', country: 'Израиль', countryCode: 'IL' };

describe('fetchPlaceInfo', () => {
  it('asks for locality or country, and keeps the country when there is no town', async () => {
    const { fetchFn, calls } = stub({
      geocode: () =>
        json({
          status: 'OK',
          results: [{ address_components: [{ long_name: 'Италия', short_name: 'IT', types: ['country'] }] }],
        }),
    });
    const info = await fetchPlaceInfo({ lat: 42, lng: 12 }, 'KEY', fetchFn);
    expect(info).toMatchObject({ country: 'Италия', countryCode: 'IT' });
    expect(info.city).toBeUndefined();
    expect(calls.find((c) => c.includes('/geocode/'))).toContain('result_type=locality|country');
  });

  const loc = { lat: 32.1, lng: 34.8 };

  it('extracts city, place name and photo uri', async () => {
    const { fetchFn, calls } = stub({});
    expect(await fetchPlaceInfo(loc, 'KEY', fetchFn)).toEqual({
      lat: 32.1,
      lng: 34.8,
      city: 'Тель-Авив',
      country: 'Израиль',
      countryCode: 'IL',
      placeName: 'Cafe Xoxo',
      photoUri: 'https://lh3.googleusercontent.com/p1',
    });
    expect(calls.find((c) => c.includes('/media'))).toContain('places/abc/photos/p1/media');
    expect(calls.find((c) => c.includes('/media'))).toContain('skipHttpRedirect=true');
  });

  it('a Places 500 still returns the city', async () => {
    const { fetchFn } = stub({ nearby: () => json({ error: 'boom' }, 500) });
    expect(await fetchPlaceInfo(loc, 'KEY', fetchFn)).toEqual({ lat: 32.1, lng: 34.8, ...TLV });
  });

  it('no nearby place leaves placeName and photoUri out', async () => {
    const { fetchFn } = stub({ nearby: () => json({}) });
    expect(await fetchPlaceInfo(loc, 'KEY', fetchFn)).toEqual({ lat: 32.1, lng: 34.8, ...TLV });
  });

  it('a place without photos has no photoUri', async () => {
    const { fetchFn } = stub({ nearby: () => json({ places: [{ displayName: { text: 'Park' } }] }) });
    expect(await fetchPlaceInfo(loc, 'KEY', fetchFn)).toEqual({
      lat: 32.1,
      lng: 34.8,
      city: 'Тель-Авив',
      country: 'Израиль',
      countryCode: 'IL',
      placeName: 'Park',
    });
  });

  it('geocode ZERO_RESULTS leaves city out', async () => {
    const { fetchFn } = stub({ geocode: () => json({ status: 'ZERO_RESULTS', results: [] }) });
    expect((await fetchPlaceInfo(loc, 'KEY', fetchFn)).city).toBeUndefined();
  });

  it('a network throw returns {lat,lng} only', async () => {
    const fetchFn = (async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch;
    expect(await fetchPlaceInfo(loc, 'KEY', fetchFn)).toEqual({ lat: 32.1, lng: 34.8 });
  });
});

describe('enrichLocation', () => {
  const loc: Location = { lat: 32.1, lng: 34.8, tst: NOW / 1000 };
  const make = (member: Awaited<ReturnType<EnrichDeps['getMember']>>, prev?: PlaceInfo) => {
    const log: string[] = [];
    const deps: EnrichDeps = {
      getMember: async () => member,
      getPlaceInfo: async () => prev,
      setPlaceInfo: async (_id, info) => {
        log.push(`set ${info.city}`);
      },
      dropLegacyPlaceInfo: async () => {
        log.push('drop legacy');
      },
      dropLiveData: async () => {
        log.push('drop live data');
      },
      lookup: async (l) => ({ lat: l.lat, lng: l.lng, city: 'Тель-Авив' }),
    };
    return { deps, log };
  };

  it('stores the current place info only (RTDB), never on the member document', async () => {
    const { deps, log } = make({ legacy: false, active: true });
    await enrichLocation(deps, 'm1', loc, NOW);
    expect(log).toEqual(['set Тель-Авив']);
  });

  it('removes a location that landed after the member stopped sharing, and looks nothing up', async () => {
    const { deps, log } = make({ legacy: false, active: false });
    await enrichLocation(deps, 'm1', loc, NOW);
    expect(log).toEqual(['drop live data']);
  });

  it('removes the place info when the member stops sharing during the lookup', async () => {
    const { deps, log } = make({ legacy: false, active: true });
    let calls = 0;
    deps.getMember = async () => ({ legacy: false, active: calls++ === 0 });
    await enrichLocation(deps, 'm1', loc, NOW);
    expect(log).toEqual(['drop live data']);
  });

  it("without a Maps key (emulator) still removes stopped members' data but looks nothing up", async () => {
    const { deps, log } = make({ legacy: false, active: true });
    deps.lookup = undefined;
    await enrichLocation(deps, 'm1', loc, NOW);
    expect(log).toEqual([]);
  });

  it('does nothing for a deleted member', async () => {
    const { deps, log } = make(null);
    await enrichLocation(deps, 'm1', loc, NOW);
    expect(log).toEqual([]);
  });

  it('removes old place info from the member document, even when no lookup is due', async () => {
    const { deps, log } = make({ legacy: true, active: true }, { lat: 32.1, lng: 34.8, at: NOW - 60_000 });
    await enrichLocation(deps, 'm1', loc, NOW);
    expect(log).toEqual(['drop legacy']);
  });
});
