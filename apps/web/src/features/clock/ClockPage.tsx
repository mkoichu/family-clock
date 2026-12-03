import type { Member } from '@family-clock/shared';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { setPref, usePref } from '../../lib/prefs';
import { BigButton } from '../../ui/BigButton';
import { useFamily } from '../data/FamilyData';
import { MemberEditor } from '../members/MemberEditor';
import { ClockFace } from './ClockFace';
import { buildClock } from './model';

/** Per-device: the clock shows cities (with the country when abroad) instead of the family's places. */
export const CLOCK_WORLD = 'clockWorld';

export function ClockPage() {
  const { t } = useTranslation();
  const { entries, places, now } = useFamily();
  const [editing, setEditing] = useState<Member | null>(null);
  const world = usePref(CLOCK_WORLD);
  const { dial, hands } = useMemo(
    () => buildClock(entries, places, t, now, world ? 'world' : 'places'),
    [entries, places, t, now, world],
  );

  return (
    <div className="clock-page">
      <div className="button-row clock-mode" role="group" aria-label={t('clock.modeLabel')}>
        <BigButton
          icon="📍"
          variant={world ? 'secondary' : 'primary'}
          aria-pressed={!world}
          onClick={() => setPref(CLOCK_WORLD, false)}
        >
          {t('clock.modePlaces')}
        </BigButton>
        <BigButton
          icon="🏙️"
          variant={world ? 'primary' : 'secondary'}
          aria-pressed={world}
          onClick={() => setPref(CLOCK_WORLD, true)}
        >
          {t('clock.modeWorld')}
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
