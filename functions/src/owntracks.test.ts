import type { Location, MemberStatus } from '@family-clock/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { hashToken } from './lib/token';
import { handleOwnTracks, type IngestDeps } from './owntracks';

const TOKEN = 'a'.repeat(43);
const auth = (user: string, pass: string) => `Basic ${Buffer.from(`${user}:${pass}`).toString('base64')}`;
const GOOD = auth('m1', TOKEN);
const loc = { _type: 'location', lat: 32.1, lon: 34.8, tst: 1_800_000_000, acc: 10, batt: 77, tid: 'an' };

let status: MemberStatus | null;
let last: Location | null;
let written: { id: string; loc: Location }[];
let deps: IngestDeps;

beforeEach(() => {
  status = 'active';
  last = null;
  written = [];
  deps = {
    getStatus: async (id) => (id === 'm1' ? status : null),
    getTokenHash: async (id) => (id === 'm1' ? hashToken(TOKEN) : null),
    nowMs: () => loc.tst * 1000 + 60_000,
    // Like an RTDB transaction: `isNewer` decides against the value stored at write time.
    writeLocation: async (id, l, isNewer) => {
      if (isNewer(last)) written.push({ id, loc: l });
    },
  };
});

describe('handleOwnTracks', () => {
  it('ignores a fix more than 5 min in the future (phone clock wrong), still 200 []', async () => {
    const res = await handleOwnTracks(deps, GOOD, { ...loc, tst: loc.tst + 60 + 301 });
    expect(res).toEqual({ status: 200, body: [] });
    expect(written).toEqual([]);
  });

  it('accepts a fix up to 5 min in the future (small clock skew)', async () => {
    await handleOwnTracks(deps, GOOD, { ...loc, tst: loc.tst + 60 + 299 });
    expect(written).toHaveLength(1);
  });

  it('401 when auth header missing', async () => {
    expect((await handleOwnTracks(deps, undefined, loc)).status).toBe(401);
  });

  it('401 for wrong token or unknown member', async () => {
    expect((await handleOwnTracks(deps, auth('m1', 'b'.repeat(43)), loc)).status).toBe(401);
    expect((await handleOwnTracks(deps, auth('nobody', TOKEN), loc)).status).toBe(401);
  });

  it('401 without any database read when the password cannot be a token', async () => {
    let reads = 0;
    deps.getTokenHash = async () => {
      reads++;
      return hashToken(TOKEN);
    };
    for (const pass of ['short', 'x'.repeat(44), 'x'.repeat(10_000)])
      expect((await handleOwnTracks(deps, auth('m1', pass), loc)).status).toBe(401);
    expect(reads).toBe(0);
  });

  it('an older fix never overwrites a newer one stored meanwhile (two posts in flight)', async () => {
    const write = deps.writeLocation;
    deps.writeLocation = async (id, l, isNewer) => {
      last = { lat: 0, lng: 0, tst: loc.tst + 100 }; // the other post landed first
      await write(id, l, isNewer);
    };
    await handleOwnTracks(deps, GOOD, loc);
    expect(written).toEqual([]);
  });

  it('401 for a member id that is not a safe document id', async () => {
    expect((await handleOwnTracks(deps, auth('../m1', TOKEN), loc)).status).toBe(401);
  });

  it('401 when member status is revoked, declined or invited', async () => {
    for (const s of ['revoked', 'declined', 'invited'] as const) {
      status = s;
      expect((await handleOwnTracks(deps, GOOD, loc)).status).toBe(401);
    }
    expect(written).toHaveLength(0);
  });

  it('200 [] and writes location for a valid active member, mapping lon to lng', async () => {
    expect(await handleOwnTracks(deps, GOOD, loc)).toEqual({ status: 200, body: [] });
    expect(written).toEqual([
      { id: 'm1', loc: { lat: 32.1, lng: 34.8, tst: 1_800_000_000, acc: 10, batt: 77 } },
    ]);
  });

  it('keeps speed (km/h) and heading when the phone sends them: the app shows who is on the road', async () => {
    await handleOwnTracks(deps, GOOD, { _type: 'location', lat: 1, lon: 2, tst: 5, vel: 90, cog: 315 });
    expect(written[0]!.loc).toEqual({ lat: 1, lng: 2, tst: 5, vel: 90, cog: 315 });
  });

  it('omits acc and batt when absent', async () => {
    await handleOwnTracks(deps, GOOD, { _type: 'location', lat: 1, lon: 2, tst: 5 });
    expect(written[0]!.loc).toEqual({ lat: 1, lng: 2, tst: 5 });
  });

  it('200 [] and no write for lwt / transition / waypoint', async () => {
    for (const t of ['lwt', 'transition', 'waypoint']) {
      expect(await handleOwnTracks(deps, GOOD, { _type: t })).toEqual({ status: 200, body: [] });
    }
    expect(written).toHaveLength(0);
  });

  it('200 [] and no write when tst <= last or < last + 5', async () => {
    for (const [lastTst, tst] of [
      [1_800_000_000, 1_800_000_000],
      [1_800_000_010, 1_800_000_000],
      [1_800_000_000, 1_800_000_004],
    ]) {
      last = { lat: 50, lng: 34.8, tst: lastTst! }; // far away: only time decides
      expect(await handleOwnTracks(deps, GOOD, { ...loc, tst })).toEqual({ status: 200, body: [] });
    }
    expect(written).toHaveLength(0);
    last = { lat: 50, lng: 34.8, tst: 1_800_000_000 };
    await handleOwnTracks(deps, GOOD, { ...loc, tst: 1_800_000_005 });
    expect(written).toHaveLength(1);
  });

  describe('a phone that stays put is stored every 30 s; a moving one on every fix', () => {
    const north = (m: number) => loc.lat + m / 111_195;
    it('drops a fix under 30 s and under 50 m from the stored one', async () => {
      last = { lat: north(-40), lng: loc.lon, tst: loc.tst - 29 };
      await handleOwnTracks(deps, GOOD, loc);
      expect(written).toHaveLength(0);
    });
    it('stores a fix 50 m or more away after 5 s (on the road: the clock stays live)', async () => {
      last = { lat: north(-60), lng: loc.lon, tst: loc.tst - 5 };
      await handleOwnTracks(deps, GOOD, loc);
      expect(written).toHaveLength(1);
    });
    it('stores a fix at the same spot once 30 s have passed (fresh "last seen")', async () => {
      last = { lat: loc.lat, lng: loc.lon, tst: loc.tst - 30 };
      await handleOwnTracks(deps, GOOD, loc);
      expect(written).toHaveLength(1);
    });
  });

  describe('auth cache', () => {
    let reads: number;
    beforeEach(() => {
      reads = 0;
      const [hash, stat] = [deps.getTokenHash, deps.getStatus];
      deps.getTokenHash = async (id) => (reads++, hash(id));
      deps.getStatus = async (id) => (reads++, stat(id));
      deps.authCache = new Map();
    });
    const post = (tst: number) => handleOwnTracks(deps, GOOD, { ...loc, tst });

    it('an active member is checked once a minute, not on every post', async () => {
      await post(loc.tst);
      await post(loc.tst + 30);
      expect(reads).toBe(2);
      expect(written).toHaveLength(2);
    });
    it('checks again after 60 s: a revoked member is refused within a minute', async () => {
      await post(loc.tst);
      status = 'revoked';
      const now = deps.nowMs();
      deps.nowMs = () => now + 61_000;
      expect((await post(loc.tst + 61)).status).toBe(401);
      expect(reads).toBe(4);
    });
    it('never caches a refusal: a member who just accepted the invite is let in at once', async () => {
      status = 'invited';
      expect((await post(loc.tst)).status).toBe(401);
      status = 'active';
      expect((await post(loc.tst + 30)).status).toBe(200);
      expect(written).toHaveLength(1);
    });
    it('a new token (invite sent again) is checked, not served from the cache', async () => {
      await post(loc.tst);
      expect((await handleOwnTracks(deps, auth('m1', 'b'.repeat(43)), loc)).status).toBe(401);
      expect(reads).toBe(3);
    });
  });

  it('200 [] and no write for invalid payloads (never 4xx on bad payload)', async () => {
    for (const body of [{ ...loc, lat: 91 }, 'garbage', null, 42, [loc]]) {
      expect(await handleOwnTracks(deps, GOOD, body)).toEqual({ status: 200, body: [] });
    }
    expect(written).toHaveLength(0);
  });
});
