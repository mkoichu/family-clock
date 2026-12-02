import type { Member } from '@family-clock/shared';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '../../i18n';

const update = vi.fn(async () => {});
const remove = vi.fn(async () => {});
vi.mock('../data/repos', () => ({ membersRepo: { update, remove } }));
const geocode = vi.fn(async (address: string) => ({ address, lat: 32, lng: 34 }));
vi.mock('../map/geocoder', () => ({ useGeocoder: () => geocode }));

vi.mock('../invite/InviteDialog', () => ({
  InviteDialog: ({ member }: { member: { name: string } }) => <div>invite dialog for {member.name}</div>,
}));
const { MemberEditor } = await import('./MemberEditor');

const anya: Member = { id: 'a', name: 'Аня', status: 'active', phone: '+972 50 000 0000' };
const onClose = vi.fn();

beforeEach(() => {
  update.mockClear();
  remove.mockClear();
  onClose.mockClear();
  geocode.mockClear();
});

const setField = async (label: RegExp, value: string) => {
  const input = screen.getByLabelText(label);
  await userEvent.clear(input);
  if (value) await userEvent.type(input, value);
};

describe('MemberEditor', () => {
  it('shows a field error for an invalid phone and does not save', async () => {
    render(<MemberEditor member={anya} onClose={onClose} />);
    await setField(/Телефон/, 'call me');
    await userEvent.click(screen.getByRole('button', { name: /Сохранить/ }));
    expect(screen.getByText('Неверный номер телефона')).toBeInTheDocument();
    expect(update).not.toHaveBeenCalled();
  });

  it('shows a field error for an empty name', async () => {
    render(<MemberEditor member={anya} onClose={onClose} />);
    await setField(/Имя/, '');
    await userEvent.click(screen.getByRole('button', { name: /Сохранить/ }));
    expect(screen.getByText('Введите имя (до 60 букв)')).toBeInTheDocument();
    expect(update).not.toHaveBeenCalled();
  });

  it('save calls membersRepo.update with trimmed values and closes', async () => {
    render(<MemberEditor member={anya} onClose={onClose} />);
    await setField(/Имя/, '  Анна  ');
    await setField(/Эл. почта/, ' Anna@Mail.com ');
    await userEvent.click(screen.getByRole('button', { name: /Сохранить/ }));
    expect(update).toHaveBeenCalledWith('a', {
      name: 'Анна',
      email: 'anna@mail.com',
      phone: '+972 50 000 0000',
    });
    expect(onClose).toHaveBeenCalled();
  });

  it('picking a color saves it', async () => {
    render(<MemberEditor member={anya} onClose={onClose} />);
    await userEvent.click(screen.getByRole('radio', { name: 'Бордовый' }));
    expect(screen.getByRole('radio', { name: 'Бордовый' })).toBeChecked();
    await userEvent.click(screen.getByRole('button', { name: /Сохранить/ }));
    expect(update).toHaveBeenCalledWith('a', expect.objectContaining({ color: '#7a1f2b' }));
  });

  it('geocodes a typed home address on save', async () => {
    render(<MemberEditor member={anya} onClose={onClose} />);
    await setField(/Дом/, 'Herzl 1, Tel Aviv');
    await userEvent.click(screen.getByRole('button', { name: /Сохранить/ }));
    expect(geocode).toHaveBeenCalledWith('Herzl 1, Tel Aviv');
    expect(update).toHaveBeenCalledWith(
      'a',
      expect.objectContaining({ home: { address: 'Herzl 1, Tel Aviv', lat: 32, lng: 34 } }),
    );
  });

  it('an address that cannot be found blocks saving', async () => {
    geocode.mockResolvedValueOnce(null as never);
    render(<MemberEditor member={anya} onClose={onClose} />);
    await setField(/Работа/, 'nowhere');
    await userEvent.click(screen.getByRole('button', { name: /Сохранить/ }));
    expect(screen.getByText('Адрес не найден')).toBeInTheDocument();
    expect(update).not.toHaveBeenCalled();
  });

  it('delete needs confirmation', async () => {
    render(<MemberEditor member={anya} onClose={onClose} />);
    await userEvent.click(screen.getByRole('button', { name: /Удалить из семьи/ }));
    expect(remove).not.toHaveBeenCalled();
    expect(screen.getByText(/Удалить Аня из семьи\?/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Да' }));
    expect(remove).toHaveBeenCalledWith('a');
    expect(onClose).toHaveBeenCalled();
  });
});

describe('MemberEditor re-invite', () => {
  it('"Send the invitation again" opens the invite dialog for someone not sharing yet', async () => {
    render(<MemberEditor member={{ ...anya, status: 'invited' }} onClose={onClose} />);
    await userEvent.click(screen.getByRole('button', { name: /Отправить приглашение снова/ }));
    expect(screen.getByText('invite dialog for Аня')).toBeInTheDocument();
  });

  it('for someone already sharing, warns that a new link disconnects their phone', async () => {
    render(<MemberEditor member={anya} onClose={onClose} />);
    await userEvent.click(screen.getByRole('button', { name: /Отправить приглашение снова/ }));
    expect(screen.queryByText('invite dialog for Аня')).toBeNull();
    expect(screen.getByText(/отключит телефон/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Да' }));
    expect(screen.getByText('invite dialog for Аня')).toBeInTheDocument();
  });
});
