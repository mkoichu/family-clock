// Pulls real usage from Cloud Monitoring (read-only) and embeds it in docs/stack-and-architecture.html.
// Needs: gcloud logged in with access to the project. Usage: node scripts/cost-metrics.mjs [days=30]
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const PROJECT = 'family-clock-71a68';
const HTML = new URL('../docs/stack-and-architecture.html', import.meta.url);
const days = Number(process.argv[2] ?? 30);
const token = execSync('gcloud auth print-access-token', { encoding: 'utf8' }).trim();
const end = new Date(Math.floor(Date.now() / 3.6e6) * 3.6e6);
const start = new Date(end - days * 864e5);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(url, init) {
  for (let i = 0; i < 6; i++) {
    const res = await fetch(url, {
      ...init,
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    });
    if (res.status === 429) {
      await sleep(15000);
      continue;
    } // Monitoring has a per-minute query quota
    const body = await res.json();
    if (!res.ok) throw new Error(`${res.status} ${body.error?.message ?? ''}`);
    return body;
  }
  throw new Error('rate limited');
}

/** Sum per 6 h bucket, one series per group. */
async function series(metric, groupBy = [], extra = '', aligner = 'ALIGN_SUM') {
  const p = new URLSearchParams({
    filter: `metric.type="${metric}"${extra}`,
    'interval.startTime': start.toISOString(),
    'interval.endTime': end.toISOString(),
    'aggregation.alignmentPeriod': '21600s',
    'aggregation.perSeriesAligner': aligner,
    'aggregation.crossSeriesReducer': aligner === 'ALIGN_SUM' ? 'REDUCE_SUM' : 'REDUCE_MAX',
  });
  groupBy.forEach((g) => p.append('aggregation.groupByFields', g));
  const d = await api(`https://monitoring.googleapis.com/v3/projects/${PROJECT}/timeSeries?${p}`);
  return (d.timeSeries ?? []).map((s) => ({
    key:
      Object.values({ ...s.metric.labels, ...s.resource.labels })
        .filter((v) => v !== PROJECT)
        .join(' · ') || 'total',
    points: s.points.map((pt) => [pt.interval.endTime, Number(Object.values(pt.value)[0])]).reverse(),
  }));
}

async function activeMembers() {
  const d = await api(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents:runAggregationQuery`,
    {
      method: 'POST',
      body: JSON.stringify({
        structuredAggregationQuery: {
          structuredQuery: {
            from: [{ collectionId: 'members' }],
            where: {
              fieldFilter: { field: { fieldPath: 'status' }, op: 'EQUAL', value: { stringValue: 'active' } },
            },
          },
          aggregations: [{ alias: 'n', count: {} }],
        },
      }),
    },
  );
  return Number(d[0].result.aggregateFields.n.integerValue);
}

const MAPS =
  ' AND resource.labels.service=monitoring.regex.full_match("(maps-backend|geocoding-backend|places)\\\\.googleapis\\\\.com")';
const snap = {
  generated: new Date().toISOString(),
  start: start.toISOString(),
  end: end.toISOString(),
  activeMembers: await activeMembers(),
  functions: await series('run.googleapis.com/request_count', ['resource.label.service_name']),
  instanceSeconds: await series('run.googleapis.com/container/billable_instance_time'),
  fsReads: await series('firestore.googleapis.com/document/read_ops_count'),
  fsWrites: await series('firestore.googleapis.com/document/write_ops_count'),
  rtdbSent: await series('firebasedatabase.googleapis.com/network/sent_bytes_count'),
  rtdbStored: await series('firebasedatabase.googleapis.com/storage/total_bytes', [], '', 'ALIGN_MAX'),
  maps: await series('serviceruntime.googleapis.com/api/request_count', ['resource.label.method'], MAPS),
};

const html = readFileSync(HTML, 'utf8');
const re = /(<script id="metrics" type="application\/json">)[\s\S]*?(<\/script>)/;
if (!re.test(html)) throw new Error('metrics block not found in HTML');
writeFileSync(HTML, html.replace(re, `$1${JSON.stringify(snap)}$2`));
console.log(
  `Embedded ${days}-day metrics (${snap.activeMembers} active members) into docs/stack-and-architecture.html`,
);
