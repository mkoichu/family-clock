import { onValue, ref } from 'firebase/database';
import { useEffect, useState } from 'react';
import { rtdb } from '../../lib/firebase';

/** Live Realtime Database value at `path` (null while loading or when empty). */
export function useRtdbValue<T>(path: string): T | null {
  const [value, setValue] = useState<T | null>(null);
  useEffect(
    () =>
      onValue(
        ref(rtdb, path),
        (snap) => setValue(snap.val() as T | null),
        (err) => console.warn(`RTDB ${path}`, err),
      ),
    [path],
  );
  return value;
}
