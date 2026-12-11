import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import '../../i18n';
import { ClockFace } from './ClockFace';
import type { ClockHand, DialSlot } from './model';

const dial: DialSlot[] = [
  { key: 'home', icon: '🏠', lines: ['Дома'], title: 'Дома' },
  { key: 'work', icon: '💼', lines: ['На работе'], title: 'На работе' },
  {
    key: 'at:IT|Италия, Рим|Колизей',
    icon: '✈️',
    lines: ['Италия, Рим', 'Колизей и Римский форум'],
    title: 'Италия, Рим · Колизей и Римский форум',
  },
];
const hand = (id: string, name: string, extra: Partial<ClockHand> = {}): ClockHand => ({
  id,
  name,
  color: '#7a1f2b',
  angle: 0,
  length: 200,
  stale: false,
  title: `${name} — Дома`,
  ...extra,
});

describe('ClockFace', () => {
  it('shows every slot with its lines, shortened, and the full text as a tooltip', () => {
    const { container } = render(<ClockFace dial={dial} hands={[]} onSelect={() => {}} />);
    expect(screen.getByText('Италия, Рим')).toBeInTheDocument();
    expect(screen.getByText(/^Колизей и Ри.*…$/)).toBeInTheDocument();
    const titles = [...container.querySelectorAll('.clock-slot > title')].map((t) => t.textContent);
    expect(titles).toContain('Италия, Рим · Колизей и Римский форум');
  });

  it('a hand shows the first name, the full name and place as a tooltip, in its color', () => {
    render(
      <ClockFace dial={dial} hands={[hand('m', 'Александра Койху', { angle: 60 })]} onSelect={() => {}} />,
    );
    const el = screen.getByRole('button', { name: /Александра Койху — Дома/ });
    expect(el.getAttribute('style')).toContain('rotate(60deg)');
    expect(el.querySelector('title')!.textContent).toBe('Александра Койху — Дома');
    expect(el.querySelector('.hand-name')!.textContent).toBe('Александра');
    expect(el.querySelector('circle')!.getAttribute('fill')).toBe('#7a1f2b');
  });

  it('draws every stick before any face, so no hand ever covers a photo or a name', () => {
    const { container } = render(
      <ClockFace
        dial={dial}
        hands={[hand('a', 'Боря', { angle: -10 }), hand('b', 'Миша'), hand('c', 'Юля', { angle: 10 })]}
        onSelect={() => {}}
      />,
    );
    const layers = [...container.querySelectorAll('.clock-stick, .clock-hand')].map((g) => g.classList[0]);
    expect(layers).toEqual([
      'clock-stick',
      'clock-stick',
      'clock-stick',
      'clock-hand',
      'clock-hand',
      'clock-hand',
    ]);
  });

  it('a hand with an old fix looks like any other (a still phone reports rarely)', () => {
    render(<ClockFace dial={dial} hands={[hand('m', 'Аня', { stale: true })]} onSelect={() => {}} />);
    expect(screen.getByRole('button', { name: /Аня/ })).not.toHaveClass('stale');
  });

  it('hovering a hand brings it to the front', () => {
    render(<ClockFace dial={dial} hands={[hand('a', 'Аня'), hand('b', 'Боря')]} onSelect={() => {}} />);
    const names = () => screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'));
    expect(names()[1]).toMatch(/Боря/);
    fireEvent.mouseEnter(screen.getByRole('button', { name: /Аня/ }));
    expect(names()[1]).toMatch(/Аня/);
  });

  it('a hand is a keyboard-operable button that selects the member', async () => {
    const onSelect = vi.fn();
    render(<ClockFace dial={dial} hands={[hand('m', 'Аня')]} onSelect={onSelect} />);
    screen.getByRole('button', { name: /Аня/ }).focus();
    await userEvent.keyboard('{Enter}');
    expect(onSelect).toHaveBeenCalledWith('m');
  });
});
