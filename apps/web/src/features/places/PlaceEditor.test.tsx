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
vi.mock('../map/geocoder', () => ({ useGeocoder: () => geocode }));

const { PlaceEditor } = await import('./PlaceEditor');
const onClose = vi.fn();

beforeEach(() => {
  create.mockClear();
  update.mockClear();
  onClose.mockClear();
});

describe('PlaceEditor', () => {
  it('radius slider defaults to 150 m', () => {
    render(<PlaceEditor onClose={onClose} />);
    expect(screen.getByRole('slider')).toHaveValue('150');
    expect(screen.getByText('Радиус: 150 м')).toBeInTheDocument();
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

  it('creates a place from a found address with the chosen icon', async () => {
    render(<PlaceEditor onClose={onClose} />);
    await userEvent.type(screen.getByLabelText('Название'), 'Пляж');
    await userEvent.click(screen.getByRole('radio', { name: '🏖️' }));
    await userEvent.type(screen.getByLabelText(/Адрес/), 'Beach road');
    await userEvent.click(screen.getByRole('button', { name: /Найти адрес/ }));
    await userEvent.click(screen.getByRole('button', { name: /Сохранить/ }));
    expect(create).toHaveBeenCalledWith({ name: 'Пляж', icon: '🏖️', lat: 32.1, lng: 34.8, radiusM: 150 });
    expect(onClose).toHaveBeenCalled();
  });

  it('edits an existing place with update', async () => {
    const place: Place = { id: 'p1', name: 'Пляж', icon: '🏖️', lat: 32, lng: 34, radiusM: 300 };
    render(<PlaceEditor place={place} onClose={onClose} />);
    expect(screen.getByRole('slider')).toHaveValue('300');
    await userEvent.click(screen.getByRole('button', { name: /Сохранить/ }));
    expect(update).toHaveBeenCalledWith('p1', { name: 'Пляж', icon: '🏖️', lat: 32, lng: 34, radiusM: 300 });
  });

  it('offers 24 preset icons', () => {
    render(<PlaceEditor onClose={onClose} />);
    expect(screen.getAllByRole('radio')).toHaveLength(24);
  });
});

describe('PlaceEditor map picking', () => {
  it('tapping the map sets the location and previews the radius circle', async () => {
    render(<PlaceEditor onClose={onClose} />);
    await userEvent.type(screen.getByLabelText('Название'), 'Дом Ани');
    await userEvent.click(screen.getByRole('button', { name: /Нажмите на карту/ }));
    expect(screen.getByTestId('circle')).toHaveTextContent('circle 150 m');
    await userEvent.click(screen.getByRole('button', { name: /Сохранить/ }));
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ lat: 32.0809, lng: 34.7806, radiusM: 150 }),
    );
  });
});
