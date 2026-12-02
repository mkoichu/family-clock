import { Navigate, Route, Routes } from 'react-router';
import { AuthGate } from '../features/auth/AuthGate';
import { FamilyDataProvider } from '../features/data/FamilyData';
import { SettingsPage } from '../features/settings/SettingsPage';
import { Shell } from './Shell';

export function AppRoutes() {
  return (
    <Routes>
      <Route
        element={
          <AuthGate>
            <FamilyDataProvider>
              <Shell />
            </FamilyDataProvider>
          </AuthGate>
        }
      >
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/settings" replace />} />
      </Route>
    </Routes>
  );
}
