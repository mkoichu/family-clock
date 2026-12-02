/** Deep, ink-like colors that carry white text and stand out on the parchment clock. */
export const MEMBER_COLORS = [
  { hex: '#1b2a4a', key: 'navy' },
  { hex: '#7a1f2b', key: 'wine' },
  { hex: '#2f6b3a', key: 'forest' },
  { hex: '#5b3a8a', key: 'purple' },
  { hex: '#8a6d12', key: 'gold' },
  { hex: '#1f5f7a', key: 'teal' },
  { hex: '#b5541c', key: 'orange' },
  { hex: '#a3306b', key: 'pink' },
  { hex: '#6b4423', key: 'brown' },
  { hex: '#4a5568', key: 'slate' },
] as const;

/** The member's chosen color, else a palette color derived from the id (stable when others join). */
export function memberColor(m: { id: string; color?: string | undefined }): string {
  if (m.color) return m.color;
  let h = 0;
  for (const ch of m.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return MEMBER_COLORS[h % MEMBER_COLORS.length]!.hex;
}
