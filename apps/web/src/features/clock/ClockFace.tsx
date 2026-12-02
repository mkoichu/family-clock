import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ClockHand, DialSlot } from './model';

interface Props {
  dial: DialSlot[];
  hands: ClockHand[];
  onSelect(id: string): void;
}

const C = 500;
const polar = (deg: number, r: number) => {
  const a = (deg * Math.PI) / 180;
  return { x: C + r * Math.sin(a), y: C - r * Math.cos(a) };
};
const short = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const firstName = (name: string) => short(name.trim().split(/\s+/)[0] ?? name, 10);
/** Fewer slots leave more rim per label. */
const lineChars = (slots: number) => (slots <= 4 ? 14 : slots <= 8 ? 12 : 10);
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');

/** The family clock: brass rim, one labelled slot per place, one enchanted hand per family member. */
export function ClockFace({ dial, hands, onSelect }: Props) {
  const { t } = useTranslation();
  const step = 360 / dial.length;
  const chars = lineChars(dial.length);
  // The hovered or focused hand is drawn last, so it sits on top of any hand it overlaps.
  const [top, setTop] = useState<string | null>(null);
  const ordered = top ? [...hands.filter((h) => h.id !== top), ...hands.filter((h) => h.id === top)] : hands;
  return (
    <svg className="clock-face" viewBox="0 0 1000 1000" role="img" aria-label={t('clock.title')}>
      <defs>
        <radialGradient id="brass" cx="35%" cy="30%" r="80%">
          <stop offset="0%" stopColor="#f7e08a" />
          <stop offset="45%" stopColor="#c9a227" />
          <stop offset="100%" stopColor="#6e5410" />
        </radialGradient>
        <radialGradient id="parchment" cx="50%" cy="45%" r="60%">
          <stop offset="0%" stopColor="#fffaf0" />
          <stop offset="100%" stopColor="#eadcb6" />
        </radialGradient>
        <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="6" stdDeviation="6" floodOpacity="0.35" />
        </filter>
        <clipPath id="avatar-clip">
          <circle r="40" />
        </clipPath>
      </defs>

      <circle cx={C} cy={C} r={490} fill="url(#brass)" filter="url(#shadow)" />
      <circle cx={C} cy={C} r={452} fill="url(#parchment)" stroke="#6e5410" strokeWidth={4} />
      <circle cx={C} cy={C} r={300} fill="none" stroke="#c9a227" strokeWidth={2} strokeDasharray="4 10" />
      {Array.from({ length: 60 }, (_, i) => {
        const a = polar(i * 6, 452);
        const b = polar(i * 6, i % 5 === 0 ? 428 : 440);
        return (
          <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#6e5410" strokeWidth={i % 5 ? 2 : 4} />
        );
      })}

      {dial.map((slot, i) => {
        const angle = i * step;
        const pos = polar(angle, 366);
        const sep = polar(angle + step / 2, 400);
        const top0 = pos.y - (slot.lines.length > 1 ? 40 : 26);
        return (
          <g key={slot.key} className="clock-slot">
            <title>{slot.title}</title>
            <text x={pos.x} y={top0} className="slot-icon" textAnchor="middle" dominantBaseline="central">
              {slot.icon}
            </text>
            {slot.lines.map((line, l) => (
              <text
                key={l}
                x={pos.x}
                y={top0 + 46 + l * 28}
                className={l === 0 ? 'slot-text' : 'slot-text secondary'}
                textAnchor="middle"
                dominantBaseline="central"
              >
                {short(line, chars)}
              </text>
            ))}
            <text x={sep.x} y={sep.y} className="slot-star" textAnchor="middle" dominantBaseline="central">
              ✦
            </text>
          </g>
        );
      })}

      {ordered.map((hand) => {
        const { color } = hand;
        const tipY = C - hand.length;
        const label = firstName(hand.name);
        const tagW = Math.max(80, label.length * 17 + 28); // fits the name, so neighbours' tags overlap less
        return (
          <g
            key={hand.id}
            className={hand.stale ? 'clock-hand stale' : 'clock-hand'}
            role="button"
            tabIndex={0}
            aria-label={hand.title}
            onMouseEnter={() => setTop(hand.id)}
            onFocus={() => setTop(hand.id)}
            style={{ transform: `rotate(${hand.angle}deg)` }}
            onClick={() => onSelect(hand.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect(hand.id);
              }
            }}
          >
            <title>{hand.title}</title>
            <path
              d={`M ${C - 12} ${C} L ${C - 4} ${tipY + 70} L ${C} ${tipY + 40} L ${C + 4} ${tipY + 70} L ${C + 12} ${C} Z`}
              fill={color}
              stroke="#c9a227"
              strokeWidth={2}
            />
            <path d={`M ${C} ${C - 90} l 14 24 l -14 24 l -14 -24 Z`} fill="#c9a227" />
            <g
              className="hand-head"
              style={{ transform: `rotate(${-hand.angle}deg)`, transformOrigin: `${C}px ${tipY}px` }}
            >
              <g transform={`translate(${C} ${tipY})`}>
                <circle r={46} fill={color} stroke="#c9a227" strokeWidth={5} />
                {hand.avatar ? (
                  <image
                    href={hand.avatar}
                    x={-40}
                    y={-40}
                    width={80}
                    height={80}
                    clipPath="url(#avatar-clip)"
                    preserveAspectRatio="xMidYMid slice"
                  />
                ) : (
                  <text className="hand-initials" textAnchor="middle" dominantBaseline="central">
                    {initials(hand.name)}
                  </text>
                )}
                <rect x={-tagW / 2} y={50} width={tagW} height={40} rx={20} fill={color} />
                <text className="hand-name" y={70} textAnchor="middle" dominantBaseline="central">
                  {label}
                </text>
              </g>
            </g>
          </g>
        );
      })}

      <circle cx={C} cy={C} r={30} fill="url(#brass)" stroke="#6e5410" strokeWidth={3} />
      <circle cx={C} cy={C} r={8} fill="#6e5410" />
    </svg>
  );
}
