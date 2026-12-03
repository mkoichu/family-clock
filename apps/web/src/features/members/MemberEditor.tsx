import { memberEditSchema, type Address, type Member } from '@family-clock/shared';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '../../ui/Avatar';
import { BigButton } from '../../ui/BigButton';
import { ConfirmButton } from '../../ui/ConfirmButton';
import { Dialog } from '../../ui/Dialog';
import { membersRepo } from '../data/repos';
import { InviteDialog } from '../invite/InviteDialog';
import { AddressSuggestions } from '../map/AddressSuggestions';
import { useGeocoder } from '../map/geocoder';
import { MEMBER_COLORS, memberColor } from './colors';
import { AvatarCropper } from './AvatarCropper';

type Field = 'name' | 'email' | 'phone' | 'home' | 'work' | 'form';
const FIELD_ERROR: Partial<Record<Field, string>> = {
  name: 'members.invalidName',
  email: 'members.invalidEmail',
  phone: 'members.invalidPhone',
};

export function MemberEditor({ member, onClose }: { member: Member; onClose(): void }) {
  const { t } = useTranslation();
  const geocode = useGeocoder();
  const [name, setName] = useState(member.name);
  const [email, setEmail] = useState(member.email ?? '');
  const [phone, setPhone] = useState(member.phone ?? '');
  const [avatar, setAvatar] = useState(member.avatar);
  const [color, setColor] = useState(member.color);
  const [home, setHome] = useState(member.home?.address ?? '');
  const [work, setWork] = useState(member.work?.address ?? '');
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [saving, setSaving] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [cropping, setCropping] = useState<File | null>(null);

  /** Keeps known coordinates when the text is unchanged; otherwise geocodes. */
  async function resolveAddress(text: string, known?: Address): Promise<Address | undefined | null> {
    const trimmed = text.trim();
    if (!trimmed) return undefined;
    if (known && known.address === trimmed) return known;
    return geocode(trimmed);
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    const errs: Partial<Record<Field, string>> = {};
    const [homeAddr, workAddr] = await Promise.all([
      resolveAddress(home, member.home),
      resolveAddress(work, member.work),
    ]);
    if (homeAddr === null) errs.home = 'members.addressNotFound';
    if (workAddr === null) errs.work = 'members.addressNotFound';
    const parsed = memberEditSchema.safeParse({
      name,
      email,
      phone,
      ...(avatar && { avatar }),
      ...(color && { color }),
      ...(homeAddr && { home: homeAddr }),
      ...(workAddr && { work: workAddr }),
    });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as Field;
        errs[key] = FIELD_ERROR[key] ?? 'common.error';
      }
    }
    if (Object.keys(errs).length > 0 || !parsed.success) {
      setErrors(errs);
      setSaving(false);
      return;
    }
    try {
      await membersRepo.update(member.id, parsed.data);
      onClose();
    } catch {
      setErrors({ form: 'common.error' });
      setSaving(false);
    }
  }

  const err = (f: Field) =>
    errors[f] && (
      <span className="field-error" id={`err-${f}`}>
        {t(errors[f])}
      </span>
    );
  const input = (
    id: Field,
    label: string,
    value: string,
    set: (v: string) => void,
    type = 'text',
    address = false,
  ) => (
    <div className="field">
      <label htmlFor={`f-${id}`}>{label}</label>
      <input
        id={`f-${id}`}
        type={type}
        value={value}
        onChange={(e) => set(e.target.value)}
        aria-invalid={!!errors[id]}
        aria-describedby={errors[id] ? `err-${id}` : undefined}
        {...(address && { autoComplete: 'off' })}
      />
      {address && <AddressSuggestions text={value} onPick={set} />}
      {err(id)}
    </div>
  );

  if (inviting) return <InviteDialog member={member} onClose={() => setInviting(false)} />;

  return (
    <Dialog title={member.name} onClose={onClose}>
      <form onSubmit={(e) => void save(e)} noValidate>
        {cropping ? (
          <AvatarCropper
            file={cropping}
            onDone={(url) => {
              setAvatar(url);
              setCropping(null);
            }}
            onCancel={() => setCropping(null)}
          />
        ) : (
          <div className="field avatar-field">
            <Avatar
              src={avatar}
              name={name || member.name}
              size={96}
              color={memberColor({ id: member.id, color })}
            />
            <label className="big-button secondary">
              <span aria-hidden="true">📷</span> {t('members.choosePhoto')}
              <input
                type="file"
                accept="image/*"
                className="visually-hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) setCropping(file);
                  e.target.value = ''; // choosing the same photo again still opens the cropper
                }}
              />
            </label>
          </div>
        )}
        {input('name', t('members.name'), name, setName)}
        <fieldset className="field color-field">
          <legend>{t('members.color')}</legend>
          <div className="swatches">
            {MEMBER_COLORS.map((c) => (
              <label
                key={c.hex}
                className="swatch"
                style={{ background: c.hex }}
                title={t(`colors.${c.key}`)}
              >
                <input
                  type="radio"
                  name="member-color"
                  className="visually-hidden"
                  aria-label={t(`colors.${c.key}`)}
                  checked={memberColor({ id: member.id, color }) === c.hex}
                  onChange={() => setColor(c.hex)}
                />
              </label>
            ))}
          </div>
        </fieldset>
        {input('home', `🏠 ${t('members.home')}`, home, setHome, 'text', true)}
        {input('work', `💼 ${t('members.work')}`, work, setWork, 'text', true)}
        {input('phone', t('members.phone'), phone, setPhone, 'tel')}
        {input('email', t('members.email'), email, setEmail, 'email')}
        {err('form')}
        <div className="button-row">
          <BigButton type="submit" icon="💾" disabled={saving}>
            {t('common.save')}
          </BigButton>
          <BigButton variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </BigButton>
        </div>
      </form>
      <hr />
      <div className="button-row">
        {member.status === 'active' ? (
          // The link holds the phone's password: a new one disconnects OwnTracks until reconnected.
          <ConfirmButton
            icon="✉️"
            label={t('members.resendInvite')}
            question={t('members.resendWarning', { name: member.name })}
            onConfirm={() => setInviting(true)}
          />
        ) : (
          <BigButton variant="secondary" icon="✉️" onClick={() => setInviting(true)}>
            {t('members.resendInvite')}
          </BigButton>
        )}
      </div>
      <hr />
      <ConfirmButton
        label={t('members.remove')}
        question={t('members.removeConfirm', { name: member.name })}
        onConfirm={async () => {
          await membersRepo.remove(member.id);
          onClose();
        }}
      />
    </Dialog>
  );
}
