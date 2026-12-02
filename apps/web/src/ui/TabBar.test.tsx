import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, it } from 'vitest';
import '../i18n';
import { TabBar } from './TabBar';

it('has 4 links with visible text and an icon, and marks the active tab', () => {
  render(
    <MemoryRouter initialEntries={['/map']}>
      <TabBar />
    </MemoryRouter>,
  );
  const links = within(screen.getByRole('navigation')).getAllByRole('link');
  expect(links.map((l) => l.textContent?.trim())).toEqual([
    expect.stringContaining('Список'),
    expect.stringContaining('Карта'),
    expect.stringContaining('Часы'),
    expect.stringContaining('Места'),
  ]);
  for (const l of links) expect(l.querySelector('[aria-hidden="true"]')).not.toBeNull();
  expect(screen.getByRole('link', { name: /Карта/ })).toHaveAttribute('aria-current', 'page');
  expect(screen.getByRole('link', { name: /Список/ })).not.toHaveAttribute('aria-current');
});
