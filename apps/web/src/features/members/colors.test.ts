import { describe, expect, it } from 'vitest';
import { MEMBER_COLORS, memberColor } from './colors';

describe('memberColor', () => {
  it('uses the chosen color', () => {
    expect(memberColor({ id: 'a', color: '#123456' })).toBe('#123456');
  });

  it('without a choice, gives each member a stable palette color', () => {
    const c = memberColor({ id: 'abc' });
    expect(MEMBER_COLORS.map((p) => p.hex)).toContain(c);
    expect(memberColor({ id: 'abc' })).toBe(c);
  });

  it('spreads different members over the palette', () => {
    const ids = Array.from({ length: 30 }, (_, i) => `member-${i}`);
    expect(new Set(ids.map((id) => memberColor({ id }))).size).toBeGreaterThan(5);
  });
});
