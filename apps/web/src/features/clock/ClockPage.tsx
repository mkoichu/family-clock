import type { Member } from '@family-clock/shared';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useFamily } from '../data/FamilyData';
import { MemberEditor } from '../members/MemberEditor';
import { ClockFace } from './ClockFace';
import { buildClock } from './model';

export function ClockPage() {
  const { t } = useTranslation();
  const { entries, places, now } = useFamily();
  const [editing, setEditing] = useState<Member | null>(null);
  const { dial, hands } = useMemo(() => buildClock(entries, places, t, now), [entries, places, t, now]);

  return (
    <div className="clock-page">
      <ClockFace
        dial={dial}
        hands={hands}
        onSelect={(id) => setEditing(entries.find((e) => e.member.id === id)?.member ?? null)}
      />
      {entries.length === 0 && <p className="lead">{t('members.empty')}</p>}
      <ul className="visually-hidden">
        {hands.map((h) => (
          <li key={h.id}>{h.title}</li>
        ))}
      </ul>
      {editing && <MemberEditor member={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
