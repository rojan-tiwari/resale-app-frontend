import { defineConfig } from '@playwright/test';

/**
 * The browser tests drive a stack that is already running (database, API and web app: see the root README). They never start one, so they
 * test exactly what a person would meet. Point them elsewhere with E2E_BASE_URL (for instance the production containers).
 *
 * The browser is the Chrome installed on the machine; set E2E_BROWSER=chromium to use Playwright's own (after `npx playwright install chromium`),
 * which is what a CI runner does.
 */
export default defineConfig({
  testDir: '.',
  testMatch: '**/*.e2e.ts', // not *.spec.ts: those are the unit tests of `ng test`
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  outputDir: './test-results',
  use: {
    baseURL: process.env['E2E_BASE_URL'] ?? 'http://localhost:4200',
    channel: process.env['E2E_BROWSER'] === 'chromium' ? undefined : 'chrome',
    viewport: { width: 1280, height: 900 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
});
