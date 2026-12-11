import { Navigate, Route, Routes } from 'react-router';
import { AuthGate } from '../features/auth/AuthGate';
import { FamilyDataProvider } from '../features/data/FamilyData';
import { ArchitecturePage } from '../features/admin/ArchitecturePage';
import { ViewersPage } from '../features/admin/ViewersPage';
import { MapPage } from '../features/map/MapPage';
import { ClockPage } from '../features/clock/ClockPage';
import { JoinPage } from '../features/invite/JoinPage';
import { ListView } from '../features/members/ListView';
import { PlacesPage } from '../features/places/PlacesPage';
import { SettingsPage } from '../features/settings/SettingsPage';
import { Shell } from './Shell';

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/join/:memberId" element={<JoinPage />} />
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
        <Route path="/map" element={<MapPage />} />
        <Route path="/clock" element={<ClockPage />} />
        <Route path="/places" element={<PlacesPage />} />
        <Route path="/admin" element={<ViewersPage />} />
        <Route path="/architecture" element={<ArchitecturePage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/clock" replace />} />
      </Route>
    </Routes>
  );
}
