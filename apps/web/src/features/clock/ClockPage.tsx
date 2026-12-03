import type { Member } from '@family-clock/shared';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { setPref, usePref } from '../../lib/prefs';
import { BigButton } from '../../ui/BigButton';
import { useFamily } from '../data/FamilyData';
import { MemberEditor } from '../members/MemberEditor';
import { ClockFace } from './ClockFace';
import { buildClock } from './model';

/** Per-device: the clock shows place types (home, work, abroad…) instead of specific places. */
export const CLOCK_TYPES = 'clockTypes';

export function ClockPage() {
  const { t } = useTranslation();
  const { entries, places, now } = useFamily();
  const [editing, setEditing] = useState<Member | null>(null);
  const types = usePref(CLOCK_TYPES);
  const { dial, hands } = useMemo(
    () => buildClock(entries, places, t, now, types ? 'types' : 'places'),
    [entries, places, t, now, types],
  );

  return (
    <div className="clock-page">
      <div className="button-row clock-mode" role="group" aria-label={t('clock.modeLabel')}>
        <BigButton
          icon="📍"
          variant={types ? 'secondary' : 'primary'}
          aria-pressed={!types}
          onClick={() => setPref(CLOCK_TYPES, false)}
        >
          {t('clock.modePlaces')}
        </BigButton>
        <BigButton
          icon="🏷️"
          variant={types ? 'primary' : 'secondary'}
          aria-pressed={types}
          onClick={() => setPref(CLOCK_TYPES, true)}
        >
          {t('clock.modeTypes')}
        </BigButton>
      </div>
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
