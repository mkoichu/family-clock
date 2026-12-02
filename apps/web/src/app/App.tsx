import { BrowserRouter } from 'react-router';
import '../i18n';
import { AuthProvider } from '../features/auth/AuthProvider';
import { AppRoutes } from './routes';
import { UpdateBanner } from './UpdateBanner';

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <UpdateBanner />
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
