import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import '../../i18n';
import { AuthContext, type AuthState } from '../auth/useAuth';

const getDoc = vi.fn(async () => ({ get: () => '<html><head></head><body>arch</body></html>' }));
vi.mock('firebase/firestore', () => ({ doc: (_db: unknown, ...p: string[]) => p.join('/'), getDoc }));
vi.mock('../../lib/firebase', () => ({ db: {} }));
const { ArchitecturePage } = await import('./ArchitecturePage');

const renderAs = (isAdmin: boolean) =>
  render(
    <AuthContext.Provider value={{ status: 'viewer', user: null, isAdmin, seesLocations: true } as AuthState}>
      <MemoryRouter initialEntries={['/architecture']}>
        <Routes>
          <Route path="/architecture" element={<ArchitecturePage />} />
          <Route path="/clock" element={<p>clock page</p>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );

describe('ArchitecturePage', () => {
  it('sends non-admins to the clock without reading the document', () => {
    renderAs(false);
    expect(screen.getByText('clock page')).toBeInTheDocument();
    expect(getDoc).not.toHaveBeenCalled();
  });

  it('shows the admin the page from Firestore, its links opening in a new tab', async () => {
    renderAs(true);
    const frame = await screen.findByTitle('Архитектура');
    expect(getDoc).toHaveBeenCalledWith('adminDocs/architecture');
    expect(frame.getAttribute('srcdoc')).toContain('<base target="_blank" />');
    expect(frame.getAttribute('srcdoc')).toContain('arch');
  });
});
