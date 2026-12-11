import { memberColor } from './colors';
import { isStale, type Member } from '@family-clock/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { relativeTime } from '../../i18n';
import { useNow } from '../../lib/useNow';
import { Avatar } from '../../ui/Avatar';
import { useFamily, useFamilyData } from '../data/FamilyData';
import { MemberEditor } from './MemberEditor';
import { placeLine } from './placeLine';

const STATUS_KEY = {
  invited: 'members.statusInvited',
  declined: 'members.statusDeclined',
  revoked: 'members.statusRevoked',
} as const;

export function ListView() {
  const { t } = useTranslation();
  const { entries, places } = useFamily();
  const { members, lastSeen } = useFamilyData();
  const now = useNow(60_000);
  const [editing, setEditing] = useState<Member | null>(null);
  const [query, setQuery] = useState('');
  const q = query.trim().toLocaleLowerCase();
  const matches = (m: Member) => m.name.toLocaleLowerCase().includes(q);
  const shown = entries.filter((e) => matches(e.member));
  const pending = members
    .filter((m) => m.status !== 'active' && matches(m))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="member-list">
      <div className="list-header">
        <h2>{t('members.title')}</h2>
      </div>
      {members.length > 0 && (
        <input
          type="search"
          className="search-input"
          placeholder={t('map.searchPlaceholder')}
          aria-label={t('map.searchPlaceholder')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      )}
      {members.length === 0 && <p className="lead">{t('members.empty')}</p>}
      {q && shown.length + pending.length === 0 && <p className="lead">{t('map.noResults')}</p>}
      {shown.map((entry) => {
        const { member, location } = entry;
        // The admin off the viewers list gets only when a position was last sent, never where.
        const tst = lastSeen ? lastSeen[member.id] : location?.tst;
        const stale = lastSeen ? tst === undefined || isStale({ lat: 0, lng: 0, tst }, now) : entry.stale;
        const line = lastSeen
          ? { text: t(tst === undefined ? 'status.unavailable' : 'status.shared') }
          : placeLine(entry, places, t);
        return (
          <button
            key={member.id}
            type="button"
            className="member-row card"
            onClick={() => setEditing(member)}
          >
            <Avatar src={member.avatar} name={member.name} size={72} color={memberColor(member)} />
            <span className="member-text">
              <strong className="member-name">{member.name}</strong>
              <span className="member-place">{line.text}</span>
              {tst !== undefined && (
                <span className={stale ? 'member-time stale' : 'member-time'}>
                  {t(stale ? 'status.lastSeen' : 'status.updated', {
                    time: relativeTime(tst * 1000, now),
                  })}
                </span>
              )}
            </span>
            {line.photoUri && <img className="place-photo" src={line.photoUri} alt="" loading="lazy" />}
          </button>
        );
      })}
      {pending.length > 0 && (
        <>
          <h3>{t('members.pending')}</h3>
          {pending.map((m) => (
            <button
              key={m.id}
              type="button"
              className="member-row card pending"
              onClick={() => setEditing(m)}
            >
              <Avatar src={m.avatar} name={m.name} size={56} color={memberColor(m)} />
              <span className="member-text">
                <strong className="member-name">{m.name}</strong>
                <span className="muted">{t(STATUS_KEY[m.status as keyof typeof STATUS_KEY])}</span>
              </span>
            </button>
          ))}
        </>
      )}
      {editing && <MemberEditor member={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
