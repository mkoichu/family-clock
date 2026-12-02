import { buildDial, slotAngle, type ClockSlot, type Member, type Place } from '@family-clock/shared';
import type { TFunction } from 'i18next';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useFamily } from '../data/FamilyData';
import { MemberEditor } from '../members/MemberEditor';
import { ClockFace, slotKey, type Hand } from './ClockFace';
import { fanOut } from './hands';

const FIXED: Record<Exclude<ClockSlot['kind'], 'place'>, { icon: string; key: string }> = {
  home: { icon: '🏠', key: 'slots.home' },
  work: { icon: '💼', key: 'slots.work' },
  travel: { icon: '🚗', key: 'slots.travel' },
  lost: { icon: '❓', key: 'slots.lost' },
};

function slotLabels(dial: ClockSlot[], places: Place[], t: TFunction) {
  return Object.fromEntries(
    dial.map((s) => {
      if (s.kind !== 'place') return [slotKey(s), { icon: FIXED[s.kind].icon, text: t(FIXED[s.kind].key) }];
      const p = places.find((x) => x.id === s.placeId);
      return [slotKey(s), { icon: p?.icon ?? '✦', text: p?.name ?? '' }];
    }),
  );
}

export function ClockPage() {
  const { t } = useTranslation();
  const { entries, places } = useFamily();
  const [editing, setEditing] = useState<Member | null>(null);
  const dial = useMemo(() => buildDial(places), [places]);
  const labels = useMemo(() => slotLabels(dial, places, t), [dial, places, t]);
  const travelAngle = slotAngle(dial, { kind: 'travel' });
  const hands: Hand[] = useMemo(
    () =>
      fanOut(
        entries.map(({ member, slot }) => {
          const angle = slotAngle(dial, slot);
          return {
            id: member.id,
            name: member.name,
            avatar: member.avatar,
            angle: angle < 0 ? travelAngle : angle,
          };
        }),
      ),
    [entries, dial, travelAngle],
  );

  return (
    <div className="clock-page">
      <ClockFace
        dial={dial}
        labels={labels}
        hands={hands}
        onSelect={(id) => setEditing(entries.find((e) => e.member.id === id)?.member ?? null)}
      />
      {entries.length === 0 && <p className="lead">{t('members.empty')}</p>}
      <ul className="visually-hidden">
        {entries.map((e) => (
          <li key={e.member.id}>
            {e.member.name} — {labels[slotKey(e.slot)]?.text}
          </li>
        ))}
      </ul>
      {editing && <MemberEditor member={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
