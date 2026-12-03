import { haversineMeters, type Location, type Member } from '@family-clock/shared';
import type { TFunction } from 'i18next';

/** At or above this speed a fresh fix means driving or riding, not walking. */
const TRANSIT_KMH = 30;
/** The last looked-up city still names where they are passing, within this distance. */
const CITY_REACH_M = 20_000;
const POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;
type Point = (typeof POINTS)[number];
const ARROWS: Record<Point, string> = { N: '↑', NE: '↗', E: '→', SE: '↘', S: '↓', SW: '↙', W: '←', NW: '↖' };

export const inTransit = (loc: Location) => (loc.vel ?? 0) >= TRANSIT_KMH;

export const compass = (cog: number | undefined): Point | undefined =>
  cog === undefined ? undefined : POINTS[Math.round(cog / 45) % 8];

/** "В дороге ↗ СВ", and the city they are passing when known. */
export function transitLabel(member: Member, loc: Location, t: TFunction): { head: string; city?: string } {
  const dir = compass(loc.cog);
  const head = dir ? `${t('slots.travel')} ${ARROWS[dir]} ${t(`dir.${dir}`)}` : t('slots.travel');
  const info = member.placeInfo;
  return info?.city && haversineMeters(info, loc) <= CITY_REACH_M ? { head, city: info.city } : { head };
}
