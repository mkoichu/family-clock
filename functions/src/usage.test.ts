import { describe, expect, it } from 'vitest';
import { fetchUsage, USAGE_DAYS } from './usage';

const DAY = 86_400_000;
const END = Date.UTC(2026, 11, 4, 12);
const point = (k: number, v: number) => ({
  interval: { endTime: new Date(END - k * DAY).toISOString() },
  value: { int64Value: String(v) },
});

describe('fetchUsage', () => {
  it('lays each metric out as 30 days, oldest first, newest (last 24 h) last', async () => {
    const urls: string[] = [];
    const usage = await fetchUsage({
      nowMs: () => END,
      getJson: async (url) => {
        urls.push(url);
        // Cloud Monitoring answers newest first, and leaves out days without data.
        return { timeSeries: [{ points: [point(0, 7), point(1, 5), point(3, 2)] }] };
      },
    });
    const reads = usage.usage['fs_reads']!;
    expect(reads).toHaveLength(USAGE_DAYS);
    expect(reads.slice(-4)).toEqual([2, 0, 5, 7]);
    expect(reads.slice(0, 26).every((v) => v === 0)).toBe(true);
    expect(usage.endMs).toBe(END);
  });

  it('scales bytes to GB, and asks one day-wide, summed series per metric', async () => {
    const urls: string[] = [];
    const { usage } = await fetchUsage({
      nowMs: () => END,
      getJson: async (url) => {
        urls.push(url);
        return { timeSeries: [{ points: [{ ...point(0, 0), value: { int64Value: '2500000000' } }] }] };
      },
    });
    expect(usage['rtdb_download']!.at(-1)).toBeCloseTo(2.5, 9);
    const rtdb = new URL(urls.find((u) => u.includes('firebasedatabase')) ?? '');
    expect(rtdb.searchParams.get('aggregation.alignmentPeriod')).toBe('86400s');
    expect(rtdb.searchParams.get('aggregation.crossSeriesReducer')).toBe('REDUCE_SUM');
    expect(rtdb.searchParams.get('interval.endTime')).toBe(new Date(END).toISOString());
  });

  it('memory time is a quarter of the CPU seconds (256 MiB per 1 vCPU)', async () => {
    const { usage } = await fetchUsage({
      nowMs: () => END,
      getJson: async () => ({ timeSeries: [{ points: [{ ...point(0, 0), value: { doubleValue: 400 } }] }] }),
    });
    expect(usage['fn_vcpu']!.at(-1)).toBe(400);
    expect(usage['fn_mem']!.at(-1)).toBe(100);
  });

  it('a metric with no data is zeros; one the API rejects is null, and does not stop the others', async () => {
    const { usage } = await fetchUsage({
      nowMs: () => END,
      getJson: async (url) => {
        if (url.includes('firestore.googleapis.com%2Fdocument%2Fread_count'))
          return { error: { message: 'x' } };
        return {};
      },
    });
    expect(usage['fs_reads']).toBeNull();
    expect(usage['fs_writes']).toEqual(Array(USAGE_DAYS).fill(0));
  });

  it('a failed request is null as well (the page shows "not measured")', async () => {
    const { usage } = await fetchUsage({
      nowMs: () => END,
      getJson: async () => {
        throw new Error('network');
      },
    });
    expect(Object.values(usage).every((v) => v === null)).toBe(true);
  });
});
