import { readFileSync } from 'node:fs';
import { ADMIN_EMAIL, FUNCTIONS_REGION, MAX_MEMBER_PLACES } from '@family-clock/shared';
import { describe, expect, it } from 'vitest';

const root = new URL('../../', import.meta.url);
const read = (file: string) => readFileSync(new URL(file, root), 'utf8');

describe('repo config agrees with the code', () => {
  it('both rule files name the same admin as ADMIN_EMAIL', () => {
    expect(read('firestore.rules')).toContain(`return '${ADMIN_EMAIL}';`);
    const rtdb = JSON.parse(read('database.rules.json')) as {
      rules: { locations: { $memberId: { tst: { '.read': string } } } };
    };
    // The admin's only own grant: when each position was sent. Where needs the viewers list like anyone.
    expect(rtdb.rules.locations.$memberId.tst['.read']).toContain(`auth.token.email == '${ADMIN_EMAIL}'`);
    expect(read('database.rules.json').split(ADMIN_EMAIL)).toHaveLength(2);
  });

  it("the rules' own-places limit is MAX_MEMBER_PLACES", () =>
    expect(read('firestore.rules')).toContain(`d.places is list && d.places.size() <= ${MAX_MEMBER_PLACES}`));

  const hosting = (
    JSON.parse(read('firebase.json')) as {
      hosting: {
        rewrites: { source: string; function?: { functionId: string; region: string } }[];
        headers: { source: string; headers: { key: string; value: string }[] }[];
      };
    }
  ).hosting;

  it('Hosting sends /api/owntracks to the owntracks function in FUNCTIONS_REGION', () =>
    expect(hosting.rewrites[0]).toEqual({
      source: '/api/owntracks',
      function: { functionId: 'owntracks', region: FUNCTIONS_REGION },
    }));

  it('Hosting sends safety headers, never caches the app shell, and caches hashed assets for good', () => {
    const header = (source: string, key: string) =>
      hosting.headers.find((h) => h.source === source)?.headers.find((x) => x.key === key)?.value;
    expect(header('**', 'X-Content-Type-Options')).toBe('nosniff');
    expect(header('**', 'X-Frame-Options')).toBe('SAMEORIGIN');
    for (const page of ['/', '/index.html', '**/!(*.*)', '/sw.js'])
      expect(header(page, 'Cache-Control')).toBe('no-cache');
    expect(header('/assets/**', 'Cache-Control')).toContain('immutable');
  });
});
