import {
  haversineMeters,
  ownTracksLocationSchema,
  TOKEN_LENGTH,
  type Location,
  type MemberStatus,
} from '@family-clock/shared';
import { onRequest } from 'firebase-functions/https';
import { firestore, isSafeId, rtdb } from './lib/admin';
import { parseBasicAuth } from './lib/basicAuth';
import { tokenMatches } from './lib/token';

export interface IngestDeps {
  getStatus(id: string): Promise<MemberStatus | null>;
  getTokenHash(id: string): Promise<string | null>;
  /** Stores `loc` only if `isNewer(fix stored at write time)`, atomically, so posts in flight never reorder. */
  writeLocation(id: string, loc: Location, isNewer: (last: Location | null) => boolean): Promise<void>;
  nowMs(): number;
  /** `member:token` → expiry (ms) of a successful check. Lives as long as the function instance. */
  authCache?: Map<string, number>;
}

/** Minimum seconds between stored fixes for one member. */
const MIN_INTERVAL_S = 5;
/** A phone that has not moved MIN_MOVE_M is stored at most this often: fewer writes, trigger runs and downloads. */
const STILL_INTERVAL_S = 30;
const MIN_MOVE_M = 50;
/** An active member's credentials skip the two Firestore reads for this long; a revoke takes effect within it. */
const AUTH_CACHE_MS = 60_000;
/** A fix further ahead than this is a wrong phone clock; storing it would block every later fix. */
const MAX_FUTURE_S = 300;
const OK = { status: 200, body: [] as unknown[] };
const UNAUTHORIZED = { status: 401, body: { error: 'unauthorized' } };

/**
 * Handles one OwnTracks HTTP post. Bad payloads still answer 200 [] because OwnTracks
 * retries non-2xx responses forever; only bad credentials get 401.
 */
export async function handleOwnTracks(
  deps: IngestDeps,
  authHeader: string | undefined,
  body: unknown,
): Promise<{ status: number; body: unknown }> {
  const creds = parseBasicAuth(authHeader);
  // Checked before any database read, so junk requests cost nothing.
  if (!creds || !isSafeId(creds.user) || creds.pass.length !== TOKEN_LENGTH) return UNAUTHORIZED;
  const cacheKey = `${creds.user}:${creds.pass}`;
  if ((deps.authCache?.get(cacheKey) ?? 0) <= deps.nowMs()) {
    const hash = await deps.getTokenHash(creds.user);
    if (!hash || !tokenMatches(creds.pass, hash)) return UNAUTHORIZED;
    if ((await deps.getStatus(creds.user)) !== 'active') return UNAUTHORIZED;
    // Only successes are cached, so an invitee who just accepted, or a re-sent invite, works at once.
    deps.authCache?.set(cacheKey, deps.nowMs() + AUTH_CACHE_MS);
  }

  const parsed = ownTracksLocationSchema.safeParse(body);
  if (!parsed.success) return OK;
  const { lat, lon, tst, acc, batt, vel, cog } = parsed.data;

  if (tst > deps.nowMs() / 1000 + MAX_FUTURE_S) return OK;

  const isNewer = (last: Location | null) =>
    last === null ||
    (tst >= last.tst + MIN_INTERVAL_S &&
      (tst >= last.tst + STILL_INTERVAL_S || haversineMeters(last, { lat, lng: lon }) >= MIN_MOVE_M));
  await deps.writeLocation(
    creds.user,
    {
      lat,
      lng: lon,
      tst,
      ...(acc !== undefined && { acc }),
      ...(batt !== undefined && { batt }),
      ...(vel !== undefined && { vel }),
      ...(cog !== undefined && { cog }),
    },
    isNewer,
  );
  return OK;
}

// shortcut: entries are never evicted; fine for a few dozen members' tokens, use an LRU if that ever grows.
const authCache = new Map<string, number>();
const firebaseDeps = (): IngestDeps => ({
  getStatus: async (id) =>
    ((await firestore().doc(`members/${id}`).get()).get('status') as MemberStatus) ?? null,
  getTokenHash: async (id) =>
    ((await firestore().doc(`memberSecrets/${id}`).get()).get('tokenHash') as string) ?? null,
  writeLocation: async (id, loc, isNewer) => {
    // Returning undefined aborts: the stored fix stays.
    await rtdb()
      .ref(`locations/${id}`)
      .transaction((cur: Location | null) => (isNewer(cur) ? loc : undefined));
  },
  nowMs: Date.now,
  authCache,
});

export const owntracks = onRequest({ maxInstances: 2 }, async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).end();
    return;
  }
  let body: unknown = req.body;
  if (typeof body === 'string' || Buffer.isBuffer(body)) {
    try {
      body = JSON.parse(body.toString());
    } catch {
      body = null;
    }
  }
  const result = await handleOwnTracks(firebaseDeps(), req.get('authorization'), body);
  res.status(result.status).json(result.body);
});
