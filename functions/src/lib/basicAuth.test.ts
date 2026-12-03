import { describe, expect, it } from 'vitest';
import { parseBasicAuth } from './basicAuth';

const b64 = (s: string) => Buffer.from(s, 'utf8').toString('base64');

describe('parseBasicAuth', () => {
  it('parses user and pass', () => {
    expect(parseBasicAuth(`Basic ${b64('m1:tok:en')}`)).toEqual({ user: 'm1', pass: 'tok:en' });
  });

  it('accepts lowercase scheme', () => {
    expect(parseBasicAuth(`basic ${b64('a:b')}`)).toEqual({ user: 'a', pass: 'b' });
  });

  it('returns null for missing header, other scheme, missing colon, empty parts', () => {
    expect(parseBasicAuth(undefined)).toBeNull();
    expect(parseBasicAuth('Bearer abc')).toBeNull();
    expect(parseBasicAuth(`Basic ${b64('nocolon')}`)).toBeNull();
    expect(parseBasicAuth(`Basic ${b64(':pass')}`)).toBeNull();
    expect(parseBasicAuth(`Basic ${b64('user:')}`)).toBeNull();
    expect(parseBasicAuth('Basic %%%')).toBeNull();
  });
});
