/// <reference types="vitest/config" />
import { type Plugin, defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Absolute path of the stub (decoded: the project path may contain spaces).
const empty = decodeURIComponent(new URL('./src/stubs/empty.ts', import.meta.url).pathname);

/**
 * Content Security Policy for the built single file: inline code only, no
 * network access at all (no third-party requests, nothing leaves the browser).
 * Only added to the build: the dev server needs external scripts and a websocket.
 */
const CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  'img-src data: blob:',
  "connect-src 'none'",
  "font-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

function cspPlugin(): Plugin {
  return {
    name: 'vistas3d-csp',
    apply: 'build',
    transformIndexHtml: (html) =>
      html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`),
  };
}

export default defineConfig({
  base: './',
  plugins: [cspPlugin(), viteSingleFile()],
  resolve: {
    alias: { html2canvas: empty, dompurify: empty, canvg: empty },
  },
  build: { target: 'es2022' },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
