import { ADMIN_EMAIL } from '@family-clock/shared';

const MAX_BACKOFF_MS = 30_000;
const sleepMs = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * true/false once the allowlist answers; retries network errors (e.g. a desktop booting before Wi-Fi)
 * with backoff so a grandparent is never shown "No access" just for being offline.
 * Returns null if `isCurrent` turns false while retrying.
 */
export async function checkAccess(
  user: { email: string | null; emailVerified: boolean },
  isViewer: (email: string) => Promise<boolean>,
  sleep: (ms: number) => Promise<void> = sleepMs,
  isCurrent: () => boolean = () => true,
): Promise<boolean | null> {
  const email = user.email?.toLowerCase();
  if (!email || !user.emailVerified) return false;
  if (email === ADMIN_EMAIL) return true;
  for (let delay = 1000; isCurrent(); delay = Math.min(delay * 2, MAX_BACKOFF_MS)) {
    try {
      return await isViewer(email);
    } catch (e) {
      if ((e as { code?: string }).code === 'permission-denied') return false;
      await sleep(delay);
    }
  }
  return null;
}
