export const IDLE_MS = 5 * 60_000;
const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart'];

/**
 * Calls `update` once nobody has touched the page for IDLE_MS, so a screen left open
 * for days picks up new versions without interrupting anyone. Returns a stop function.
 */
export function startIdleUpdater(update: () => void, target: EventTarget = window): () => void {
  let timer = setTimeout(update, IDLE_MS);
  const reset = () => {
    clearTimeout(timer);
    timer = setTimeout(update, IDLE_MS);
  };
  for (const e of ACTIVITY_EVENTS) target.addEventListener(e, reset, { passive: true });
  return () => {
    clearTimeout(timer);
    for (const e of ACTIVITY_EVENTS) target.removeEventListener(e, reset);
  };
}
