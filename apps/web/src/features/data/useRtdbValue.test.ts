import { act, renderHook } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.clearAllMocks();
  vi.useRealTimers();
});

const off = vi.fn();
let push: (v: unknown) => void = () => {};
let fail: () => void = () => {};
const onValue = vi.fn((_ref: unknown, next: (s: { val(): unknown }) => void, error: (e: Error) => void) => {
  push = (v) => next({ val: () => v });
  fail = () => error(new Error('permission_denied'));
  return off;
});
vi.mock('firebase/database', () => ({ ref: (_db: unknown, p: string) => ({ p }), onValue }));
vi.mock('../../lib/firebase', () => ({ rtdb: {} }));

const { RETRY_MS, useRtdbValue } = await import('./useRtdbValue');

it('streams values, listens once across re-renders, and detaches on unmount', () => {
  const { result, rerender, unmount } = renderHook(() => useRtdbValue<{ a: number }>('locations'));
  expect(result.current).toBeNull();
  act(() => push({ a: 1 }));
  expect(result.current).toEqual({ a: 1 });
  rerender();
  expect(onValue).toHaveBeenCalledOnce();
  unmount();
  expect(off).toHaveBeenCalledOnce();
});

it('listens again after a denied read (e.g. signed in before the viewer mirror was written)', () => {
  vi.useFakeTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const { result, unmount } = renderHook(() => useRtdbValue<{ a: number }>('locations'));
  act(() => fail());
  expect(onValue).toHaveBeenCalledOnce();
  act(() => vi.advanceTimersByTime(RETRY_MS));
  expect(onValue).toHaveBeenCalledTimes(2);
  act(() => push({ a: 2 }));
  expect(result.current).toEqual({ a: 2 });
  act(() => fail());
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});
