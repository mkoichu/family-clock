import { describe, expect, it } from 'vitest';
import { matchPlace } from './places';
import type { Place } from './types';

const cafe: Place = { id: 'cafe', name: 'Cafe', icon: '☕', lat: 32.0, lng: 34.8 };
const park: Place = { id: 'park', name: 'Park', icon: '🌳', lat: 32.0015, lng: 34.8, radiusM: 30 };

describe('matchPlace', () => {
  it('returns null with no places', () => {
    expect(matchPlace({ lat: 32, lng: 34.8 }, [], 200)).toBeNull();
  });

  it('returns the place within the family radius', () => {
    expect(matchPlace({ lat: 32.0005, lng: 34.8 }, [cafe], 200)?.id).toBe('cafe');
    expect(matchPlace({ lat: 32.0005, lng: 34.8 }, [cafe], 50)).toBeNull();
  });

  it('ignores a radius saved on the place itself', () => {
    expect(matchPlace({ lat: 32.0012, lng: 34.8 }, [park], 200)?.id).toBe('park'); // 33 m > its old 30 m
  });

  it("a place's own radius overrides the family radius, larger or smaller", () => {
    const at = { lat: 32.0005, lng: 34.8 }; // ≈ 56 m from cafe
    expect(matchPlace(at, [{ ...cafe, customRadiusM: 100 }], 50)?.id).toBe('cafe');
    expect(matchPlace(at, [{ ...cafe, customRadiusM: 50 }], 200)).toBeNull();
  });

  it('returns null when outside the radius of every place', () => {
    expect(matchPlace({ lat: 32.01, lng: 34.8 }, [cafe, park], 200)).toBeNull();
  });

  it('nearest of two overlapping places wins', () => {
    // 0.0012° ≈ 133 m north of cafe, ≈ 33 m south of park: inside both.
    expect(matchPlace({ lat: 32.0012, lng: 34.8 }, [cafe, park], 200)?.id).toBe('park');
    expect(matchPlace({ lat: 32.0003, lng: 34.8 }, [park, cafe], 200)?.id).toBe('cafe');
  });
});
