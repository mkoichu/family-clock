import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

const off = vi.fn();
let push: (v: unknown) => void = () => {};
const onValue = vi.fn((_ref: unknown, next: (s: { val(): unknown }) => void) => {
  push = (v) => next({ val: () => v });
  return off;
});
vi.mock('firebase/database', () => ({ ref: (_db: unknown, p: string) => ({ p }), onValue }));
vi.mock('../../lib/firebase', () => ({ rtdb: {} }));

const { useRtdbValue } = await import('./useRtdbValue');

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
