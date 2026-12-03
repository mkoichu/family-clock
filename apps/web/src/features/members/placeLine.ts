import { resolveSlot, type Place } from '@family-clock/shared';
import type { TFunction } from 'i18next';
import type { FamilyEntry } from '../data/family';
import { inTransit, transitLabel } from './transit';

/** Human description of where a member is (or was last seen), plus a Google place photo if relevant. */
export function placeLine(
  entry: FamilyEntry,
  places: Place[],
  t: TFunction,
): { text: string; photoUri?: string } {
  const { member, location } = entry;
  if (!location) return { text: t('status.unavailable') };
  if (!entry.stale && inTransit(location)) {
    const { head, city } = transitLabel(member, location, t);
    return { text: `🚗 ${head}${city ? ` (${city})` : ''}` };
  }
  // Where they were at the time of the fix, so a stale entry still says where they were last seen.
  const slot = resolveSlot(member, location, places, location.tst * 1000);
  if (slot.kind === 'home') return { text: `🏠 ${t('slots.home')}` };
  if (slot.kind === 'work') return { text: `💼 ${t('slots.work')}` };
  if (slot.kind === 'place') {
    const place = places.find((p) => p.id === slot.placeId);
    if (place) return { text: `${place.icon} ${place.name}` };
  }
  const { placeName, city, photoUri } = member.placeInfo ?? {};
  if (placeName) return { text: `📍 ${placeName}${city ? `, ${city}` : ''}`, ...(photoUri && { photoUri }) };
  if (city) return { text: `🏙️ ${city}` };
  return { text: `🧭 ${t('slots.somewhere')}` };
}
