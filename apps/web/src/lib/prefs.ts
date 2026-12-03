import { useSyncExternalStore } from 'react';

/** Tiny per-device boolean preference stored in localStorage, shared across components. */
const listeners = new Set<() => void>();

export function setPref(key: string, value: boolean) {
  localStorage.setItem(key, value ? '1' : '0');
  listeners.forEach((l) => l());
}

export function usePref(key: string): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => localStorage.getItem(key) === '1',
  );
}
