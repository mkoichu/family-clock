import type { ClockSlot } from '@family-clock/shared';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import '../../i18n';
import { ClockFace, slotKey } from './ClockFace';

const dial: ClockSlot[] = [
  { kind: 'home' },
  { kind: 'work' },
  { kind: 'place', placeId: 'a' },
  { kind: 'place', placeId: 'b' },
  { kind: 'travel' },
  { kind: 'lost' },
];
const labels = Object.fromEntries(dial.map((s, i) => [slotKey(s), { icon: '⭐', text: `Slot ${i}` }]));

describe('ClockFace', () => {
  it('renders a rim label for every dial slot (6 for 2 places)', () => {
    render(<ClockFace dial={dial} labels={labels} hands={[]} onSelect={() => {}} />);
    for (let i = 0; i < 6; i++) expect(screen.getByText(`Slot ${i}`)).toBeInTheDocument();
  });

  it('rotates a hand to its angle', () => {
    render(
      <ClockFace
        dial={dial}
        labels={labels}
        hands={[{ id: 'm', name: 'Аня', angle: 60 }]}
        onSelect={() => {}}
      />,
    );
    const hand = screen.getByRole('button', { name: /Аня/ });
    expect(hand.getAttribute('style')).toContain('rotate(60deg)');
  });

  it('a hand is a keyboard-operable button that selects the member', async () => {
    const onSelect = vi.fn();
    render(
      <ClockFace
        dial={dial}
        labels={labels}
        hands={[{ id: 'm', name: 'Аня', angle: 0 }]}
        onSelect={onSelect}
      />,
    );
    screen.getByRole('button', { name: /Аня/ }).focus();
    await userEvent.keyboard('{Enter}');
    expect(onSelect).toHaveBeenCalledWith('m');
  });
});
