import { APIProvider } from '@vis.gl/react-google-maps';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { MAP_PROVIDER } from './provider';

/** Loads the Google Maps JS API once for the signed-in app (no-op for the stub provider). */
export function MapsProvider({ children }: { children: ReactNode }) {
  const { i18n } = useTranslation();
  if (MAP_PROVIDER === 'stub') return <>{children}</>;
  return (
    <APIProvider apiKey={import.meta.env.VITE_MAPS_API_KEY ?? ''} language={i18n.language}>
      {children}
    </APIProvider>
  );
}
