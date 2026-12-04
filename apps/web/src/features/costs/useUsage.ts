import type { UsageResult } from '@family-clock/shared';
import { useEffect, useState } from 'react';
import { usageApi } from '../data/repos';

const REFRESH_MS = 5 * 60_000;

/** The last 30 days of usage, asked again every 5 minutes and on demand. */
export function useUsage() {
  const [tick, setTick] = useState(0);
  const [res, setRes] = useState<{ tick: number; data?: UsageResult }>({ tick: -1 });
  useEffect(() => {
    let live = true;
    usageApi
      .get()
      .then((data) => live && setRes({ tick, data }))
      .catch(() => live && setRes((r) => ({ ...r, tick }))); // keeps the last good numbers on screen
    return () => {
      live = false;
    };
  }, [tick]);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), REFRESH_MS);
    return () => clearInterval(id);
  }, []);
  return {
    data: res.data,
    loading: res.tick !== tick,
    failed: res.tick === tick && !res.data,
    refresh: () => setTick((t) => t + 1),
  };
}
