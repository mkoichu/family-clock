import { afterEach, describe, expect, it } from 'vitest';
import i18n, { relativeTime } from './index';

const NOW = 1_800_000_000_000;
afterEach(() => i18n.changeLanguage('ru'));

describe('relativeTime', () => {
  it('"только что" under a minute', () => expect(relativeTime(NOW - 20_000, NOW)).toBe('только что'));
  it('minutes in Russian', () => expect(relativeTime(NOW - 5 * 60_000, NOW)).toBe('5 минут назад'));
  it('hours in English', async () => {
    await i18n.changeLanguage('en');
    expect(relativeTime(NOW - 3 * 3_600_000, NOW)).toBe('3 hours ago');
  });
  it('days after 48 hours', async () => {
    await i18n.changeLanguage('en');
    expect(relativeTime(NOW - 72 * 3_600_000, NOW)).toBe('3 days ago');
  });
});
