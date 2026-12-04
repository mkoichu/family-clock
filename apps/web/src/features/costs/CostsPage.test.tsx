import type { DailyUsage } from '@family-clock/shared';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '../../i18n';
import { AuthContext } from '../auth/useAuth';

const END = Date.UTC(2026, 11, 4, 12);
const days = (v: number) => Array<number>(30).fill(v);
const get = vi.fn();
vi.mock('../data/repos', () => ({ usageApi: { get } }));
const { CostsPage } = await import('./CostsPage');

const usage = (extra: DailyUsage = {}): { endMs: number; days: number; usage: DailyUsage } => ({
  endMs: END,
  days: 30,
  usage: {
    fn_requests: days(100_000),
    maps_nearby: days(400),
    fs_reads: days(60_000),
    fs_writes: null,
    ...extra,
  },
});

const auth = (isAdmin: boolean): ReactNode => (
  <AuthContext.Provider
    value={{ status: 'viewer', user: null, isAdmin, signIn: async () => {}, signOut: async () => {} }}
  >
    <MemoryRouter initialEntries={['/costs']}>
      <Routes>
        <Route path="/costs" element={<CostsPage />} />
        <Route path="/clock" element={<p>clock page</p>} />
      </Routes>
    </MemoryRouter>
  </AuthContext.Provider>
);

beforeEach(() => get.mockReset());

describe('CostsPage', () => {
  it('only the admin sees it; anyone else goes back to the clock without asking the server', () => {
    render(auth(false));
    expect(screen.getByText('clock page')).toBeInTheDocument();
    expect(get).not.toHaveBeenCalled();
  });

  it('shows a total for the last 24 hours, 30 days and a month, in one window', async () => {
    get.mockResolvedValue(usage());
    render(auth(true));
    const overview = await screen.findByRole('tabpanel', { name: 'Итого' });
    // 400 nearby lookups a day × 30 = 12,000; 5,000 free; 7,000 × $32 per 1,000 = $224. Requests and reads add a little.
    expect(within(overview).getByText('За 30 дней').nextElementSibling).toHaveTextContent(/^\$2\d\d\.\d\d$/);
    expect(within(overview).getByText('За 24 часа')).toBeInTheDocument();
    expect(within(overview).getByText('В месяц (оценка)')).toBeInTheDocument();
    expect(within(overview).getByRole('img', { name: /Расходы по дням/ })).toBeInTheDocument();
  });

  it('switches between windows with tabs instead of one long page', async () => {
    get.mockResolvedValue(usage());
    render(auth(true));
    await screen.findByRole('tabpanel', { name: 'Итого' });
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Итого', 'Таблица', 'Лимиты']);
    expect(screen.getAllByRole('tabpanel')).toHaveLength(1); // only the open window is on screen

    await userEvent.click(screen.getByRole('tab', { name: 'Таблица' }));
    const table = screen.getByRole('tabpanel', { name: 'Таблица' });
    const row = within(table).getByText('Nearby places (Places)').closest('tr')!;
    expect(row).toHaveTextContent('12 000'); // used in 30 days
    expect(row).toHaveTextContent(/\$224\.00/);
    expect(within(table).getByText('Address lookups (Geocoding)').closest('tr')).toHaveTextContent(
      'нет данных',
    ); // not measured: no usage sent
    expect(within(table).getByText('Document writes').closest('tr')).toHaveTextContent('нет данных');

    await userEvent.click(screen.getByRole('tab', { name: 'Лимиты' }));
    const limits = screen.getByRole('tabpanel', { name: 'Лимиты' });
    expect(within(limits).getByText('Google Maps · Nearby places (Places)').closest('li')).toHaveTextContent(
      '240%',
    ); // over the free 5,000
    expect(within(limits).getByText('Firestore · Document reads').closest('li')).toHaveTextContent('120%'); // 60k of 50k a day
  });

  it('says plainly when everything is inside the free allowance', async () => {
    get.mockResolvedValue({ endMs: END, days: 30, usage: { fn_requests: days(1000) } });
    render(auth(true));
    expect(await screen.findByText(/в пределах бесплатных лимитов/)).toBeInTheDocument();
  });

  it('is clear that it is an estimate, and what it does not count', async () => {
    get.mockResolvedValue(usage());
    render(auth(true));
    await screen.findByRole('tabpanel');
    expect(screen.getByText(/Это оценка/)).toBeInTheDocument();
    expect(screen.getByText(/Hosting/)).toBeInTheDocument();
  });

  it('shows an error with a retry when the server cannot be asked', async () => {
    get.mockRejectedValueOnce(new Error('x')).mockResolvedValue(usage());
    render(auth(true));
    await userEvent.click(await screen.findByRole('button', { name: /Повторить/ }));
    expect(await screen.findByRole('tabpanel', { name: 'Итого' })).toBeInTheDocument();
  });
});
