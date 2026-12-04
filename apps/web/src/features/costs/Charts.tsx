import type { ReactNode } from 'react';

export const usd = (v: number) => (v === 0 ? '$0' : v < 0.1 ? `$${v.toFixed(4)}` : `$${v.toFixed(2)}`);

const DAY_MS = 86_400_000;

/** One bar per day; the label of each is its date and amount (hover or long-press). */
export function DailyBars({
  values,
  endMs,
  lang,
  label,
}: {
  values: number[];
  endMs: number;
  lang: string;
  label: string;
}) {
  const max = Math.max(...values, 0.01);
  const W = 300;
  const H = 110;
  const bw = W / values.length;
  const date = (i: number) =>
    new Date(endMs - (values.length - 1 - i) * DAY_MS).toLocaleDateString(lang, {
      day: 'numeric',
      month: 'short',
    });
  return (
    <svg viewBox={`0 0 ${W} ${H + 18}`} role="img" aria-label={label} className="chart">
      <line x1="0" x2={W} y1={H} y2={H} className="chart-axis" />
      {values.map((v, i) => (
        <rect
          key={i}
          x={i * bw + 1}
          width={bw - 2}
          y={H - (v / max) * H}
          height={(v / max) * H}
          className="chart-bar"
        >
          <title>{`${date(i)}: ${usd(v)}`}</title>
        </rect>
      ))}
      <text x="0" y={H + 14} className="chart-label">
        {date(0)}
      </text>
      <text x={W} y={H + 14} textAnchor="end" className="chart-label">
        {date(values.length - 1)}
      </text>
      <text x={W} y="10" textAnchor="end" className="chart-label">
        {usd(max)}
      </text>
    </svg>
  );
}

/** A list of horizontal bars. `full` is the value that fills a bar; `tone` colours it. */
export function HBars({
  rows,
  full,
}: {
  rows: { key: string; label: ReactNode; value: number; text: string; tone?: 'ok' | 'warn' | 'over' }[];
  full: number;
}) {
  return (
    <ul className="hbars">
      {rows.map((r) => (
        <li key={r.key}>
          <span className="hbar-label">{r.label}</span>
          <span className="hbar-track">
            <span
              className={`hbar-fill ${r.tone ?? ''}`}
              style={{ width: `${Math.min(100, (r.value / full) * 100)}%` }}
            />
          </span>
          <span className="hbar-text">{r.text}</span>
        </li>
      ))}
    </ul>
  );
}
