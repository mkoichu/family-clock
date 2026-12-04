import { ADMIN_EMAIL } from '@family-clock/shared';
import { getApp } from 'firebase-admin/app';
import { HttpsError, onCall } from 'firebase-functions/https';
import './lib/admin'; // initializes the admin app

export const USAGE_DAYS = 30;
const DAY_MS = 86_400_000;
const GB = 1e9;
const GIB = 2 ** 30;

interface Metric {
  /** Cloud Monitoring metric (and optional extra filter terms). */
  type: string;
  filter?: string;
  /** SUM for amounts used, MAX for sizes held. */
  aligner: 'ALIGN_SUM' | 'ALIGN_MAX';
  /** Metric units → the line's unit (see COST_LINES). */
  scale?: number;
}

const maps = (service: string, method?: string): Metric => ({
  type: 'serviceruntime.googleapis.com/api/request_count',
  filter:
    `resource.type="consumed_api" AND resource.labels.service="${service}"` +
    (method ? ` AND resource.labels.method="${method}"` : ''),
  aligner: 'ALIGN_SUM',
});
const places = (method: string) => maps('places.googleapis.com', `google.maps.places.v1.Places.${method}`);

/** One entry per COST_LINES id: where to read that line's usage. */
const METRICS: Record<string, Metric> = {
  fn_requests: { type: 'run.googleapis.com/request_count', aligner: 'ALIGN_SUM' },
  fn_vcpu: { type: 'run.googleapis.com/container/billable_instance_time', aligner: 'ALIGN_SUM' },
  fn_mem: { type: 'run.googleapis.com/container/billable_instance_time', aligner: 'ALIGN_SUM', scale: 0.25 }, // 256 MiB
  fs_reads: { type: 'firestore.googleapis.com/document/read_count', aligner: 'ALIGN_SUM' },
  fs_writes: { type: 'firestore.googleapis.com/document/write_count', aligner: 'ALIGN_SUM' },
  fs_deletes: { type: 'firestore.googleapis.com/document/delete_count', aligner: 'ALIGN_SUM' },
  fs_storage: {
    type: 'firestore.googleapis.com/storage/data_and_index_storage_bytes',
    aligner: 'ALIGN_MAX',
    scale: 1 / GB,
  },
  rtdb_download: {
    type: 'firebasedatabase.googleapis.com/network/sent_bytes_count',
    aligner: 'ALIGN_SUM',
    scale: 1 / GB,
  },
  rtdb_storage: {
    type: 'firebasedatabase.googleapis.com/storage/total_bytes',
    aligner: 'ALIGN_MAX',
    scale: 1 / GB,
  },
  ar_storage: {
    type: 'artifactregistry.googleapis.com/repository/size',
    aligner: 'ALIGN_MAX',
    scale: 1 / GB,
  },
  logging: { type: 'logging.googleapis.com/billing/bytes_ingested', aligner: 'ALIGN_SUM', scale: 1 / GIB },
  maps_loads: maps('maps-backend.googleapis.com'),
  maps_geocoding: maps('geocoding-backend.googleapis.com'),
  maps_nearby: places('SearchNearby'),
  maps_photos: places('GetPhotoMedia'),
  maps_autocomplete: places('AutocompletePlaces'),
};

export interface UsageDeps {
  getJson(url: string): Promise<unknown>;
  nowMs(): number;
}

interface Series {
  timeSeries?: {
    points?: { interval: { endTime: string }; value: { int64Value?: string; doubleValue?: number } }[];
  }[];
  error?: unknown;
}

async function readMetric(
  deps: UsageDeps,
  project: string,
  endMs: number,
  m: Metric,
): Promise<number[] | null> {
  const q = new URLSearchParams({
    filter: `metric.type="${m.type}"` + (m.filter ? ` AND ${m.filter}` : ''),
    'interval.startTime': new Date(endMs - USAGE_DAYS * DAY_MS).toISOString(),
    'interval.endTime': new Date(endMs).toISOString(),
    'aggregation.alignmentPeriod': `${DAY_MS / 1000}s`,
    'aggregation.perSeriesAligner': m.aligner,
    'aggregation.crossSeriesReducer': 'REDUCE_SUM',
  });
  try {
    const res = (await deps.getJson(
      `https://monitoring.googleapis.com/v3/projects/${project}/timeSeries?${q}`,
    )) as Series;
    if (res.error) return null;
    const days = Array<number>(USAGE_DAYS).fill(0);
    for (const p of res.timeSeries?.[0]?.points ?? []) {
      // Buckets end at `endMs`, `endMs - 1 day`, …: day 0 is the last 24 hours.
      const ago = Math.round((endMs - Date.parse(p.interval.endTime)) / DAY_MS);
      const i = USAGE_DAYS - 1 - ago;
      if (i >= 0 && i < USAGE_DAYS)
        days[i] = Number(p.value.int64Value ?? p.value.doubleValue ?? 0) * (m.scale ?? 1);
    }
    return days;
  } catch {
    return null;
  }
}

export async function fetchUsage(deps: UsageDeps, project = process.env['GCLOUD_PROJECT'] ?? '') {
  const endMs = deps.nowMs();
  const entries = await Promise.all(
    Object.entries(METRICS).map(async ([id, m]) => [id, await readMetric(deps, project, endMs, m)] as const),
  );
  return { endMs, days: USAGE_DAYS, usage: Object.fromEntries(entries) as Record<string, number[] | null> };
}

/** Admin only: how much of each paid Google service the app used in the last 30 days. */
export const usage = onCall({ maxInstances: 2 }, async (req) => {
  const token = req.auth?.token;
  if (!token?.email_verified || token.email !== ADMIN_EMAIL)
    throw new HttpsError('permission-denied', 'Not allowed');
  const credential = getApp().options.credential;
  if (!credential) throw new HttpsError('internal', 'No credentials');
  return fetchUsage({
    nowMs: Date.now,
    getJson: async (url) => {
      const { access_token } = await credential.getAccessToken();
      return (await fetch(url, { headers: { authorization: `Bearer ${access_token}` } })).json();
    },
  });
});
