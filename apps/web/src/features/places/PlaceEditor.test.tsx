import type { Place } from '@family-clock/shared';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '../../i18n';

const create = vi.fn(async () => 'new');
const update = vi.fn(async () => {});
const remove = vi.fn(async () => {});
vi.mock('../data/repos', () => ({ placesRepo: { create, update, remove } }));
const geocode = vi.fn(async (address: string) => ({ address, lat: 32.1, lng: 34.8 }));
const suggest = async (text: string) => [`${text} 5, Хайфа`];
vi.mock('../map/geocoder', () => ({ useGeocoder: () => geocode, useAddressSuggest: () => suggest }));

vi.mock('./EmojiSearch', () => ({
  EmojiSearch: ({ onPick }: { onPick(e: string): void }) => (
    <button type="button" onClick={() => onPick('👨‍👩‍👧‍👦')}>
      library
    </button>
  ),
}));

const { PlaceEditor } = await import('./PlaceEditor');
const onClose = vi.fn();

beforeEach(() => {
  create.mockClear();
  update.mockClear();
  onClose.mockClear();
});

describe('PlaceEditor', () => {
  it('uses the family radius until "own radius" is ticked; then its slider value is saved', async () => {
    const place: Place = { id: 'p1', name: 'Дача', icon: '🏖️', lat: 32, lng: 34 };
    render(<PlaceEditor place={place} onClose={onClose} />);
    expect(screen.queryByRole('slider')).toBeNull();
    await userEvent.click(screen.getByRole('checkbox', { name: /Свой радиус/ }));
    expect(screen.getByRole('slider')).toHaveValue('150'); // starts at the family radius
    await userEvent.click(screen.getByRole('button', { name: /Сохранить/ }));
    expect(update).toHaveBeenCalledWith('p1', expect.objectContaining({ customRadiusM: 150 }));
  });

  it('unticking "own radius" drops it, so the family radius applies again', async () => {
    const place: Place = { id: 'p1', name: 'Дача', icon: '🏖️', lat: 32, lng: 34, customRadiusM: 500 };
    render(<PlaceEditor place={place} onClose={onClose} />);
    expect(screen.getByRole('slider')).toHaveValue('500');
    await userEvent.click(screen.getByRole('checkbox', { name: /Свой радиус/ }));
    await userEvent.click(screen.getByRole('button', { name: /Сохранить/ }));
    expect(update).toHaveBeenCalledWith(
      'p1',
      expect.not.objectContaining({ customRadiusM: expect.anything() }),
    );
  });

  it('blocks saving without a location', async () => {
    render(<PlaceEditor onClose={onClose} />);
    await userEvent.type(screen.getByLabelText('Название'), 'Пляж');
    await userEvent.click(screen.getByRole('button', { name: /Сохранить/ }));
    expect(screen.getByText(/Выберите место на карте/)).toBeInTheDocument();
    expect(create).not.toHaveBeenCalled();
  });

  it('blocks saving without a name', async () => {
    render(<PlaceEditor onClose={onClose} />);
    await userEvent.type(screen.getByLabelText(/Адрес/), 'Beach road');
    await userEvent.click(screen.getByRole('button', { name: /Найти адрес/ }));
    await userEvent.click(screen.getByRole('button', { name: /Сохранить/ }));
    expect(screen.getByText(/Введите название/)).toBeInTheDocument();
    expect(create).not.toHaveBeenCalled();
  });

  it('creates a place from a found address with the chosen icon, keeping the address to show', async () => {
    render(<PlaceEditor onClose={onClose} />);
    await userEvent.type(screen.getByLabelText('Название'), 'Пляж');
    await userEvent.click(screen.getByRole('button', { name: 'library' }));
    await userEvent.type(screen.getByLabelText(/Адрес/), 'Beach road');
    await userEvent.click(screen.getByRole('button', { name: /Найти адрес/ }));
    await userEvent.click(screen.getByRole('button', { name: /Сохранить/ }));
    expect(create).toHaveBeenCalledWith({
      name: 'Пляж',
      icon: '👨‍👩‍👧‍👦',
      address: 'Beach road',
      lat: 32.1,
      lng: 34.8,
    });
    expect(onClose).toHaveBeenCalled();
  });

  it('picking an address suggestion finds it at once', async () => {
    render(<PlaceEditor onClose={onClose} />);
    await userEvent.type(screen.getByLabelText(/Адрес/), 'Герцль');
    await userEvent.click(await screen.findByRole('button', { name: /Герцль 5, Хайфа/ }));
    expect(geocode).toHaveBeenLastCalledWith('Герцль 5, Хайфа');
    expect(await screen.findByText(/Найдено: Герцль 5, Хайфа/)).toBeInTheDocument();
  });

  it('an icon from the emoji library is selected and saved, even a long family emoji', async () => {
    const place: Place = { id: 'p1', name: 'Дача', icon: '🏖️', lat: 32, lng: 34, radiusM: 300 };
    render(<PlaceEditor place={place} onClose={onClose} />);
    await userEvent.click(screen.getByRole('button', { name: 'library' }));
    expect(screen.getByRole('img', { name: 'Значок: 👨‍👩‍👧‍👦' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Сохранить/ }));
    expect(update).toHaveBeenCalledWith('p1', expect.objectContaining({ icon: '👨‍👩‍👧‍👦' }));
  });

  it('edits an existing place with update', async () => {
    const place: Place = { id: 'p1', name: 'Пляж', icon: '🏖️', lat: 32, lng: 34, radiusM: 300 };
    render(<PlaceEditor place={place} onClose={onClose} />);
    await userEvent.click(screen.getByRole('button', { name: /Сохранить/ }));
    // A legacy per-place radius is dropped on save.
    expect(update).toHaveBeenCalledWith('p1', { name: 'Пляж', icon: '🏖️', lat: 32, lng: 34 });
  });

  it('shows the chosen icon and one button to the emoji library, no preset grid', () => {
    render(<PlaceEditor onClose={onClose} />);
    expect(screen.getByRole('img', { name: 'Значок: 📍' })).toBeInTheDocument();
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
  });

  it('a place picked on the map drops the old looked-up address', async () => {
    const place: Place = { id: 'p1', name: 'Дача', icon: '🏖️', lat: 32, lng: 34, address: 'Старый адрес' };
    render(<PlaceEditor place={place} onClose={onClose} />);
    await userEvent.click(screen.getByRole('button', { name: /Нажмите на карту/ }));
    await userEvent.click(screen.getByRole('button', { name: /Сохранить/ }));
    expect(update).toHaveBeenCalledWith('p1', expect.not.objectContaining({ address: expect.anything() }));
  });
});

describe('PlaceEditor map picking', () => {
  it('tapping the map sets the location and previews the radius circle', async () => {
    render(<PlaceEditor onClose={onClose} />);
    await userEvent.type(screen.getByLabelText('Название'), 'Дом Ани');
    await userEvent.click(screen.getByRole('button', { name: /Нажмите на карту/ }));
    expect(screen.getByTestId('circle')).toHaveTextContent('circle 150 m');
    await userEvent.click(screen.getByRole('button', { name: /Сохранить/ }));
    expect(create).toHaveBeenCalledWith({
      name: 'Дом Ани',
      icon: expect.any(String),
      lat: 32.0809,
      lng: 34.7806,
    });
  });
});
