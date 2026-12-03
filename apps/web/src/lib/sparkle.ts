const COUNT = 6;
const LIFE_MS = 700;
const TARGETS = 'button, a, [role="button"], label.icon-choice, label.swatch';

/** A tiny burst of gold sparks wherever a button or link is tapped. Returns a stop function. */
export function startSparkles(target: Document = document): () => void {
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const onDown = (e: Event) => {
    const { clientX: x, clientY: y } = e as PointerEvent;
    if (reduced || !(e.target as Element).closest?.(TARGETS)) return;
    for (let i = 0; i < COUNT; i++) {
      const s = target.createElement('span');
      s.className = 'sparkle';
      s.textContent = '✦';
      const a = (i / COUNT) * 2 * Math.PI;
      s.style.cssText = `left:${x}px;top:${y}px;--dx:${Math.cos(a) * 28}px;--dy:${Math.sin(a) * 28}px`;
      target.body.append(s);
      setTimeout(() => s.remove(), LIFE_MS);
    }
  };
  target.addEventListener('pointerdown', onDown, { passive: true });
  return () => target.removeEventListener('pointerdown', onDown);
}
