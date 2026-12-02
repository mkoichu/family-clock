import { describe, expect, it } from 'vitest';
import { fromPlaywright, fromVitest, render } from './render.mjs';

const meta = { startedAt: '2026-12-03T10:00:00Z', durationMs: 65_000, gitSha: 'abc1234', gitBranch: 'main' };
const t = (title, status, extra = {}) => ({ file: 'a.test.ts', title, status, durationMs: 5, ...extra });

describe('render', () => {
  it('shows PASSED and the counts when everything passes', () => {
    const html = render(
      [{ name: 'unit', tests: [t('one', 'passed'), t('two', 'passed'), t('three', 'skipped')] }],
      meta,
    );
    expect(html).toContain('PASSED');
    expect(html).not.toContain('FAILED');
    expect(html).toMatch(/data-count="passed">2</);
    expect(html).toMatch(/data-count="skipped">1</);
    expect(html).toMatch(/data-count="failed">0</);
  });

  it('shows FAILED and lists failures before the suites, with escaped error text', () => {
    const html = render(
      [
        {
          name: 'unit',
          tests: [t('ok', 'passed'), t('boom', 'failed', { error: '<script>alert(1)</script>' })],
        },
      ],
      meta,
    );
    expect(html).toContain('FAILED');
    expect(html).not.toContain('<script>alert(1)');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html.indexOf('id="failures"')).toBeGreaterThan(-1);
    expect(html.indexOf('id="failures"')).toBeLessThan(html.indexOf('id="suites"'));
  });

  it('treats a suite that produced no results as a failure', () => {
    const html = render([{ name: 'e2e', tests: [], crashed: 'no report' }], meta);
    expect(html).toContain('FAILED');
    expect(html).toContain('no report');
  });

  it('is self-contained: no external resources', () => {
    const html = render([{ name: 'unit', tests: [t('ok', 'passed')] }], meta);
    expect(html).not.toMatch(/\bsrc=/);
    expect(html).not.toMatch(/href="?https?:/);
  });
});

describe('parsers', () => {
  it('reads vitest JSON', () => {
    const json = {
      testResults: [
        {
          name: '/repo/x.test.ts',
          assertionResults: [
            { fullName: 'a b', title: 'b', status: 'passed', duration: 3 },
            { fullName: 'a c', title: 'c', status: 'failed', duration: 4, failureMessages: ['bad'] },
            { fullName: 'a d', title: 'd', status: 'pending' },
          ],
        },
      ],
    };
    expect(fromVitest(json, '/repo')).toEqual([
      { file: 'x.test.ts', title: 'a b', status: 'passed', durationMs: 3 },
      { file: 'x.test.ts', title: 'a c', status: 'failed', durationMs: 4, error: 'bad' },
      { file: 'x.test.ts', title: 'a d', status: 'skipped', durationMs: 0 },
    ]);
  });

  it('reads nested playwright JSON with one row per project', () => {
    const json = {
      suites: [
        {
          title: 'auth.spec.ts',
          file: 'auth.spec.ts',
          specs: [],
          suites: [
            {
              title: 'login',
              file: 'auth.spec.ts',
              specs: [
                {
                  title: 'works',
                  tests: [
                    { projectName: 'desktop', status: 'expected', results: [{ duration: 10 }] },
                    {
                      projectName: 'mobile',
                      status: 'unexpected',
                      results: [{ duration: 20, error: { message: 'nope' } }],
                    },
                    { projectName: 'mobile', status: 'skipped', results: [] },
                  ],
                },
              ],
            },
          ],
        },
      ],
    };
    expect(fromPlaywright(json)).toEqual([
      { file: 'auth.spec.ts', title: '[desktop] login › works', status: 'passed', durationMs: 10 },
      {
        file: 'auth.spec.ts',
        title: '[mobile] login › works',
        status: 'failed',
        durationMs: 20,
        error: 'nope',
      },
      { file: 'auth.spec.ts', title: '[mobile] login › works', status: 'skipped', durationMs: 0 },
    ]);
  });
});
