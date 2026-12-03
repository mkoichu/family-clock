import { describe, expect, it } from 'vitest';
import { buildOwnTracksConfig, ownTracksDeepLink } from './owntracksConfig';

const args = {
  ingestUrl: 'https://fc.web.app/api/owntracks',
  memberId: 'm1',
  token: 'T'.repeat(43),
  name: 'Аня Койху',
};

describe('OwnTracks config', () => {
  it('builds an HTTP-mode config with credentials and precise tracking', () => {
    expect(buildOwnTracksConfig(args)).toMatchObject({
      _type: 'configuration',
      mode: 3,
      url: 'https://fc.web.app/api/owntracks',
      auth: true,
      username: 'm1',
      password: 'T'.repeat(43),
      deviceId: 'phone',
      tid: 'АК',
      monitoring: 2,
      locatorDisplacement: 50,
      locatorInterval: 60,
      moveModeLocatorInterval: 60,
    });
  });

  it('deep link decodes back to the same config (UTF-8 safe)', () => {
    const link = ownTracksDeepLink(buildOwnTracksConfig(args));
    expect(link.startsWith('owntracks:///config?inline=')).toBe(true);
    const b64 = decodeURIComponent(link.slice('owntracks:///config?inline='.length));
    const json = new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
    expect(JSON.parse(json)).toMatchObject({ mode: 3, username: 'm1', tid: 'АК' });
  });
});
