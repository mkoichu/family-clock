import {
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
  /** Stores `loc` only if `isNewer(tst stored at write time)`, atomically, so posts in flight never reorder. */
  writeLocation(id: string, loc: Location, isNewer: (lastTst: number | null) => boolean): Promise<void>;
  nowMs(): number;
}

/** Minimum seconds between stored fixes for one member. */
const MIN_INTERVAL_S = 5;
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
  const hash = await deps.getTokenHash(creds.user);
  if (!hash || !tokenMatches(creds.pass, hash)) return UNAUTHORIZED;
  if ((await deps.getStatus(creds.user)) !== 'active') return UNAUTHORIZED;

  const parsed = ownTracksLocationSchema.safeParse(body);
  if (!parsed.success) return OK;
  const { lat, lon, tst, acc, batt, vel, cog } = parsed.data;

  if (tst > deps.nowMs() / 1000 + MAX_FUTURE_S) return OK;

  const isNewer = (last: number | null) => last === null || tst >= last + MIN_INTERVAL_S;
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

const firebaseDeps = (): IngestDeps => ({
  getStatus: async (id) =>
    ((await firestore().doc(`members/${id}`).get()).get('status') as MemberStatus) ?? null,
  getTokenHash: async (id) =>
    ((await firestore().doc(`memberSecrets/${id}`).get()).get('tokenHash') as string) ?? null,
  writeLocation: async (id, loc, isNewer) => {
    // Returning undefined aborts: the stored fix stays.
    await rtdb()
      .ref(`locations/${id}`)
      .transaction((cur: Location | null) => (isNewer(cur?.tst ?? null) ? loc : undefined));
  },
  nowMs: Date.now,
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
