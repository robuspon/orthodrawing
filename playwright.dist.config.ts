/**
 * The flows of e2e/flows.spec.ts against the built single file (dist/index.html,
 * with its Content Security Policy), as published. Run: npm run test:e2e:dist
 * Checks that need the app's source modules (dev server only) are skipped.
 */
import { defineConfig } from '@playwright/test';
import base from './playwright.config';

const PORT = 5184;

export default defineConfig({
  ...base,
  testMatch: 'flows.spec.ts',
  metadata: { dist: true },
  use: { ...base.use, baseURL: `http://localhost:${PORT}/` },
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: false,
  },
});
