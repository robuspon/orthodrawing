/**
 * End-to-end tests (Playwright) against the Vite dev server, in a desktop
 * Chrome window of about 1500 × 790 px, with the interface in Spanish.
 */
import { defineConfig, devices } from '@playwright/test';

const PORT = 5183;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: `http://localhost:${PORT}/`,
    viewport: { width: 1500, height: 790 },
    locale: 'es-ES',
  },
  webServer: {
    command: `npx vite --port ${PORT} --strictPort --bypass-lock`,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: true,
  },
});
