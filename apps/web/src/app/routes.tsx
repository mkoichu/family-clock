import { Navigate, Route, Routes } from 'react-router';
import { AuthGate } from '../features/auth/AuthGate';
import { FamilyDataProvider } from '../features/data/FamilyData';
import { ListView } from '../features/members/ListView';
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
        <Route path="/list" element={<ListView />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/list" replace />} />
      </Route>
    </Routes>
  );
}
