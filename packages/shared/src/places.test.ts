import { describe, expect, it } from 'vitest';
import { matchPlace } from './places';
import type { Place } from './types';

const cafe: Place = { id: 'cafe', name: 'Cafe', icon: '☕', lat: 32.0, lng: 34.8, radiusM: 200 };
const park: Place = { id: 'park', name: 'Park', icon: '🌳', lat: 32.0015, lng: 34.8, radiusM: 300 };

describe('matchPlace', () => {
  it('returns null with no places', () => {
    expect(matchPlace({ lat: 32, lng: 34.8 }, [])).toBeNull();
  });

  it('returns the place whose radius contains the point', () => {
    expect(matchPlace({ lat: 32.0005, lng: 34.8 }, [cafe])?.id).toBe('cafe');
  });

  it('returns null when outside every radius', () => {
    expect(matchPlace({ lat: 32.01, lng: 34.8 }, [cafe, park])).toBeNull();
  });

  it('nearest of two overlapping places wins', () => {
    // 0.0012° ≈ 133 m north of cafe, ≈ 33 m south of park: inside both.
    expect(matchPlace({ lat: 32.0012, lng: 34.8 }, [cafe, park])?.id).toBe('park');
    expect(matchPlace({ lat: 32.0003, lng: 34.8 }, [park, cafe])?.id).toBe('cafe');
  });
});
