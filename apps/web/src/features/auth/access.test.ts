import { describe, expect, it, vi } from 'vitest';
import { checkAccess } from './access';

const user = (email: string, emailVerified = true) => ({ email, emailVerified });
const noSleep = () => Promise.resolve();
const err = (code: string) => Object.assign(new Error(code), { code });

describe('checkAccess', () => {
  it('admin is in without a lookup', async () => {
    const read = vi.fn();
    expect(await checkAccess(user('MichaelKoichu@gmail.com'), read, noSleep)).toBe(true);
    expect(read).not.toHaveBeenCalled();
  });

  it('unverified email is refused', async () => {
    expect(await checkAccess(user('lkoichu@gmail.com', false), async () => true, noSleep)).toBe(false);
  });

  it('allowlisted viewer is in, others are out', async () => {
    expect(
      await checkAccess(user('lkoichu@gmail.com'), async (e) => e === 'lkoichu@gmail.com', noSleep),
    ).toBe(true);
    expect(await checkAccess(user('x@gmail.com'), async () => false, noSleep)).toBe(false);
  });

  it('permission-denied means no access', async () => {
    const read = async () => {
      throw err('permission-denied');
    };
    expect(await checkAccess(user('x@gmail.com'), read, noSleep)).toBe(false);
  });

  it('retries while offline instead of locking grandma out', async () => {
    let calls = 0;
    const read = async () => {
      if (++calls < 3) throw err('unavailable');
      return true;
    };
    const sleep = vi.fn((_ms: number) => noSleep());
    expect(await checkAccess(user('lkoichu@gmail.com'), read, sleep)).toBe(true);
    expect(calls).toBe(3);
    expect(sleep.mock.calls.map(([ms]) => ms)).toEqual([1000, 2000]);
  });

  it('stops retrying (null) once the caller no longer cares', async () => {
    const read = async () => {
      throw err('unavailable');
    };
    let live = 2;
    expect(await checkAccess(user('lkoichu@gmail.com'), read, noSleep, () => live-- > 0)).toBeNull();
  });
});
