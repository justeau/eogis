// End-to-end tests against the production build (vite preview, CSP included).
// Uses the Chrome installed on the machine (no browser download): npm run e2e
// After going live, the same tests can run against the real site, without a local server:
//   E2E_BASE_URL=https://eogis.com npx playwright test e2e/launch.e2e.js
import { defineConfig } from '@playwright/test';

const remote = process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.e2e.js',
  timeout: 30_000,
  workers: 2,
  reporter: [['list']],
  use: { baseURL: remote || 'http://localhost:4173', channel: 'chrome', locale: 'fr-FR', timezoneId: 'Europe/Paris', viewport: { width: 1280, height: 800 } },
  webServer: remote ? undefined : { command: 'npx vite preview --port 4173 --strictPort', url: 'http://localhost:4173', reuseExistingServer: false, timeout: 30_000 },
});
