#!/usr/bin/env node
// Publishes docs/stack-and-architecture.html to Firestore adminDocs/architecture, where the rules let
// only the admin read it (Hosting and the JS bundle are public). Uses your gcloud login, like cost-metrics.
// Usage: node scripts/publish-architecture.mjs [projectId]
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const project = process.argv[2] ?? 'family-clock-71a68';
const html = readFileSync(new URL('../docs/stack-and-architecture.html', import.meta.url), 'utf8');
if (Buffer.byteLength(html) > 1_000_000) throw new Error('Too big for one Firestore document (1 MiB)');

const token = execSync('gcloud auth print-access-token', { encoding: 'utf8' }).trim();
const url =
  `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents/adminDocs/architecture` +
  '?updateMask.fieldPaths=html&updateMask.fieldPaths=publishedAt';
const res = await fetch(url, {
  method: 'PATCH',
  headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
  body: JSON.stringify({
    fields: { html: { stringValue: html }, publishedAt: { timestampValue: new Date().toISOString() } },
  }),
});
if (!res.ok) throw new Error(`Firestore ${res.status}: ${await res.text()}`);
console.log(`Published architecture page (${(html.length / 1024).toFixed(0)} KB) to ${project}`);
