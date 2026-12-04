import { afterAll, describe, expect, it } from 'vitest';
import { client, closeAll, GRANDMA } from './helpers';

afterAll(closeAll);

const ADMIN = 'michaelkoichu@gmail.com';
const call = async (email?: string, verified = true) =>
  (
    await (
      await client(email, verified)
    ).call<object, { days: number; usage: Record<string, unknown> }>('usage')({})
  ).data;

describe('usage (the Expenses tab)', () => {
  it('only the admin may read it: not a viewer, a stranger or a signed-out caller', async () => {
    for (const email of [GRANDMA, 'stranger@gmail.com', undefined])
      await expect(call(email)).rejects.toMatchObject({ code: 'functions/permission-denied' });
  });

  it('answers the admin with 30 days and every metered line, null where it cannot be read', async () => {
    const r = await call(ADMIN);
    expect(r.days).toBe(30);
    expect(Object.keys(r.usage)).toEqual(expect.arrayContaining(['fn_requests', 'fs_reads', 'maps_loads']));
    for (const v of Object.values(r.usage))
      expect(v === null || (Array.isArray(v) && v.length === 30)).toBe(true);
  });
});
