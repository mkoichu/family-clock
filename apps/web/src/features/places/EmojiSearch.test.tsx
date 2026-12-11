import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import '../../i18n';

const made: { locale: string; dataSource: string }[] = [];
vi.mock('emoji-picker-element', () => ({
  Picker: class {
    constructor(opts: { locale: string; dataSource: string }) {
      made.push(opts);
      const el = document.createElement('div');
      el.setAttribute('data-testid', 'picker');
      return el;
    }
  },
}));
const { EmojiSearch } = await import('./EmojiSearch');

describe('EmojiSearch', () => {
  it('opens the full emoji library (served by us, in Russian) and returns the chosen emoji', async () => {
    const onPick = vi.fn();
    render(<EmojiSearch onPick={onPick} />);
    expect(screen.queryByTestId('picker')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /Выбрать значок/ }));
    const picker = await screen.findByTestId('picker');
    expect(made[0]).toMatchObject({ locale: 'ru', dataSource: expect.stringMatching(/data\.json/) });
    picker.dispatchEvent(new CustomEvent('emoji-click', { detail: { unicode: '🦄' } }));
    expect(onPick).toHaveBeenCalledWith('🦄');
    await waitFor(() => expect(screen.queryByTestId('picker')).toBeNull());
  });
});
