import { onValue, ref } from 'firebase/database';
import { useEffect, useState } from 'react';
import { rtdb } from '../../lib/firebase';

/** How long to wait before listening again after the database refused or dropped the listener. */
export const RETRY_MS = 30_000;

/**
 * Live Realtime Database value at `path` (null while loading or when empty). A refused read cancels an
 * RTDB listener for good, e.g. a new viewer signing in before their viewer mirror exists, so retry.
 */
export function useRtdbValue<T>(path: string): T | null {
  const [value, setValue] = useState<T | null>(null);
  useEffect(() => {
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
  return value;
}
