import { defineConfig, devices } from '@playwright/test';

const PORT = process.env.E2E_PORT ?? '5173'; // another dev server on 5173? run with E2E_PORT=5174

// Runs inside `firebase emulators:exec` (see `npm run e2e`), so the emulators are already up.
export default defineConfig({
  testDir: '.',
  fullyParallel: false,
  workers: 1, // one shared emulator state
  retries: 0,
  timeout: 30_000,
  expect: { timeout: 8_000 },
  reporter: [['list'], ['json', { outputFile: '../../reports/raw/e2e.json' }]],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    locale: 'ru-RU',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
    { name: 'iphone', use: { ...devices['iPhone 15'] } }, // WebKit: the Safari engine
  ],
  webServer: {
    command: `npm run dev -w apps/web -- --host 127.0.0.1 --port ${PORT} --strictPort`,
    cwd: '../..',
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: false,
    env: {
      VITE_USE_EMULATORS: 'true',
      VITE_MAP_PROVIDER: 'stub',
      VITE_FIREBASE_PROJECT_ID: 'demo-family-clock',
    },
  },
});
