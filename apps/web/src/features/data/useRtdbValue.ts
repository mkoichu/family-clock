import { onValue, ref } from 'firebase/database';
import { useEffect, useState } from 'react';
import { rtdb } from '../../lib/firebase';

/** How long to wait before listening again after the database refused or dropped the listener. */
export const RETRY_MS = 30_000;

/**
 * Live Realtime Database value at `path` (null while loading or when empty). A refused read cancels an
 * RTDB listener for good, e.g. a new viewer signing in before their viewer mirror exists, so retry.
 * A null path listens to nothing.
 */
export function useRtdbValue<T>(path: string | null): T | null {
  // Tagged with its path, so a value from the previous path is never shown for a new one.
  const [got, setGot] = useState<{ path: string; value: T | null } | null>(null);
  useEffect(() => {
    if (!path) return;
    const setValue = (value: T | null) => setGot({ path, value });
    let off = () => {};
    let timer: ReturnType<typeof setTimeout> | undefined;
    const listen = () => {
      off = onValue(
        ref(rtdb, path),
        (snap) => setValue(snap.val() as T | null),
        (err) => {
          console.warn(`RTDB ${path}`, err);
          timer = setTimeout(listen, RETRY_MS);
        },
      );
    };
    listen();
    return () => {
      clearTimeout(timer);
      off();
    };
  }, [path]);
  return got?.path === path ? got.value : null;
}

/**
 * When each member's position was last sent (`locations/{id}/tst`, seconds), without where: all the
 * admin may read while not on the viewers list. Members without one are left out.
 */
export function useLastSeen(ids: string[] | null): Record<string, number> {
  const key = ids?.join(',') ?? '';
  const [got, setGot] = useState<{ key: string; seen: Record<string, number> }>({ key: '', seen: {} });
  useEffect(() => {
    if (!key) return;
    const offs = key.split(',').map((id) =>
      onValue(
        ref(rtdb, `locations/${id}/tst`),
        (snap) => {
          const tst: unknown = snap.val();
          setGot((g) => {
            const { [id]: _, ...rest } = g.key === key ? g.seen : {};
            return { key, seen: typeof tst === 'number' ? { ...rest, [id]: tst } : rest };
          });
        },
        (err) => console.warn(`RTDB locations/${id}/tst`, err),
      ),
    );
    return () => offs.forEach((off) => off());
  }, [key]);
  return got.key === key ? got.seen : EMPTY;
}

const EMPTY: Record<string, number> = {};
