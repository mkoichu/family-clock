/**
 * Turns test-runner JSON into one self-contained HTML regression report (inline CSS + SVG, no network).
 * SuiteResult = { name, tests: { file, title, status: 'passed'|'failed'|'skipped', durationMs, error? }[], crashed? }
 */
import { relative } from 'node:path';

const VITEST_STATUS = { passed: 'passed', failed: 'failed' };

/** Vitest `--reporter=json` (jest-compatible) → tests. */
export function fromVitest(json, root) {
  return (json.testResults ?? []).flatMap((file) =>
    file.assertionResults.map((a) => ({
      file: relative(root, file.name),
      title: a.fullName ?? a.title,
      status: VITEST_STATUS[a.status] ?? 'skipped',
      durationMs: Math.round(a.duration ?? 0),
      ...(a.failureMessages?.length ? { error: a.failureMessages.join('\n') } : {}),
    })),
  );
}

/** Playwright `json` reporter → tests, one per (spec, project). */
export function fromPlaywright(json) {
  const out = [];
  const walk = (suite, path) => {
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests) {
        const last = test.results.at(-1);
        const status =
          test.status === 'skipped'
            ? 'skipped'
            : test.status === 'expected' || test.status === 'flaky'
              ? 'passed'
              : 'failed';
        out.push({
          file: spec.file ?? suite.file,
          title: `[${test.projectName}] ${[...path, spec.title].join(' › ')}`,
          status,
          durationMs: Math.round(last?.duration ?? 0),
          ...(status === 'failed' && last?.error?.message ? { error: last.error.message } : {}),
        });
      }
    }
    for (const child of suite.suites ?? []) walk(child, [...path, child.title]);
  };
  // Top-level suites are files; their title is the file name, so it is not repeated in the test title.
  for (const file of json.suites ?? []) walk(file, []);
  return out;
}

const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
// eslint-disable-next-line no-control-regex
const stripAnsi = (s) => s.replace(/\u001b\[[0-9;]*m/g, '');
const secs = (ms) => (ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${ms} ms`);
const ICON = { passed: '✔', failed: '✘', skipped: '○' };

function count(tests) {
  const c = { passed: 0, failed: 0, skipped: 0 };
  for (const t of tests) c[t.status]++;
  return c;
}

function donut({ passed, failed, skipped }) {
  const total = passed + failed + skipped || 1;
  const r = 70;
  const len = 2 * Math.PI * r;
  let offset = 0;
  const arcs = [
    ['#2f9e5b', passed],
    ['#c2413b', failed],
    ['#9a8f74', skipped],
  ]
    .filter(([, n]) => n > 0)
    .map(([color, n]) => {
      const dash = (n / total) * len;
      const arc = `<circle r="${r}" cx="90" cy="90" fill="none" stroke="${color}" stroke-width="26" stroke-dasharray="${dash} ${len - dash}" stroke-dashoffset="${-offset}" transform="rotate(-90 90 90)"/>`;
      offset += dash;
      return arc;
    })
    .join('');
  const pct = Math.round((passed / Math.max(passed + failed, 1)) * 100);
  return `<svg class="donut" viewBox="0 0 180 180" role="img" aria-label="${pct}% passed">
<circle r="${r}" cx="90" cy="90" fill="none" stroke="#2a3a5e" stroke-width="26"/>${arcs}
<text x="90" y="86" text-anchor="middle" class="pct">${pct}%</text><text x="90" y="112" text-anchor="middle" class="pct-label">passed</text></svg>`;
}

const row = (t) =>
  `<tr class="${t.status}"><td class="st">${ICON[t.status]}</td><td>${esc(t.title)}<div class="file">${esc(t.file)}</div></td><td class="num">${secs(t.durationMs)}</td></tr>`;

export function render(results, meta) {
  const all = results.flatMap((s) => s.tests);
  const c = count(all);
  const crashed = results.filter((s) => s.crashed || s.tests.length === 0);
  const ok = c.failed === 0 && crashed.length === 0;
  const failures = results.flatMap((s) =>
    s.tests.filter((t) => t.status === 'failed').map((t) => ({ suite: s.name, ...t })),
  );
  const slowest = [...all].sort((a, b) => b.durationMs - a.durationMs).slice(0, 10);

  const failureBlock =
    failures.length + crashed.length === 0
      ? ''
      : `<section id="failures" class="card bad"><h2>✘ What failed</h2>
${crashed.map((s) => `<div class="fail"><h3>${esc(s.name)}: suite did not run</h3><pre>${esc(s.crashed ?? 'no tests reported')}</pre></div>`).join('')}
${failures.map((f) => `<div class="fail"><h3>${esc(f.suite)} · ${esc(f.title)}</h3><div class="file">${esc(f.file)}</div><pre>${esc(stripAnsi(f.error ?? 'no message'))}</pre></div>`).join('')}
</section>`;

  const suites = results
    .map((s) => {
      const sc = count(s.tests);
      const bad = sc.failed > 0 || s.crashed || s.tests.length === 0;
      const ms = s.tests.reduce((n, t) => n + t.durationMs, 0);
      const sorted = [...s.tests].sort(
        (a, b) => (a.status === 'failed' ? -1 : 0) - (b.status === 'failed' ? -1 : 0),
      );
      return `<details class="card suite ${bad ? 'bad' : 'good'}"${bad ? ' open' : ''}>
<summary><span class="badge-sm">${bad ? '✘' : '✔'}</span><strong>${esc(s.name)}</strong>
<span class="meta">${sc.passed} passed · ${sc.failed} failed · ${sc.skipped} skipped · ${secs(ms)}</span></summary>
<table>${sorted.map(row).join('')}</table></details>`;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Family Clock regression · ${ok ? 'PASSED' : 'FAILED'}</title>
<style>
:root{--navy:#14213d;--navy2:#1b2a4a;--gold:#c9a227;--parch:#fbf6e9;--ink:#1b2a4a;--ok:#2f9e5b;--bad:#c2413b;--mute:#7d7460}
*{box-sizing:border-box}body{margin:0;font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;background:var(--parch);color:var(--ink)}
header{background:radial-gradient(circle at 20% 0,#2a3a6e,var(--navy) 70%);color:#f7e08a;padding:32px 24px;border-bottom:4px solid var(--gold)}
.wrap{max-width:1100px;margin:0 auto}.top{display:flex;gap:32px;align-items:center;flex-wrap:wrap}
h1{font-family:Georgia,"Times New Roman",serif;margin:0 0 8px;font-size:34px;letter-spacing:.5px}
.badge{display:inline-block;font-weight:800;font-size:28px;padding:8px 22px;border-radius:999px;color:#fff;border:3px solid var(--gold)}
.badge.ok{background:var(--ok)}.badge.fail{background:var(--bad)}
.counts{display:flex;gap:12px;margin-top:16px;flex-wrap:wrap}.counts div{background:rgba(255,255,255,.08);border:1px solid rgba(201,162,39,.5);border-radius:12px;padding:8px 16px;min-width:96px}
.counts b{display:block;font-size:26px;color:#fff}.info{color:#d9cfae;font-size:14px;margin-top:12px}
.donut{width:180px;height:180px}.pct{fill:#fff;font:800 34px system-ui}.pct-label{fill:#d9cfae;font:14px system-ui}
main{padding:24px}.card{background:#fff;border:1px solid #e3d6ad;border-radius:14px;padding:16px 20px;margin:0 0 16px;box-shadow:0 2px 6px rgba(20,33,61,.08)}
.card.bad{border-left:6px solid var(--bad)}.card.good{border-left:6px solid var(--ok)}
h2{font-family:Georgia,serif;margin:0 0 12px}summary{cursor:pointer;display:flex;gap:12px;align-items:baseline;flex-wrap:wrap;font-size:18px}
.meta{color:var(--mute);font-size:14px}.badge-sm{font-weight:800}.good .badge-sm{color:var(--ok)}.bad .badge-sm{color:var(--bad)}
table{width:100%;border-collapse:collapse;margin-top:12px;font-size:14px}td{padding:6px 8px;border-top:1px solid #f0e8cf;vertical-align:top}
td.st{width:28px;font-weight:800}tr.passed td.st{color:var(--ok)}tr.failed td.st{color:var(--bad)}tr.skipped{color:var(--mute)}tr.failed{background:#fdf0ef}
td.num{text-align:right;white-space:nowrap;color:var(--mute)}.file{color:var(--mute);font-size:12px;font-family:ui-monospace,monospace}
.fail{margin-bottom:16px}.fail h3{margin:0;font-size:16px}pre{background:var(--navy);color:#f3e9c6;padding:12px;border-radius:8px;overflow:auto;font-size:13px;white-space:pre-wrap}
footer{text-align:center;color:var(--mute);font-size:13px;padding:16px}
</style></head><body>
<header><div class="wrap top">${donut(c)}<div>
<h1>🕰️ Family Clock · Regression report</h1>
<span class="badge ${ok ? 'ok' : 'fail'}">${ok ? '✔ PASSED' : '✘ FAILED'}</span>
<div class="counts"><div>Total<b data-count="total">${all.length}</b></div><div>Passed<b data-count="passed">${c.passed}</b></div><div>Failed<b data-count="failed">${c.failed}</b></div><div>Skipped<b data-count="skipped">${c.skipped}</b></div></div>
<div class="info">${esc(new Date(meta.startedAt).toLocaleString('en-GB'))} · ${secs(meta.durationMs)} · ${esc(meta.gitBranch)} @ ${esc(meta.gitSha)}</div>
</div></div></header>
<main class="wrap">
${failureBlock}
<section id="suites"><h2>Suites</h2>
${suites}
</section>
<section class="card"><h2>🐢 Slowest tests</h2><table>${slowest.map(row).join('')}</table></section>
</main>
<footer>Generated by npm run regression</footer>
</body></html>
`;
}
