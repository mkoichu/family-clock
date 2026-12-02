#!/usr/bin/env node
/**
 * One-command regression run: every suite (unit+component, emulators, e2e), then one HTML report.
 * Keeps going after a failing suite so the report shows everything; exits non-zero if anything failed.
 */
import { spawnSync, execSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fromPlaywright, fromVitest, render } from './render.mjs';

const root = resolve(import.meta.dirname, '../..');
const raw = join(root, 'reports/raw');
const json = (name) => `--reporter=default --reporter=json --outputFile.json=reports/raw/${name}.json`;
const emulators = (cmd) => `firebase emulators:exec --only auth,firestore,database,functions "${cmd}"`;

const SUITES = [
  {
    name: 'Unit & components',
    cmd: `npx vitest run --project shared --project scripts --project functions --project web ${json('unit')}`,
    file: 'unit.json',
    parse: (j) => fromVitest(j, root),
  },
  {
    name: 'Security rules & Cloud Functions (emulators)',
    cmd: `node scripts/ensure-emulator-secrets.mjs && npm run build -w functions && ${emulators(`vitest run --project emulators ${json('emulators')}`)}`,
    file: 'emulators.json',
    parse: (j) => fromVitest(j, root),
  },
  {
    name: 'End-to-end (desktop + mobile browsers)',
    cmd: 'npm run e2e',
    file: 'e2e.json',
    parse: fromPlaywright,
  },
];

const git = (args) => {
  try {
    return execSync(`git ${args}`, { cwd: root }).toString().trim();
  } catch {
    return 'unknown';
  }
};

const started = new Date();
rmSync(raw, { recursive: true, force: true }); // never report a previous run's results
mkdirSync(raw, { recursive: true });

const results = SUITES.map((s) => {
  console.log(`\n▶ ${s.name}\n`);
  const { status } = spawnSync(s.cmd, { cwd: root, shell: true, stdio: 'inherit' });
  const path = join(raw, s.file);
  if (!existsSync(path))
    return { name: s.name, tests: [], crashed: `No results written (exit code ${status}).` };
  const tests = s.parse(JSON.parse(readFileSync(path, 'utf8')));
  // A non-zero exit with no failed test means setup/teardown broke (build, emulator, hook): still a failure.
  const crashed =
    status !== 0 && !tests.some((t) => t.status === 'failed') ? `Exited with code ${status}.` : undefined;
  return { name: s.name, tests, ...(crashed && { crashed }) };
});

const html = render(results, {
  startedAt: started.toISOString(),
  durationMs: Date.now() - started.getTime(),
  gitSha: git('rev-parse --short HEAD'),
  gitBranch: git('rev-parse --abbrev-ref HEAD'),
});
const p2 = (n) => String(n).padStart(2, '0'); // local time, matching the report header
const stamp = `${started.getFullYear()}${p2(started.getMonth() + 1)}${p2(started.getDate())}-${p2(started.getHours())}${p2(started.getMinutes())}${p2(started.getSeconds())}`;
const out = join(root, `reports/regression-${stamp}.html`);
writeFileSync(out, html);
writeFileSync(join(root, 'reports/latest.html'), html);

const failed = results.some(
  (r) => r.crashed || r.tests.length === 0 || r.tests.some((t) => t.status === 'failed'),
);
console.log(`\n${failed ? '✘ REGRESSION FAILED' : '✔ REGRESSION PASSED'} · report: ${out}`);
process.exit(failed ? 1 : 0);
