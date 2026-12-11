import type { Member } from '@family-clock/shared';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '../../i18n';

const update = vi.fn(async () => {});
const remove = vi.fn(async () => {});
vi.mock('../data/repos', () => ({ membersRepo: { update, remove } }));
const geocode = vi.fn(async (address: string) => ({ address, lat: 32, lng: 34 }));
const suggest = async (text: string) => [`${text} 5, Хайфа`];
vi.mock('../map/geocoder', () => ({ useGeocoder: () => geocode, useAddressSuggest: () => suggest }));

vi.mock('../places/EmojiSearch', () => ({
  EmojiSearch: ({ onPick }: { onPick(e: string): void }) => (
    <button type="button" onClick={() => onPick('🏋️')}>
      library
    </button>
  ),
}));
vi.mock('../invite/InviteDialog', () => ({
  InviteDialog: ({ member }: { member: { name: string } }) => <div>invite dialog for {member.name}</div>,
}));
vi.mock('./AvatarCropper', () => ({
  AvatarCropper: ({ file, onDone }: { file: File; onDone(url: string): void }) => (
    <button type="button" onClick={() => onDone('data:image/webp;base64,CROP')}>
      crop {file.name}
    </button>
  ),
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
  it('home and work come before phone and email', () => {
    render(<MemberEditor member={anya} onClose={onClose} />);
    const labels = [...document.querySelectorAll('.field > label')].map((l) => l.textContent);
    const at = (re: RegExp) => labels.findIndex((l) => re.test(l ?? ''));
    expect(at(/Дом/)).toBeLessThan(at(/Телефон/));
    expect(at(/Работа/)).toBeLessThan(at(/Эл. почта/));
  });

  it('phone and email are tucked into a folded section, and open if one of them is invalid', async () => {
    render(<MemberEditor member={anya} onClose={onClose} />);
    const more = screen.getByText('Телефон и почта').closest('details')!;
    expect(more).not.toHaveAttribute('open');
    await setField(/Телефон/, 'call me');
    await userEvent.click(screen.getByRole('button', { name: /Сохранить/ }));
    expect(more).toHaveAttribute('open');
    expect(screen.getByText('Неверный номер телефона')).toBeVisible();
  });

  it('a photo can be reframed without choosing it again: first from the original, later from the saved one', async () => {
    const { unmount } = render(<MemberEditor member={anya} onClose={onClose} />);
    expect(screen.queryByRole('button', { name: /Изменить кадр/ })).toBeNull(); // no photo yet
    await userEvent.upload(
      screen.getByLabelText(/Выбрать фото/),
      new File(['x'], 'me.jpg', { type: 'image/jpeg' }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'crop me.jpg' }));
    await userEvent.click(screen.getByRole('button', { name: /Изменить кадр/ }));
    expect(screen.getByRole('button', { name: 'crop me.jpg' })).toBeInTheDocument(); // the original file again
    unmount();

    const saved = 'data:image/webp;base64,AAAA';
    render(<MemberEditor member={{ ...anya, avatar: saved }} onClose={onClose} />);
    await userEvent.click(screen.getByRole('button', { name: /Изменить кадр/ }));
    expect(await screen.findByRole('button', { name: /crop avatar/ })).toBeInTheDocument();
  });

  it('home and work suggest addresses while typing', async () => {
    render(<MemberEditor member={anya} onClose={onClose} />);
    await userEvent.type(screen.getByLabelText(/Работа/), 'Герцль');
    await userEvent.click(await screen.findByRole('button', { name: /Герцль 5, Хайфа/ }));
    expect(screen.getByLabelText(/Работа/)).toHaveValue('Герцль 5, Хайфа');
  });

  it('a chosen photo is framed in the cropper first, then saved', async () => {
    render(<MemberEditor member={anya} onClose={onClose} />);
    await userEvent.upload(
      screen.getByLabelText(/Выбрать фото/),
      new File(['x'], 'me.jpg', { type: 'image/jpeg' }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'crop me.jpg' }));
    expect(screen.queryByRole('button', { name: /crop/ })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /Сохранить/ }));
    expect(update).toHaveBeenCalledWith(
      'a',
      expect.objectContaining({ avatar: 'data:image/webp;base64,CROP' }),
    );
  });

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

  describe('places of their own', () => {
    const gym = { id: 'g1', name: 'Спортзал', address: 'Herzl 1', lat: 31, lng: 35 };
    const edit = (name: string) => userEvent.click(screen.getByRole('button', { name: `Изменить: ${name}` }));

    it('come below home and work; add one with a name and an address, geocoded on save', async () => {
      render(<MemberEditor member={anya} onClose={onClose} />);
      await userEvent.click(screen.getByRole('button', { name: /Добавить место/ }));
      await userEvent.type(screen.getByLabelText('Название'), 'Спортзал');
      await userEvent.type(screen.getByLabelText('Адрес'), 'Herzl 1');
      await userEvent.click(screen.getByRole('button', { name: /Сохранить/ }));
      expect(geocode).toHaveBeenCalledWith('Herzl 1');
      expect(update).toHaveBeenCalledWith(
        'a',
        expect.objectContaining({
          places: [
            { id: expect.any(String), name: 'Спортзал', icon: '📍', address: 'Herzl 1', lat: 32, lng: 34 },
          ],
        }),
      );
      const labels = [...document.querySelectorAll('.field label')].map((l) => l.textContent ?? '');
      expect(labels.findIndex((l) => /Работа/.test(l))).toBeLessThan(labels.indexOf('Название'));
    });

    it('a saved place keeps its coordinates while its address is unchanged', async () => {
      render(<MemberEditor member={{ ...anya, places: [gym] }} onClose={onClose} />);
      expect(screen.queryByLabelText('Название')).toBeNull(); // folded: one line with ✏️
      expect(screen.getByText('Herzl 1')).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: /Сохранить/ }));
      expect(geocode).not.toHaveBeenCalled();
      expect(update).toHaveBeenCalledWith('a', expect.objectContaining({ places: [{ ...gym, icon: '📍' }] }));
    });

    it('a renamed place keeps its address but saves the new name', async () => {
      render(<MemberEditor member={{ ...anya, places: [gym] }} onClose={onClose} />);
      await edit('Спортзал');
      await userEvent.clear(screen.getByLabelText('Название'));
      await userEvent.type(screen.getByLabelText('Название'), 'Бассейн');
      await userEvent.click(screen.getByRole('button', { name: /Сохранить/ }));
      expect(update).toHaveBeenCalledWith(
        'a',
        expect.objectContaining({ places: [{ ...gym, name: 'Бассейн', icon: '📍' }] }),
      );
    });

    it('a place can have its own radius instead of the family one, and drop it again', async () => {
      const { unmount } = render(<MemberEditor member={{ ...anya, places: [gym] }} onClose={onClose} />);
      await edit('Спортзал');
      await userEvent.click(screen.getByRole('checkbox', { name: /Свой радиус/ }));
      await userEvent.click(screen.getByRole('button', { name: /Сохранить/ }));
      expect(update).toHaveBeenLastCalledWith(
        'a',
        expect.objectContaining({ places: [{ ...gym, icon: '📍', customRadiusM: 150 }] }),
      );
      unmount();
      render(
        <MemberEditor member={{ ...anya, places: [{ ...gym, customRadiusM: 400 }] }} onClose={onClose} />,
      );
      expect(screen.getByText('⭕ Радиус: 400 м')).toBeInTheDocument(); // shown on the folded line
      await edit('Спортзал');
      expect(screen.getByRole('slider')).toHaveValue('400');
      await userEvent.click(screen.getByRole('checkbox', { name: /Свой радиус/ }));
      await userEvent.click(screen.getByRole('button', { name: /Сохранить/ }));
      expect(update).toHaveBeenLastCalledWith(
        'a',
        expect.objectContaining({ places: [{ ...gym, icon: '📍' }] }),
      );
    });

    it('home and work each offer their own radius once they have an address', async () => {
      const home = { address: 'Дом', lat: 32, lng: 34.8 };
      const work = { address: 'Офис', lat: 32.1, lng: 34.9, customRadiusM: 600 };
      render(<MemberEditor member={anya} onClose={onClose} />);
      expect(screen.queryByRole('checkbox', { name: /Свой радиус/ })).toBeNull(); // no address yet
      cleanup();
      render(<MemberEditor member={{ ...anya, home, work }} onClose={onClose} />);
      await edit('Дом');
      await edit('Работа');
      const [homeBox, workBox] = screen.getAllByRole('checkbox', { name: /Свой радиус/ });
      expect(homeBox).not.toBeChecked();
      expect(workBox).toBeChecked();
      expect(screen.getByRole('slider')).toHaveValue('600');
      await userEvent.click(homeBox!); // home: own radius, starting at the family one
      await userEvent.click(workBox!); // work: back to the family radius
      await userEvent.click(screen.getByRole('button', { name: /Сохранить/ }));
      expect(update).toHaveBeenLastCalledWith(
        'a',
        expect.objectContaining({
          home: { ...home, customRadiusM: 150 },
          work: { address: 'Офис', lat: 32.1, lng: 34.9 },
        }),
      );
    });

    it('each place has its own icon, picked from the emoji library', async () => {
      render(<MemberEditor member={{ ...anya, places: [gym] }} onClose={onClose} />);
      await edit('Спортзал');
      await userEvent.click(screen.getByRole('button', { name: 'library' }));
      await userEvent.click(screen.getByRole('button', { name: /Сохранить/ }));
      expect(update).toHaveBeenCalledWith('a', expect.objectContaining({ places: [{ ...gym, icon: '🏋️' }] }));
    });

    it('"Done" folds a place back to one line; empty home and work start open', async () => {
      render(<MemberEditor member={{ ...anya, places: [gym] }} onClose={onClose} />);
      expect(screen.getByLabelText(/Дом/)).toHaveValue(''); // nothing set yet: open
      await edit('Спортзал');
      await userEvent.click(screen.getByRole('button', { name: /Готово/ }));
      expect(screen.queryByLabelText('Название')).toBeNull();
      expect(screen.getByRole('button', { name: 'Изменить: Спортзал' })).toBeInTheDocument();
    });

    it('can be removed, and a row left empty is ignored', async () => {
      render(<MemberEditor member={{ ...anya, places: [gym] }} onClose={onClose} />);
      await edit('Спортзал');
      await userEvent.click(screen.getByRole('button', { name: /Убрать место «Спортзал»/ }));
      expect(screen.queryByLabelText('Название')).toBeNull();
      await userEvent.click(screen.getByRole('button', { name: /Добавить место/ }));
      await userEvent.click(screen.getByRole('button', { name: /Сохранить/ }));
      expect(update).toHaveBeenCalledWith('a', expect.not.objectContaining({ places: expect.anything() }));
    });

    it('need both a name and an address; an unknown address blocks saving', async () => {
      render(<MemberEditor member={anya} onClose={onClose} />);
      await userEvent.click(screen.getByRole('button', { name: /Добавить место/ }));
      await userEvent.type(screen.getByLabelText('Название'), 'Спортзал');
      await userEvent.click(screen.getByRole('button', { name: /Сохранить/ }));
      expect(screen.getByText('Укажите название и адрес места')).toBeInTheDocument();
      expect(update).not.toHaveBeenCalled();
      geocode.mockResolvedValueOnce(null as never);
      await userEvent.type(screen.getByLabelText('Адрес'), 'nowhere');
      await userEvent.click(screen.getByRole('button', { name: /Сохранить/ }));
      expect(screen.getByText('Адрес не найден')).toBeInTheDocument();
      expect(update).not.toHaveBeenCalled();
    });

    it('at most 10 places', async () => {
      const ten = Array.from({ length: 10 }, (_, i) => ({ ...gym, id: `g${i}` }));
      render(<MemberEditor member={{ ...anya, places: ten }} onClose={onClose} />);
      expect(screen.queryByRole('button', { name: /Добавить место/ })).toBeNull();
    });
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
