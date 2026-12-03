export const APP_STORE_URL = 'https://apps.apple.com/app/owntracks/id692424691';
export const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=org.owntracks.android';

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('')
    .padEnd(2, name[1] ?? 'x')
    .slice(0, 2);

/**
 * OwnTracks remote configuration: HTTP mode posting to our ingest with the member's credentials,
 * "move" monitoring for precise tracking.
 * shortcut: field names per the OwnTracks docs; verify on real iOS and Android (Task 17).
 */
export function buildOwnTracksConfig(a: {
  ingestUrl: string;
  memberId: string;
  token: string;
  name: string;
}) {
  return {
    _type: 'configuration',
    mode: 3,
    url: a.ingestUrl,
    auth: true,
    username: a.memberId,
    password: a.token,
    deviceId: 'phone',
    tid: initials(a.name),
    monitoring: 2,
    locatorDisplacement: 50,
    locatorInterval: 60,
    // Android's move mode otherwise reports every few seconds: drains the battery and the free quota.
    moveModeLocatorInterval: 60,
    pubRetain: false,
  };
}

/** Standard base64 of UTF-8 JSON, URI-encoded: what both the iOS and Android apps decode. */
export function ownTracksDeepLink(config: object): string {
  const bytes = new TextEncoder().encode(JSON.stringify(config));
  const b64 = btoa(String.fromCharCode(...bytes));
  return `owntracks:///config?inline=${encodeURIComponent(b64)}`;
}
