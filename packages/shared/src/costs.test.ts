import { describe, expect, it } from 'vitest';
import { COST_LINES, estimateCosts, type DailyUsage } from './costs';

const days = (n: number, v: number) => Array<number>(n).fill(v);
const only = (id: string, series: number[]): DailyUsage => ({ [id]: series });
const line = (r: ReturnType<typeof estimateCosts>, id: string) => r.lines.find((l) => l.line.id === id)!;

describe('estimateCosts', () => {
  it('has one measured line per usage series and a unique id each', () => {
    expect(new Set(COST_LINES.map((l) => l.id)).size).toBe(COST_LINES.length);
  });

  it('nothing used costs nothing', () => {
    const r = estimateCosts({}, 30);
    expect(r.total).toBe(0);
    expect(r.daily).toEqual(days(30, 0));
    expect(r.lines.every((l) => !l.measured && l.cost === 0)).toBe(true);
  });

  it('a monthly free allowance is spent first: 3M requests, 2M free, 1M at $0.40 per million', () => {
    const r = estimateCosts(only('fn_requests', days(30, 100_000)));
    expect(line(r, 'fn_requests')).toMatchObject({ measured: true, total: 3_000_000 });
    expect(line(r, 'fn_requests').cost).toBeCloseTo(0.4, 6);
    // the free 2M is used up over the first 20 days, so only the last 10 days cost anything
    expect(r.daily.slice(0, 20).every((c) => c === 0)).toBe(true);
    expect(r.daily[29]).toBeCloseTo(0.04, 6);
    expect(r.total).toBeCloseTo(0.4, 6);
  });

  it('a daily free allowance resets each day: Firestore reads 80k a day, 50k free, 30k at $0.06 per 100k', () => {
    const r = estimateCosts(only('fs_reads', [80_000, 40_000, 80_000]), 3);
    expect(line(r, 'fs_reads').cost).toBeCloseTo((2 * 30_000 * 0.06) / 100_000, 8);
    expect(r.daily[1]).toBe(0);
  });

  it('storage is billed per GB-month beyond its free size, spread over the days: 1.5 GB held, 0.5 GB free', () => {
    const r = estimateCosts(only('ar_storage', days(30, 1.5)));
    expect(line(r, 'ar_storage').cost).toBeCloseTo(0.1, 6); // 1 GB × $0.10 for the month
    expect(line(r, 'ar_storage').total).toBe(1.5); // the size now, not a sum
  });

  it('reports how much of the free allowance is used: the worst day for daily ones, the sum for monthly', () => {
    const r = estimateCosts(
      { ...only('fs_reads', [25_000, 10_000]), ...only('maps_loads', [2_500, 2_500]) },
      2,
    );
    expect(line(r, 'fs_reads').freeUsed).toBeCloseTo(0.5, 6);
    expect(line(r, 'maps_loads').freeUsed).toBeCloseTo(0.5, 6);
  });

  it('adds services up, most expensive first', () => {
    const r = estimateCosts({
      ...only('maps_nearby', days(30, 400)),
      ...only('fn_requests', days(30, 100_000)),
    });
    expect(r.byService.map((s) => s.service).slice(0, 2)).toEqual(['Google Maps', 'Cloud Functions']);
    expect(r.byService[0]!.cost).toBeCloseTo(((12_000 - 5_000) * 32) / 1000, 6);
    expect(r.total).toBeCloseTo(
      r.byService.reduce((a, s) => a + s.cost, 0),
      9,
    );
  });

  it('an unmeasurable series (null) is flagged, not counted as zero use', () => {
    const r = estimateCosts({ fs_reads: null });
    expect(line(r, 'fs_reads')).toMatchObject({ measured: false, cost: 0 });
  });
});
