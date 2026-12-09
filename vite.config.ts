/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Absolute path of the stub (decoded: the project path may contain spaces).
const empty = decodeURIComponent(new URL('./src/stubs/empty.ts', import.meta.url).pathname);

export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  resolve: {
    alias: { html2canvas: empty, dompurify: empty, canvg: empty },
  },
  build: { target: 'es2022' },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
