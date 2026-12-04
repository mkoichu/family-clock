import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../../i18n';

const respond = vi.fn();
vi.mock('../data/repos', () => ({ invitesApi: { respond } }));
const { JoinPage } = await import('./JoinPage');

const TOKEN = 'T'.repeat(43);
const renderJoin = (hash = `#t=${TOKEN}`) =>
  render(
    <MemoryRouter initialEntries={[`/join/m1${hash}`]}>
      <Routes>
        <Route path="/join/:memberId" element={<JoinPage />} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  respond.mockReset();
  localStorage.setItem('lang', 'ru');
});
afterEach(() => vi.unstubAllGlobals());

describe('JoinPage', () => {
  it('a bad token shows the invalid-link message and no action buttons', async () => {
    respond.mockRejectedValue(Object.assign(new Error('x'), { code: 'functions/permission-denied' }));
    renderJoin();
    expect(await screen.findByText('Ссылка недействительна')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Присоединиться|Прекратить/ })).toBeNull();
  });

  it('a network error offers a retry instead of calling the link invalid', async () => {
    respond
      .mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'functions/unavailable' }))
      .mockResolvedValueOnce({ name: 'Аня', status: 'invited' });
    renderJoin();
    expect(await screen.findByText('Нет связи')).toBeInTheDocument();
    expect(screen.queryByText('Ссылка недействительна')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /Попробовать снова/ }));
    expect(await screen.findByText('Здравствуйте, Аня!')).toBeInTheDocument();
  });

  it('Join after the link was already used elsewhere shows the current state', async () => {
    respond
      .mockResolvedValueOnce({ name: 'Аня', status: 'invited' })
      .mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'functions/failed-precondition' }))
      .mockResolvedValueOnce({ name: 'Аня', status: 'active' });
    renderJoin();
    await userEvent.click(await screen.findByRole('button', { name: /Присоединиться/ }));
    expect(await screen.findByText('Вы делитесь местоположением')).toBeInTheDocument();
    expect(respond).toHaveBeenLastCalledWith({ memberId: 'm1', token: TOKEN, action: 'info' });
  });

  it('a link without a token is invalid without calling the server', async () => {
    renderJoin('');
    expect(await screen.findByText('Ссылка недействительна')).toBeInTheDocument();
    expect(respond).not.toHaveBeenCalled();
  });

  it('invited: asks for info, then Join accepts and shows the OwnTracks steps', async () => {
    respond
      .mockResolvedValueOnce({ name: 'Аня', status: 'invited' })
      .mockResolvedValueOnce({ name: 'Аня', status: 'active' });
    renderJoin();
    expect(await screen.findByText('Здравствуйте, Аня!')).toBeInTheDocument();
    expect(respond).toHaveBeenCalledWith({ memberId: 'm1', token: TOKEN, action: 'info' });
    await userEvent.click(screen.getByRole('button', { name: /Присоединиться/ }));
    expect(respond).toHaveBeenLastCalledWith({ memberId: 'm1', token: TOKEN, action: 'accept' });
    expect(await screen.findByRole('link', { name: /Подключить/ })).toHaveAttribute(
      'href',
      expect.stringMatching(/^owntracks:\/\/\/config\?inline=/),
    );
  });

  it('invited: No thanks declines', async () => {
    respond
      .mockResolvedValueOnce({ name: 'Аня', status: 'invited' })
      .mockResolvedValueOnce({ name: 'Аня', status: 'declined' });
    renderJoin();
    await userEvent.click(await screen.findByRole('button', { name: /Нет, спасибо/ }));
    expect(respond).toHaveBeenLastCalledWith({ memberId: 'm1', token: TOKEN, action: 'decline' });
    expect(await screen.findByText('Вы отказались')).toBeInTheDocument();
  });

  it('active: stop sharing requires confirmation and then revokes', async () => {
    respond
      .mockResolvedValueOnce({ name: 'Аня', status: 'active' })
      .mockResolvedValueOnce({ name: 'Аня', status: 'revoked' });
    renderJoin();
    await userEvent.click(await screen.findByRole('button', { name: /Прекратить отслеживание/ }));
    expect(respond).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('button', { name: 'Да' }));
    expect(respond).toHaveBeenLastCalledWith({ memberId: 'm1', token: TOKEN, action: 'revoke' });
    expect(await screen.findByText('Отслеживание прекращено')).toBeInTheDocument();
  });

  it('an iPhone highlights the App Store link', async () => {
    vi.stubGlobal('navigator', {
      ...navigator,
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
    });
    respond.mockResolvedValue({ name: 'Аня', status: 'active' });
    renderJoin();
    const appStore = await screen.findByRole('link', { name: /App Store/ });
    expect(appStore).toHaveClass('primary');
    expect(appStore).toHaveAttribute('href', 'https://apps.apple.com/app/owntracks/id692424691');
    expect(screen.queryByRole('link', { name: /Google Play/ })).toBeNull();
  });

  it('explains the OwnTracks import screen: Apply (or ✓ in older versions)', async () => {
    respond.mockResolvedValue({ name: 'Аня', status: 'active' });
    renderJoin();
    expect(await screen.findByText(/«Apply».*✓/)).toBeInTheDocument();
  });

  it('active without a location: waits, and checks again when the person comes back from OwnTracks', async () => {
    respond
      .mockResolvedValueOnce({ name: 'Аня', status: 'active' })
      .mockResolvedValue({ name: 'Аня', status: 'active', lastSeen: Date.now() - 60_000 });
    renderJoin();
    expect(await screen.findByText(/Ждём сигнал от телефона/)).toBeInTheDocument();
    document.dispatchEvent(new Event('visibilitychange'));
    expect(await screen.findByText(/Всё работает/)).toBeInTheDocument();
    expect(screen.getByText(/1 минуту назад/)).toBeInTheDocument();
    expect(screen.queryByText(/Ждём сигнал/)).toBeNull();
  });

  it('active with a location: says it works and folds the setup steps away', async () => {
    respond.mockResolvedValue({ name: 'Аня', status: 'active', lastSeen: Date.now() });
    renderJoin();
    expect(await screen.findByText(/Всё работает/)).toBeInTheDocument();
    expect(screen.getByText('Инструкция по подключению').closest('details')).not.toHaveAttribute('open');
  });

  it('offers manual settings when the Connect button does not work', async () => {
    respond.mockResolvedValue({ name: 'Аня', status: 'active' });
    renderJoin();
    await screen.findByText(/Настроить вручную/);
    expect(screen.getByText(`${location.origin}/api/owntracks`)).toBeInTheDocument();
    expect(screen.getByText('m1')).toBeInTheDocument();
    expect(screen.getByText(TOKEN)).toBeInTheDocument();
  });

  it('Android: first switch on "Allow external configuration" in OwnTracks', async () => {
    vi.stubGlobal('navigator', { ...navigator, userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 7)' });
    respond.mockResolvedValue({ name: 'Аня', status: 'active' });
    renderJoin();
    expect(await screen.findByText(/Allow external configuration/)).toBeInTheDocument();
    expect(screen.getByText(/Remote Control/)).toBeInTheDocument();
  });

  it('iPhone: switch on "Allow external configuration" first, then Continue, then location "Always"', async () => {
    vi.stubGlobal('navigator', {
      ...navigator,
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
    });
    respond.mockResolvedValue({ name: 'Аня', status: 'active' });
    renderJoin();
    await screen.findByRole('link', { name: /Подключить/ });
    // OwnTracks iOS 26.2.3+ refuses owntracks:// links until this switch is on.
    expect(
      screen.getByText(/iPhone:.*ⓘ.*Parameters.*Remote Control.*Allow external configuration.*Continue/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/☰/)).toBeNull(); // no Android menu steps
    expect(screen.getByText(/«Process Configuration».*«Continue»/)).toBeInTheDocument();
    expect(
      screen.getByText(/Настройки → OwnTracks → Геопозиция → «Всегда».*«Точная геопозиция»/),
    ).toBeInTheDocument();
  });
});
