import { expect, it } from 'vitest';
import { cleanupDeletedMember, syncViewerMirror } from './triggers';

// A failed run must be retried: a stale viewer mirror keeps a removed viewer reading live locations,
// and a skipped cleanup leaves a deleted member's location readable. Both act on current state, so retries are safe.
it.each([
  ['syncViewerMirror', syncViewerMirror],
  ['cleanupDeletedMember', cleanupDeletedMember],
])('%s retries on failure', (_name, fn) => {
  expect(fn.__endpoint.eventTrigger?.retry).toBe(true);
});
