/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';

/**
 * Nur unter `vite dev`: Die CSP in `index.html` erlaubt zusätzlich den lokalen Server (`server/dev`, Port 8787),
 * damit die App mit `VITE_API_URL=http://127.0.0.1:8787/` läuft. Der Bau bleibt unverändert.
 */
function lokaleCsp(): Plugin {
  return {
    name: 'haushalt-lokale-csp',
    apply: 'serve',
    transformIndexHtml(html) {
      return html.replace("connect-src 'self'", "connect-src 'self' http://127.0.0.1:8787 http://localhost:8787");
    },
  };
}

// Seiten laufen über #/… (Befund B18), deshalb relative Pfade für GitHub Pages.
export default defineConfig({
  base: './',
  plugins: [lokaleCsp()],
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
