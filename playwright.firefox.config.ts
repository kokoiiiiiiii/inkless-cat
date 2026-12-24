import { defineConfig, devices } from '@playwright/test';

const isCI = Boolean(process.env.CI);
const usePreview = isCI || process.env.PLAYWRIGHT_USE_PREVIEW === 'true';
const port = Number(process.env.PLAYWRIGHT_PORT) || (isCI ? 4174 : 5175);
const baseURL = `http://127.0.0.1:${port}`;
const serverCommand = usePreview
  ? `npm run preview -- --host 127.0.0.1 --port ${port} --strictPort`
  : `npm run dev -- --host 127.0.0.1 --port ${port} --strictPort`;

export default defineConfig({
  testDir: './e2e',
  testMatch: 'firefox-acceptance.spec.ts',
  fullyParallel: false,
  forbidOnly: true,
  retries: 0,
  reporter: 'list',
  use: {
    ...devices['Desktop Firefox'],
    baseURL,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: serverCommand,
    url: baseURL,
    reuseExistingServer: !isCI && !usePreview,
    timeout: 30_000,
  },
});
