import { describe, expect, it } from 'vitest';
import { fanOut, FAN_STEP_DEG } from './hands';

describe('fanOut', () => {
  it('leaves a single hand on its slot angle', () => {
    expect(fanOut([{ id: 'a', angle: 60 }])).toEqual([{ id: 'a', angle: 60 }]);
  });

  it('spreads three hands on the same slot ±6° around it, all distinct', () => {
    const out = fanOut([
      { id: 'a', angle: 60 },
      { id: 'b', angle: 60 },
      { id: 'c', angle: 60 },
    ]);
    expect(FAN_STEP_DEG).toBe(6);
    expect(out.map((h) => h.angle)).toEqual([54, 60, 66]);
  });

  it('fans each slot independently and keeps input order', () => {
    const out = fanOut([
      { id: 'a', angle: 0 },
      { id: 'b', angle: 120 },
      { id: 'c', angle: 0 },
    ]);
    expect(out).toEqual([
      { id: 'a', angle: -3 },
      { id: 'b', angle: 120 },
      { id: 'c', angle: 3 },
    ]);
  });
});
