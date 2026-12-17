/**
 * Startet den lokalen Server: bündelt `dev/lokal.ts` (mit kern/, shared/, Attrappen und Testdaten)
 * mit esbuild in eine Datei im Temp-Ordner und führt sie aus. Node kann die TypeScript-Dateien
 * nicht direkt laden, weil sie Importe ohne Dateiendung verwenden.
 *
 * Aufruf: `npm run dev -w server` (Port aus `PORT`, sonst 8787). Beenden mit Strg+C.
 */
import { build } from 'esbuild';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const hier = dirname(fileURLToPath(import.meta.url));
const ausgabe = join(mkdtempSync(join(tmpdir(), 'haushalt-lokal-')), 'lokal.mjs');

await build({
  entryPoints: [resolve(hier, 'lokal.ts')],
  outfile: ausgabe,
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node22',
  charset: 'utf8',
  logLevel: 'warning',
});

const { starteAusKommandozeile } = await import(pathToFileURL(ausgabe).href);
await starteAusKommandozeile();
