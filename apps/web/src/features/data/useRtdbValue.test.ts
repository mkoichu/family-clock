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
const ref = vi.fn((_db: unknown, p: string) => ({ p }));
vi.mock('firebase/database', () => ({ ref, onValue }));
vi.mock('../../lib/firebase', () => ({ rtdb: {} }));

const { RETRY_MS, useLastSeen, useRtdbValue } = await import('./useRtdbValue');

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

it('a null path listens to nothing', () => {
  const { result } = renderHook(() => useRtdbValue('locations' as string | null), {
    initialProps: undefined,
  });
  expect(onValue).toHaveBeenCalledOnce();
  const none = renderHook(() => useRtdbValue(null));
  expect(none.result.current).toBeNull();
  expect(onValue).toHaveBeenCalledOnce();
  expect(result.current).toBeNull();
});

it("useLastSeen reads only each member's send time, never the position", () => {
  const { result } = renderHook(() => useLastSeen(['a']));
  expect(ref).toHaveBeenLastCalledWith(expect.anything(), 'locations/a/tst');
  act(() => push(1700000000));
  expect(result.current).toEqual({ a: 1700000000 });
  act(() => push(null));
  expect(result.current).toEqual({});
});
