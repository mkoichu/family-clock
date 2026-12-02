import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '../../i18n';

const create = vi.fn(async () => ({ memberId: 'm9', token: 'T'.repeat(43) }));
vi.mock('../data/repos', () => ({ invitesApi: { create } }));
const { InviteDialog } = await import('./InviteDialog');

beforeEach(() => create.mockClear());

describe('InviteDialog', () => {
  it('creates an invite for a new name and offers Gmail, WhatsApp and Copy', async () => {
    render(<InviteDialog onClose={() => {}} />);
    await userEvent.type(screen.getByLabelText('Как зовут?'), 'Аня');
    await userEvent.click(screen.getByRole('button', { name: /Создать приглашение/ }));
    expect(create).toHaveBeenCalledWith({ name: 'Аня' });
    const link = `${location.origin}/join/m9#t=${'T'.repeat(43)}`;
    expect(screen.getByRole('link', { name: /WhatsApp/ }).getAttribute('href')).toContain(
      encodeURIComponent(link),
    );
    expect(screen.getByRole('link', { name: /Gmail/ }).getAttribute('href')).toContain('mail.google.com');
    expect(screen.getByDisplayValue(link)).toBeInTheDocument();
  });

  it('copy puts the link on the clipboard and confirms', async () => {
    const user = userEvent.setup();
    render(<InviteDialog onClose={() => {}} />);
    await user.type(screen.getByLabelText('Как зовут?'), 'Аня');
    await user.click(screen.getByRole('button', { name: /Создать приглашение/ }));
    await user.click(screen.getByRole('button', { name: /Скопировать ссылку/ }));
    expect(await navigator.clipboard.readText()).toBe(`${location.origin}/join/m9#t=${'T'.repeat(43)}`);
    expect(screen.getByText(/Ссылка скопирована!/)).toBeInTheDocument();
  });

  it('re-invite for an existing member creates immediately with memberId', async () => {
    render(<InviteDialog member={{ id: 'm1', name: 'Аня', email: 'a@b.com' }} onClose={() => {}} />);
    expect(await screen.findByRole('link', { name: /Gmail/ })).toHaveAttribute(
      'href',
      expect.stringContaining('to=a%40b.com'),
    );
    expect(create).toHaveBeenCalledWith({ memberId: 'm1' });
  });

  it('shows the 30-member limit message', async () => {
    create.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'functions/resource-exhausted' }));
    render(<InviteDialog onClose={() => {}} />);
    await userEvent.type(screen.getByLabelText('Как зовут?'), 'Аня');
    await userEvent.click(screen.getByRole('button', { name: /Создать приглашение/ }));
    expect(await screen.findByText(/30 человек/)).toBeInTheDocument();
  });
});
