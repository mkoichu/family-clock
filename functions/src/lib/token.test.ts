import { describe, expect, it } from 'vitest';
import { hashToken, newToken, tokenMatches } from './token';

describe('token', () => {
  it('newToken is 43 base64url chars and unique', () => {
    const a = newToken();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(newToken()).not.toBe(a);
  });

  it('hashToken is 64-char hex sha256 and deterministic', () => {
    expect(hashToken('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('tokenMatches round-trips', () => {
    const t = newToken();
    expect(tokenMatches(t, hashToken(t))).toBe(true);
  });

  it('tokenMatches is false for a different token', () => {
    expect(tokenMatches(newToken(), hashToken(newToken()))).toBe(false);
  });

  it('tokenMatches is false (no throw) for a malformed hash of a different length', () => {
    expect(tokenMatches('x', 'abc')).toBe(false);
  });
});
