import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

const ADMIN = 'michaelkoichu@gmail.com';
const GRANDMA = 'lkoichu@gmail.com';

let env: RulesTestEnvironment;
const as = (email: string, verified = true) =>
  env.authenticatedContext(email, { email, email_verified: verified }).database();

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-family-clock',
    database: { rules: readFileSync('database.rules.json', 'utf8') },
  });
});
afterAll(() => env.cleanup());

beforeEach(async () => {
  await env.clearDatabase();
  await env.withSecurityRulesDisabled(async (ctx) => {
    await ctx
      .database()
      .ref()
      .set({
        locations: { m1: { lat: 32, lng: 34, tst: 1 } },
        placeInfo: { m1: { lat: 32, lng: 34, city: 'Тель-Авив', at: 1 } },
        viewerMirror: { 'lkoichu@gmail,com': true, 'first,middle,last@gmail,com': true },
      });
  });
});

describe('locations', () => {
  it('mirrored viewer reads locations', async () => {
    await assertSucceeds(as(GRANDMA).ref('locations').get());
  });

  it('admin without a mirror entry sees only when each position was last sent, never where', async () => {
    await assertFails(as(ADMIN).ref('locations').get());
    await assertFails(as(ADMIN).ref('locations/m1').get());
    await assertFails(as(ADMIN).ref('locations/m1/lat').get());
    await assertSucceeds(as(ADMIN).ref('locations/m1/tst').get());
    await assertFails(as(ADMIN, false).ref('locations/m1/tst').get());
    await assertFails(as(GRANDMA, false).ref('locations/m1/tst').get());
    await assertFails(as('stranger@gmail.com').ref('locations/m1/tst').get());
  });

  it('admin with a mirror entry reads locations like any viewer', async () => {
    await env.withSecurityRulesDisabled((ctx) =>
      ctx.database().ref('viewerMirror/michaelkoichu@gmail,com').set(true),
    );
    await assertSucceeds(as(ADMIN).ref('locations').get());
    await assertSucceeds(as(ADMIN).ref('placeInfo').get());
  });

  it('stranger and unverified viewer cannot read', async () => {
    await assertFails(as('stranger@gmail.com').ref('locations').get());
    await assertFails(as(GRANDMA, false).ref('locations').get());
    await assertFails(env.unauthenticatedContext().database().ref('locations').get());
  });

  it('every dot is mapped: an email with several dots reads (matches mirrorKey)', async () => {
    await assertSucceeds(as('first.middle.last@gmail.com').ref('locations').get());
  });

  it('a dotted look-alike email does not match the mirror key', async () => {
    // 'lkoichu@gmail,com' mirror must not be matched by e.g. 'lkoichu@gmailxcom'.
    await assertFails(as('lkoichu@gmailxcom').ref('locations').get());
  });

  it('no client can write locations', async () => {
    await assertFails(as(ADMIN).ref('locations/m1').set({ lat: 0, lng: 0, tst: 2 }));
    await assertFails(as(GRANDMA).ref('locations/m1').set({ lat: 0, lng: 0, tst: 2 }));
  });
});

describe('viewerMirror', () => {
  it('is not readable or writable by clients', async () => {
    await assertFails(as(ADMIN).ref('viewerMirror').get());
    await assertFails(as(GRANDMA).ref('viewerMirror/x').set(true));
  });
});

describe('placeInfo', () => {
  it('viewers read it; strangers and signed-out users cannot', async () => {
    await assertSucceeds(as(GRANDMA).ref('placeInfo').get());
    await assertFails(as(ADMIN).ref('placeInfo').get()); // not on the viewers list
    await assertFails(as(ADMIN).ref('placeInfo/m1').get());
    await assertFails(as('stranger@gmail.com').ref('placeInfo').get());
    await assertFails(env.unauthenticatedContext().database().ref('placeInfo').get());
  });

  it('no client can write it', async () => {
    await assertFails(as(ADMIN).ref('placeInfo/m1').set({ lat: 0, lng: 0, at: 2 }));
    await assertFails(as(GRANDMA).ref('placeInfo/m1').remove());
  });
});
