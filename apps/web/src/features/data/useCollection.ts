import { collection, onSnapshot } from 'firebase/firestore';
import { useEffect, useRef, useState } from 'react';
import { db } from '../../lib/firebase';

interface Result<T> {
  data: T[];
  loading: boolean;
  error: Error | null;
}

/** Live Firestore collection. Only `path` drives the subscription; `parse` may change freely. */
export function useCollection<T>(path: string, parse: (id: string, data: unknown) => T | null): Result<T> {
  const parseRef = useRef(parse);
  useEffect(() => {
    parseRef.current = parse;
  });
  const [state, setState] = useState<Result<T>>({ data: [], loading: true, error: null });

  useEffect(
    () =>
      onSnapshot(
        collection(db, path),
        (snap) => {
          const data: T[] = [];
          for (const d of snap.docs) {
            const parsed = parseRef.current(d.id, d.data());
            if (parsed) data.push(parsed);
            else console.warn(`Skipping malformed ${path}/${d.id}`);
          }
          setState({ data, loading: false, error: null });
        },
        (error) => setState((s) => ({ ...s, loading: false, error })),
      ),
    [path],
  );
  return state;
}
