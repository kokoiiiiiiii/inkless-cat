import { defineConfig, devices } from '@playwright/test';

const isCI = Boolean(process.env.CI);
const usePreview = isCI || process.env.PLAYWRIGHT_USE_PREVIEW === 'true';
const port = Number(process.env.PLAYWRIGHT_PORT) || (isCI ? 4173 : 5173);
const baseURL = `http://127.0.0.1:${port}`;
const serverCommand = usePreview
  ? `npm run preview -- --host 127.0.0.1 --port ${port} --strictPort`
  : `npm run dev -- --host 127.0.0.1 --port ${port} --strictPort`;

export default defineConfig({
  testDir: './e2e',
  testIgnore: ['**/firefox-acceptance.spec.ts'],
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: process.env.PLAYWRIGHT_JSON_OUTPUT_FILE
    ? [['list'], ['json', { outputFile: process.env.PLAYWRIGHT_JSON_OUTPUT_FILE }]]
    : 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: serverCommand,
    url: baseURL,
    reuseExistingServer: !isCI && !usePreview,
    timeout: 30_000,
  },
});
