export const FAN_STEP_DEG = 6;

/** Spreads hands that point at the same slot by ±FAN_STEP_DEG so none hides another. Keeps order. */
export function fanOut<T extends { angle: number }>(hands: T[]): T[] {
  const groups = new Map<number, number[]>();
  hands.forEach((h, i) => groups.set(h.angle, [...(groups.get(h.angle) ?? []), i]));
  const out = [...hands];
  for (const [angle, idx] of groups) {
    idx.forEach((handIndex, k) => {
      out[handIndex] = { ...hands[handIndex]!, angle: angle + (k - (idx.length - 1) / 2) * FAN_STEP_DEG };
    });
  }
  return out;
}
