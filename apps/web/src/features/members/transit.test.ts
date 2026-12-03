import { describe, expect, it } from 'vitest';
import { compass, inTransit } from './transit';

describe('transit', () => {
  it('on the road from 30 km/h; walking, cycling slowly or no speed is not', () => {
    expect(inTransit({ lat: 0, lng: 0, tst: 1, vel: 30 })).toBe(true);
    expect(inTransit({ lat: 0, lng: 0, tst: 1, vel: 29 })).toBe(false);
    expect(inTransit({ lat: 0, lng: 0, tst: 1 })).toBe(false);
  });

  it('heading to one of 8 compass points', () => {
    expect([0, 22, 23, 90, 135, 180, 225, 270, 315, 338, 360].map(compass)).toEqual([
      'N',
      'N',
      'NE',
      'E',
      'SE',
      'S',
      'SW',
      'W',
      'NW',
      'N',
      'N',
    ]);
    expect(compass(undefined)).toBeUndefined();
  });
});
