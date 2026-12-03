import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useNow } from './useNow';

beforeEach(() => vi.useFakeTimers({ now: 1_000_000 }));
afterEach(() => vi.useRealTimers());

it('ticks every interval', () => {
  const { result } = renderHook(() => useNow(60_000));
  expect(result.current).toBe(1_000_000);
  act(() => vi.advanceTimersByTime(60_000));
  expect(result.current).toBe(1_060_000);
});

it('clears its interval on unmount', () => {
  const clear = vi.spyOn(globalThis, 'clearInterval');
  const { unmount } = renderHook(() => useNow(60_000));
  unmount();
  expect(clear).toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);
});
