/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  server: {
    // Same path as the Hosting rewrite, so phones in development post OwnTracks fixes to the emulator.
    proxy: {
      '/api/owntracks': {
        target: 'http://127.0.0.1:5001',
        rewrite: () => '/demo-family-clock/europe-west1/owntracks',
      },
    },
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icons/icon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'Family Clock',
        short_name: 'Family Clock',
        description: 'Where is everyone?',
        lang: 'ru',
        display: 'standalone',
        start_url: '/',
        background_color: '#f4ecd8',
        theme_color: '#1b2a4a',
        icons: [
          { src: '/icons/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { navigateFallbackDenylist: [/^\/api\//] },
    }),
  ],
  test: {
    name: 'web',
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['./src/test/setup.ts'],
    env: { VITE_MAP_PROVIDER: 'stub' },
  },
});
