import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { IDLE_MS, startIdleUpdater } from './idleUpdater';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it('IDLE_MS is 5 minutes', () => expect(IDLE_MS).toBe(5 * 60_000));

it('applies the update only after 5 idle minutes', () => {
  const update = vi.fn();
  const target = new EventTarget();
  startIdleUpdater(update, target);
  vi.advanceTimersByTime(4 * 60_000);
  target.dispatchEvent(new Event('pointerdown'));
  vi.advanceTimersByTime(4 * 60_000);
  expect(update).not.toHaveBeenCalled();
  vi.advanceTimersByTime(60_000);
  expect(update).toHaveBeenCalledOnce();
});

it('stop() removes the timer and listeners', () => {
  const update = vi.fn();
  const target = new EventTarget();
  const stop = startIdleUpdater(update, target);
  stop();
  target.dispatchEvent(new Event('keydown'));
  vi.advanceTimersByTime(10 * 60_000);
  expect(update).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);
});
