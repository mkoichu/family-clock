/**
 * What this app's Google services cost: usage (from Cloud Monitoring) × list prices.
 * An estimate, not the bill: the exact charges are in the Google Cloud Billing console.
 * Prices are USD list prices; update them here when Google changes them.
 */
export interface CostLine {
  id: string;
  service: string;
  label: string;
  unit: string;
  /** flow: an amount used per day. gauge: a size held that day, billed per GB-month. */
  kind: 'flow' | 'gauge';
  /** Free allowance in `unit`, per day or per month. */
  free: number;
  freePer: 'day' | 'month';
  /** Dollars per `per` units beyond the free allowance. */
  price: number;
  per: number;
}

const line = (
  id: string,
  service: string,
  label: string,
  unit: string,
  free: number,
  freePer: CostLine['freePer'],
  price: number,
  per: number,
  kind: CostLine['kind'] = 'flow',
): CostLine => ({ id, service, label, unit, kind, free, freePer, price, per });

export const COST_LINES: CostLine[] = [
  line('fn_requests', 'Cloud Functions', 'Requests', 'requests', 2_000_000, 'month', 0.4, 1_000_000),
  line('fn_vcpu', 'Cloud Functions', 'CPU time', 'vCPU-seconds', 180_000, 'month', 0.000024, 1),
  line('fn_mem', 'Cloud Functions', 'Memory time', 'GiB-seconds', 360_000, 'month', 0.0000025, 1),
  line('fs_reads', 'Firestore', 'Document reads', 'reads', 50_000, 'day', 0.06, 100_000),
  line('fs_writes', 'Firestore', 'Document writes', 'writes', 20_000, 'day', 0.18, 100_000),
  line('fs_deletes', 'Firestore', 'Document deletes', 'deletes', 20_000, 'day', 0.02, 100_000),
  line('fs_storage', 'Firestore', 'Stored data', 'GB', 1, 'month', 0.18, 1, 'gauge'),
  line('rtdb_download', 'Realtime Database', 'Data sent', 'GB', 10, 'month', 1, 1),
  line('rtdb_storage', 'Realtime Database', 'Stored data', 'GB', 1, 'month', 5, 1, 'gauge'),
  line('ar_storage', 'Artifact Registry', 'Function images', 'GB', 0.5, 'month', 0.1, 1, 'gauge'),
  line('logging', 'Cloud Logging', 'Logs stored', 'GiB', 50, 'month', 0.5, 1),
  line('maps_loads', 'Google Maps', 'Map loads', 'loads', 10_000, 'month', 7, 1000),
  line('maps_geocoding', 'Google Maps', 'Address lookups (Geocoding)', 'requests', 10_000, 'month', 5, 1000),
  line('maps_nearby', 'Google Maps', 'Nearby places (Places)', 'requests', 5_000, 'month', 32, 1000),
  line('maps_photos', 'Google Maps', 'Place photos', 'requests', 1_000, 'month', 7, 1000),
  line('maps_autocomplete', 'Google Maps', 'Address suggestions', 'requests', 10_000, 'month', 2.83, 1000),
];

/** Services that may cost money but have no usage meter here (all far inside their free allowance). */
export const UNMETERED = ['hosting', 'auth', 'pubsub', 'secrets', 'build'] as const;

/** Usage per line id, one number per day, oldest first; null = could not be measured. */
export type DailyUsage = Record<string, number[] | null>;

/** What the `usage` function answers. */
export interface UsageResult {
  endMs: number;
  days: number;
  usage: DailyUsage;
}

export interface LineCost {
  line: CostLine;
  measured: boolean;
  /** Flow: the sum over the window. Gauge: the latest size. */
  total: number;
  /** Largest share of the free allowance used (1 = all of it): the worst day, or the month's sum. */
  freeUsed: number;
  cost: number;
  daily: number[];
}

export interface CostReport {
  lines: LineCost[];
  days: number;
  total: number;
  daily: number[];
  byService: { service: string; cost: number }[];
}

const DAYS_PER_MONTH = 30;

function lineCost(line: CostLine, usage: number[] | null | undefined, days: number): LineCost {
  const u = usage ?? [];
  const daily = Array<number>(days).fill(0);
  if (!usage) return { line, measured: false, total: 0, freeUsed: 0, cost: 0, daily };
  let running = 0;
  for (let d = 0; d < days; d++) {
    const x = u[d] ?? 0;
    let billable: number;
    if (line.kind === 'gauge') billable = Math.max(0, x - line.free);
    else if (line.freePer === 'day') billable = Math.max(0, x - line.free);
    else {
      billable = Math.max(0, running + x - line.free) - Math.max(0, running - line.free);
      running += x;
    }
    // A gauge is a price per GB-month; each day carries its 1/30.
    daily[d] = (billable * line.price) / line.per / (line.kind === 'gauge' ? DAYS_PER_MONTH : 1);
  }
  const sum = u.reduce((a, b) => a + b, 0);
  const peak = Math.max(0, ...u);
  const total = line.kind === 'gauge' ? (u[u.length - 1] ?? 0) : sum;
  const used = line.kind === 'gauge' || line.freePer === 'day' ? peak : sum;
  return {
    line,
    measured: true,
    total,
    freeUsed: line.free > 0 ? used / line.free : used > 0 ? Infinity : 0,
    cost: daily.reduce((a, b) => a + b, 0),
    daily,
  };
}

export function estimateCosts(usage: DailyUsage, days = 30): CostReport {
  const lines = COST_LINES.map((l) => lineCost(l, usage[l.id], days));
  const daily = Array.from({ length: days }, (_, d) => lines.reduce((a, l) => a + l.daily[d]!, 0));
  const perService = new Map<string, number>();
  for (const l of lines) perService.set(l.line.service, (perService.get(l.line.service) ?? 0) + l.cost);
  return {
    lines,
    days,
    total: daily.reduce((a, b) => a + b, 0),
    daily,
    byService: [...perService].map(([service, cost]) => ({ service, cost })).sort((a, b) => b.cost - a.cost),
  };
}
