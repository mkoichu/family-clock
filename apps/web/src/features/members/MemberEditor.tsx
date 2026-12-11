import { MAX_MEMBER_PLACES, memberEditSchema, type Address, type Member } from '@family-clock/shared';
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
import { IconPicker } from '../places/IconPicker';
import { PlaceSummary } from '../places/PlaceSummary';
import { RadiusOverride } from '../places/RadiusOverride';
import { usePlaceRadius } from '../data/FamilyData';
import { AvatarCropper } from './AvatarCropper';

type Field = 'name' | 'email' | 'phone' | 'home' | 'work' | 'places' | 'form';
const DEFAULT_ICON = '📍';
type OwnPlace = { id: string; name: string; address: string; icon: string; customRadiusM?: number };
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
  const [homeRadiusM, setHomeRadiusM] = useState(member.home?.customRadiusM);
  const [workRadiusM, setWorkRadiusM] = useState(member.work?.customRadiusM);
  const [own, setOwn] = useState<OwnPlace[]>(() =>
    (member.places ?? []).map(({ id, name, address, icon, customRadiusM }) => ({
      id,
      name,
      address,
      icon: icon ?? DEFAULT_ICON,
      customRadiusM,
    })),
  );
  const familyM = usePlaceRadius();
  // Which places are open for editing: a configured one shows as one line with ✏️, an empty one starts open.
  const [editing, setEditing] = useState<ReadonlySet<string>>(
    () => new Set([...(member.home ? [] : ['home']), ...(member.work ? [] : ['work'])]),
  );
  const setOpen = (key: string, open: boolean) =>
    setEditing((s) => {
      const next = new Set(s);
      if (open) next.add(key);
      else next.delete(key);
      return next;
    });
  const radiusLine = (m?: number) => (m ? `⭕ ${t('places.radius', { m })}` : undefined);
  const [moreOpen, setMoreOpen] = useState(false);
  const [source, setSource] = useState<File | null>(null); // the photo as chosen, to reframe it again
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

  /** The address as looked up (a kept one may carry the old radius) plus the radius chosen now. */
  const withRadius = ({ address, lat, lng }: Address, customRadiusM?: number) => ({
    address,
    lat,
    lng,
    ...(customRadiusM && { customRadiusM }),
  });

  /** Reframe: the photo as first chosen while it is still in hand, else the saved (already cropped) one. */
  async function reframe() {
    if (source) return setCropping(source);
    if (avatar) {
      try {
        const blob = await (await fetch(avatar)).blob();
        setCropping(new File([blob], 'avatar', { type: blob.type }));
      } catch {
        setErrors({ form: 'common.error' });
      }
    }
  }

  const changeOwn = (id: string, patch: Partial<OwnPlace>) =>
    setOwn((list) => list.map((p) => (p.id === id ? { ...p, ...patch } : p)));

  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    const errs: Partial<Record<Field, string>> = {};
    const filled = own
      .map((p) => ({ ...p, name: p.name.trim(), address: p.address.trim() }))
      .filter((p) => p.name || p.address); // a row left empty is just dropped
    if (filled.some((p) => !p.name || !p.address)) errs.places = 'members.placeIncomplete';
    const [homeAddr, workAddr, ...ownAddrs] = await Promise.all([
      resolveAddress(home, member.home),
      resolveAddress(work, member.work),
      ...filled.map((p) =>
        p.name && p.address
          ? resolveAddress(
              p.address,
              member.places?.find((k) => k.id === p.id),
            )
          : undefined,
      ),
    ]);
    if (homeAddr === null) errs.home = 'members.addressNotFound';
    if (workAddr === null) errs.work = 'members.addressNotFound';
    if (ownAddrs.includes(null)) errs.places = 'members.addressNotFound';
    const places = filled.flatMap((p, i) => {
      const a = ownAddrs[i];
      // Only the looked-up address from `a`: a kept one is the saved place, whose old name and radius must not win.
      if (!a) return [];
      const { address, lat, lng } = a;
      return [
        {
          id: p.id,
          name: p.name,
          icon: p.icon,
          address,
          lat,
          lng,
          ...(p.customRadiusM && { customRadiusM: p.customRadiusM }),
        },
      ];
    });
    const parsed = memberEditSchema.safeParse({
      name,
      email,
      phone,
      ...(avatar && { avatar }),
      ...(color && { color }),
      ...(homeAddr && { home: withRadius(homeAddr, homeRadiusM) }),
      ...(workAddr && { work: withRadius(workAddr, workRadiusM) }),
      ...(places.length > 0 && { places }),
    });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as Field;
        errs[key] = FIELD_ERROR[key] ?? 'common.error';
      }
    }
    if (Object.keys(errs).length > 0 || !parsed.success) {
      if (errs.phone || errs.email) setMoreOpen(true);
      // An error in a folded place opens it, so the message shows next to its fields.
      setEditing(
        (s) =>
          new Set([
            ...s,
            ...(['home', 'work'] as const).filter((k) => errs[k]),
            ...(errs.places ? own.map((p) => p.id) : []),
          ]),
      );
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
                  if (file) {
                    setSource(file);
                    setCropping(file);
                  }
                  e.target.value = ''; // choosing the same photo again still opens the cropper
                }}
              />
            </label>
            {avatar && (
              <BigButton variant="secondary" icon="✂️" onClick={() => void reframe()}>
                {t('members.reframe')}
              </BigButton>
            )}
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
        {(['home', 'work'] as const).map((key) => {
          const [text, setText, radius, setRadius] =
            key === 'home'
              ? ([home, setHome, homeRadiusM, setHomeRadiusM] as const)
              : ([work, setWork, workRadiusM, setWorkRadiusM] as const);
          const icon = key === 'home' ? '🏠' : '💼';
          return editing.has(key) ? (
            <div key={key} className="place-edit">
              {input(key, `${icon} ${t(`members.${key}`)}`, text, setText, 'text', true)}
              {text.trim() && (
                <>
                  <RadiusOverride
                    id={`${key}-radius`}
                    value={radius}
                    familyM={familyM}
                    onChange={setRadius}
                  />
                  <BigButton variant="secondary" icon="✔️" onClick={() => setOpen(key, false)}>
                    {t('places.done')}
                  </BigButton>
                </>
              )}
            </div>
          ) : (
            <PlaceSummary
              key={key}
              icon={icon}
              name={t(`members.${key}`)}
              address={text.trim() || t('places.notSet')}
              detail={radiusLine(radius)}
              onEdit={() => setOpen(key, true)}
            />
          );
        })}
        {own.map((p) =>
          editing.has(p.id) ? (
            <fieldset key={p.id} className="field own-place">
              <legend>
                {p.icon} {p.name || t('members.newPlace')}
              </legend>
              <div className="field">
                <label htmlFor={`pn-${p.id}`}>{t('places.name')}</label>
                <input
                  id={`pn-${p.id}`}
                  value={p.name}
                  maxLength={40}
                  onChange={(e) => changeOwn(p.id, { name: e.target.value })}
                />
              </div>
              <IconPicker value={p.icon} onChange={(icon) => changeOwn(p.id, { icon })} />
              <div className="field">
                <label htmlFor={`pa-${p.id}`}>{t('members.address')}</label>
                <input
                  id={`pa-${p.id}`}
                  value={p.address}
                  autoComplete="off"
                  onChange={(e) => changeOwn(p.id, { address: e.target.value })}
                />
                <AddressSuggestions text={p.address} onPick={(address) => changeOwn(p.id, { address })} />
              </div>
              <RadiusOverride
                id={`pr-${p.id}`}
                value={p.customRadiusM}
                familyM={familyM}
                onChange={(customRadiusM) => changeOwn(p.id, { customRadiusM })}
              />
              <div className="button-row">
                {p.name.trim() && p.address.trim() && (
                  <BigButton variant="secondary" icon="✔️" onClick={() => setOpen(p.id, false)}>
                    {t('places.done')}
                  </BigButton>
                )}
                <BigButton
                  variant="secondary"
                  icon="🗑️"
                  aria-label={t('members.removePlace', { name: p.name || t('members.newPlace') })}
                  onClick={() => setOwn((list) => list.filter((k) => k.id !== p.id))}
                >
                  {t('members.removePlaceShort')}
                </BigButton>
              </div>
            </fieldset>
          ) : (
            <PlaceSummary
              key={p.id}
              icon={p.icon}
              name={p.name}
              address={p.address}
              detail={radiusLine(p.customRadiusM)}
              onEdit={() => setOpen(p.id, true)}
            />
          ),
        )}
        {err('places')}
        {own.length < MAX_MEMBER_PLACES && (
          <BigButton
            variant="secondary"
            icon="➕"
            onClick={() => {
              const id = Math.random().toString(36).slice(2, 10);
              setOwn((l) => [...l, { id, name: '', address: '', icon: DEFAULT_ICON }]);
              setOpen(id, true);
            }}
          >
            {t('members.addPlace')}
          </BigButton>
        )}
        <details className="more-fields" open={moreOpen} onToggle={(e) => setMoreOpen(e.currentTarget.open)}>
          <summary>{t('members.contact')}</summary>
          {input('phone', t('members.phone'), phone, setPhone, 'tel')}
          {input('email', t('members.email'), email, setEmail, 'email')}
        </details>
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
