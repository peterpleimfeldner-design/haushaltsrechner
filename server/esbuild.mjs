/**
 * Bündelt src/haupt.ts mit kern/, gas/ und shared/ zu dist/Code.js (ein IIFE).
 * Apps Script kennt keine Module; die Fußzeile legt die vier Einstiegsfunktionen
 * auf die oberste Ebene, damit Apps Script sie findet (Test Z1).
 * server/dev/ wird nie gebündelt.
 * Das Manifest appsscript.json wird neben das Bündel kopiert (clasp lädt aus dist/ hoch).
 */
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { copyFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const hier = dirname(fileURLToPath(import.meta.url));
const EINSTIEGE = ['doPost', 'doGet', 'einrichten', 'taeglich'];
const GLOBAL = 'Haushaltsrechner';

/** @param {{ ausgabe?: string }} [optionen] */
export async function baueBuendel(optionen = {}) {
  const ausgabe = optionen.ausgabe ?? resolve(hier, 'dist/Code.js');
  const fusszeile = EINSTIEGE.map(
    (name) => `function ${name}() { return ${GLOBAL}.${name}.apply(this, arguments); }`,
  ).join('\n');
  await build({
    entryPoints: [resolve(hier, 'src/haupt.ts')],
    outfile: ausgabe,
    bundle: true,
    format: 'iife',
    globalName: GLOBAL,
    platform: 'neutral',
    target: 'es2020',
    charset: 'utf8',
    legalComments: 'none',
    logLevel: 'warning',
    footer: { js: fusszeile },
  });
  copyFileSync(resolve(hier, 'appsscript.json'), resolve(dirname(ausgabe), 'appsscript.json'));
  return ausgabe;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const datei = await baueBuendel();
  console.log(`Bündel geschrieben: ${datei}`);
}
