import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const unsubscribe = vi.fn();
let emit: (docs: { id: string; data: unknown }[]) => void = () => {};
const onSnapshot = vi.fn((_ref: unknown, next: (snap: unknown) => void) => {
  emit = (docs) => next({ docs: docs.map((d) => ({ id: d.id, data: () => d.data })) });
  return unsubscribe;
});

vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, path: string) => ({ path }),
  onSnapshot: (ref: unknown, next: (snap: unknown) => void, _err: unknown) => onSnapshot(ref, next),
}));
vi.mock('../../lib/firebase', () => ({ db: {} }));

const { useCollection } = await import('./useCollection');

const parse = (id: string, d: unknown) =>
  typeof (d as { name?: unknown }).name === 'string' ? { id, name: (d as { name: string }).name } : null;

beforeEach(() => {
  onSnapshot.mockClear();
  unsubscribe.mockClear();
});

describe('useCollection', () => {
  it('subscribes once and unsubscribes on unmount', () => {
    const { unmount } = renderHook(() => useCollection('members', parse));
    expect(onSnapshot).toHaveBeenCalledOnce();
    unmount();
    expect(unsubscribe).toHaveBeenCalledOnce();
  });

  it('does not resubscribe when re-rendered with the same path and a new parse function', () => {
    const { rerender } = renderHook(() => useCollection('members', (id, d) => parse(id, d)));
    rerender();
    rerender();
    expect(onSnapshot).toHaveBeenCalledOnce();
  });

  it('starts loading, then exposes parsed docs and drops invalid ones', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { result } = renderHook(() => useCollection('members', parse));
    expect(result.current.loading).toBe(true);
    act(() =>
      emit([
        { id: 'a', data: { name: 'Аня' } },
        { id: 'b', data: { nope: 1 } },
      ]),
    );
    expect(result.current).toEqual({ data: [{ id: 'a', name: 'Аня' }], loading: false, error: null });
    expect(warn).toHaveBeenCalledOnce();
  });
});
