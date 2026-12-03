import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '../../i18n';

const suggest = vi.fn(async (text: string) => [`${text} 5, Хайфа`, `${text} 7, Тель-Авив`]);
vi.mock('./geocoder', () => ({ useAddressSuggest: () => suggest }));
const { AddressSuggestions } = await import('./AddressSuggestions');

function Field({ initial = '', onPick = () => {} }: { initial?: string; onPick?(s: string): void }) {
  const [text, setText] = useState(initial);
  return (
    <>
      <input aria-label="address" value={text} onChange={(e) => setText(e.target.value)} />
      <AddressSuggestions
        text={text}
        onPick={(s) => {
          setText(s);
          onPick(s);
        }}
      />
    </>
  );
}

beforeEach(() => suggest.mockClear());

describe('AddressSuggestions', () => {
  it('suggests addresses while typing; picking one fills the field and closes the list', async () => {
    const onPick = vi.fn();
    render(<Field onPick={onPick} />);
    await userEvent.type(screen.getByLabelText('address'), 'Герцль');
    await userEvent.click(await screen.findByRole('button', { name: /Герцль 5, Хайфа/ }));
    expect(onPick).toHaveBeenCalledWith('Герцль 5, Хайфа');
    expect(screen.getByLabelText('address')).toHaveValue('Герцль 5, Хайфа');
    expect(screen.queryByRole('button', { name: /Тель-Авив/ })).toBeNull();
  });

  it('asks only once typing pauses, and not for 1-2 letters', async () => {
    render(<Field />);
    await userEvent.type(screen.getByLabelText('address'), 'Ге');
    await new Promise((r) => setTimeout(r, 500));
    expect(suggest).not.toHaveBeenCalled();
    await userEvent.type(screen.getByLabelText('address'), 'рцль');
    await screen.findByRole('button', { name: /Хайфа/ });
    expect(suggest).toHaveBeenCalledTimes(1);
  });

  it('a saved address shows no suggestions until it is edited', async () => {
    render(<Field initial="Герцль 5, Хайфа" />);
    await new Promise((r) => setTimeout(r, 500));
    expect(suggest).not.toHaveBeenCalled();
  });
});
