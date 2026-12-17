/// <reference types="vitest/config" />
import { defineConfig } from 'vite';

// Seiten laufen über #/… (Befund B18), deshalb relative Pfade für GitHub Pages.
export default defineConfig({
  base: './',
  oxc: {
    jsx: { runtime: 'automatic', importSource: 'preact' },
  },
  server: {
    port: 5173,
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    target: 'es2022',
    sourcemap: false,
  },
  test: {
    name: 'app',
    include: ['test/**/*.test.{ts,tsx}'],
    environment: 'happy-dom',
  },
});
