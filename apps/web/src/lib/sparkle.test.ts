import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { startSparkles } from './sparkle';

let stop: () => void;
beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '<button>Go</button><p>text</p>';
});
afterEach(() => {
  stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const tap = (el: Element) =>
  el.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 10, clientY: 20 }));

it('a tap on a button scatters a few gold sparks that clean themselves up', () => {
  stop = startSparkles();
  tap(document.querySelector('button')!);
  expect(document.querySelectorAll('.sparkle')).toHaveLength(6);
  vi.advanceTimersByTime(800);
  expect(document.querySelectorAll('.sparkle')).toHaveLength(0);
});

it('no sparks on plain text, or when the person prefers reduced motion', () => {
  stop = startSparkles();
  tap(document.querySelector('p')!);
  expect(document.querySelectorAll('.sparkle')).toHaveLength(0);
  stop();
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  stop = startSparkles();
  tap(document.querySelector('button')!);
  expect(document.querySelectorAll('.sparkle')).toHaveLength(0);
});
