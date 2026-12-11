import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { initials } from '../../ui/Avatar';
import type { ClockHand, DialSlot } from './model';

interface Props {
  dial: DialSlot[];
  hands: ClockHand[];
  onSelect(id: string): void;
}

const C = 500;
/** Parchment face radius; the polished wooden case fills the rim outside it. */
const FACE = 425;
const polar = (deg: number, r: number) => {
  const a = (deg * Math.PI) / 180;
  return { x: C + r * Math.sin(a), y: C - r * Math.cos(a) };
};
/** Radii of the wood-grain rings between the brass bezel and the case edge. */
const GRAIN = [438, 443, 447, 452, 458, 463, 467, 472, 477, 481, 486, 489];
const short = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const firstName = (name: string) => short(name.trim().split(/\s+/)[0] ?? name, 10);
/** Fewer slots leave more rim per label. */
const lineChars = (slots: number) => (slots <= 4 ? 14 : slots <= 8 ? 12 : 10);

/** The family clock: polished wooden case, brass bezel, one labelled slot per place, one enchanted hand per family member. */
export function ClockFace({ dial, hands, onSelect }: Props) {
  const { t } = useTranslation();
  const step = 360 / dial.length;
  const chars = lineChars(dial.length);
  // The hovered or focused hand is drawn last, so it sits on top of any hand it overlaps.
  const [top, setTop] = useState<string | null>(null);
  const ordered = top ? [...hands.filter((h) => h.id !== top), ...hands.filter((h) => h.id === top)] : hands;
  return (
    <svg className="clock-face" viewBox="-12 -8 1024 1030" role="img" aria-label={t('clock.title')}>
      <defs>
        <radialGradient id="brass" cx="35%" cy="30%" r="80%">
          <stop offset="0%" stopColor="#f7e08a" />
          <stop offset="45%" stopColor="#c9a227" />
          <stop offset="100%" stopColor="#6e5410" />
        </radialGradient>
        {/* Old polished walnut: deep brown, darker toward the rim, lit from the top left. */}
        <radialGradient id="wood" cx="50%" cy="50%" r="50%">
          <stop offset="88%" stopColor="#6b3a1c" />
          <stop offset="95%" stopColor="#4a2410" />
          <stop offset="100%" stopColor="#24100a" />
        </radialGradient>
        <linearGradient id="varnish" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fff3d6" stopOpacity="0.45" />
          <stop offset="35%" stopColor="#fff3d6" stopOpacity="0.05" />
          <stop offset="65%" stopColor="#000" stopOpacity="0.05" />
          <stop offset="100%" stopColor="#000" stopOpacity="0.45" />
        </linearGradient>
        <radialGradient id="parchment" cx="50%" cy="45%" r="60%">
          <stop offset="0%" stopColor="#fdf6e3" />
          <stop offset="70%" stopColor="#efe0b8" />
          <stop offset="100%" stopColor="#d2b47a" />
        </radialGradient>
        <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="6" stdDeviation="6" floodOpacity="0.35" />
        </filter>
        <clipPath id="avatar-clip">
          <circle r="29" />
        </clipPath>
      </defs>

      <circle cx={C} cy={C} r={492} fill="url(#wood)" filter="url(#shadow)" />
      {/* Turned-wood grain: fine rings of light and dark. */}
      {GRAIN.map((r, i) => (
        <circle
          key={r}
          cx={C}
          cy={C}
          r={r}
          fill="none"
          stroke={i % 2 ? '#2a1206' : '#a8693a'}
          strokeOpacity={i % 2 ? 0.35 : 0.18}
          strokeWidth={i % 3 ? 1.5 : 3}
        />
      ))}
      <circle cx={C} cy={C} r={492} fill="url(#varnish)" />
      {Array.from({ length: 12 }, (_, i) => {
        const p = polar(i * 30 + 15, 462);
        return (
          <circle key={i} cx={p.x} cy={p.y} r={6} fill="url(#brass)" stroke="#3b1f0f" strokeWidth={1.5} />
        );
      })}
      <circle cx={C} cy={C} r={432} fill="none" stroke="url(#brass)" strokeWidth={12} />
      <circle cx={C} cy={C} r={FACE} fill="url(#parchment)" stroke="#6e5410" strokeWidth={3} />
      <circle cx={C} cy={C} r={285} fill="none" stroke="#c9a227" strokeWidth={2} strokeDasharray="4 10" />
      {Array.from({ length: 60 }, (_, i) => {
        const a = polar(i * 6, FACE);
        const b = polar(i * 6, FACE - (i % 5 === 0 ? 24 : 12));
        return (
          <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#6e5410" strokeWidth={i % 5 ? 2 : 4} />
        );
      })}

      {dial.map((slot, i) => {
        const angle = i * step;
        const pos = polar(angle, 352);
        const sep = polar(angle + step / 2, 375);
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

      {/* Every stick first, then the brass cap, then every face: a hand never covers someone's photo or name. */}
      {ordered.map((hand) => {
        const tipY = C - hand.length;
        return (
          <g
            key={hand.id}
            className="clock-stick"
            aria-hidden="true"
            style={{ transform: `rotate(${hand.angle}deg)` }}
            onClick={() => onSelect(hand.id)}
          >
            {/* A bold arrow with a dark outline, so it reads clearly against the parchment. */}
            <path
              d={`M ${C - 10} ${C} L ${C - 5} ${tipY + 62} L ${C - 16} ${tipY + 62} L ${C} ${tipY + 28} L ${C + 16} ${tipY + 62} L ${C + 5} ${tipY + 62} L ${C + 10} ${C} Z`}
              fill={hand.color}
              stroke="#2b1408"
              strokeWidth={3}
              strokeLinejoin="round"
            />
            <path d={`M ${C} ${C - 90} l 12 22 l -12 22 l -12 -22 Z`} fill="#c9a227" stroke="#2b1408" />
          </g>
        );
      })}

      <circle cx={C} cy={C} r={30} fill="url(#brass)" stroke="#6e5410" strokeWidth={3} />
      <circle cx={C} cy={C} r={8} fill="#6e5410" />

      {ordered.map((hand) => {
        const { color } = hand;
        const tipY = C - hand.length;
        const label = firstName(hand.name);
        const tagW = Math.max(60, label.length * 13 + 20); // fits the name, so neighbours' tags overlap less
        // An old fix looks like any other hand (a still phone reports rarely); its title says when it was seen.
        return (
          <g
            key={hand.id}
            className="clock-hand"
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
            <g
              className="hand-head"
              style={{ transform: `rotate(${-hand.angle}deg)`, transformOrigin: `${C}px ${tipY}px` }}
            >
              <g transform={`translate(${C} ${tipY})`}>
                {/* Small by default so crowded hands stay apart; grows on hover or focus. */}
                <g className="hand-pop">
                  <circle r={34} fill={color} stroke="#c9a227" strokeWidth={4} />
                  {hand.avatar ? (
                    <image
                      href={hand.avatar}
                      x={-29}
                      y={-29}
                      width={58}
                      height={58}
                      clipPath="url(#avatar-clip)"
                      preserveAspectRatio="xMidYMid slice"
                    />
                  ) : (
                    <text className="hand-initials" textAnchor="middle" dominantBaseline="central">
                      {initials(hand.name)}
                    </text>
                  )}
                  <rect x={-tagW / 2} y={38} width={tagW} height={30} rx={15} fill={color} />
                  <text className="hand-name" y={53} textAnchor="middle" dominantBaseline="central">
                    {label}
                  </text>
                </g>
              </g>
            </g>
          </g>
        );
      })}
    </svg>
  );
}
