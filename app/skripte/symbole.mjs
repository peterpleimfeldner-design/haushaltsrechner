#!/usr/bin/env node
/**
 * Bauschritt `npm run symbole -w app` (Teil 3, 3.15).
 *
 * Erzeugt aus den SVG-Quellen in `app/logo/` alle PNG-Größen des App-Symbols nach
 * `app/public/icons/` und kopiert `favicon.svg` nach `app/public/`. Die erzeugten Dateien
 * werden eingecheckt; der Schritt läuft nicht im Workflow. Er ist wiederholbar: Ein neuer
 * Lauf ergibt Byte für Byte dieselben Dateien (Test LG1).
 *
 * Aufruf: `node skripte/symbole.mjs [--ziel <ordner>]`. Ohne `--ziel` ist das Ziel `app/public`.
 */
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const QUELLE = join(APP, 'logo');

/** Datei im Ordner `icons/` → SVG-Quelle und Kantenlänge in Pixeln. */
export const SYMBOLE = [
  { datei: '192.png', quelle: 'symbol.svg', kante: 192 },
  { datei: '512.png', quelle: 'symbol.svg', kante: 512 },
  { datei: 'maskable-192.png', quelle: 'symbol-maskable.svg', kante: 192 },
  { datei: 'maskable-512.png', quelle: 'symbol-maskable.svg', kante: 512 },
  { datei: 'mono-192.png', quelle: 'symbol-mono.svg', kante: 192 },
  { datei: 'apple-touch-180.png', quelle: 'symbol.svg', kante: 180 },
  { datei: 'favicon-32.png', quelle: 'favicon.svg', kante: 32 },
  { datei: 'favicon-16.png', quelle: 'favicon.svg', kante: 16 },
  { datei: 'kurzbefehl-eintrag-96.png', quelle: 'kurzbefehl-eintrag.svg', kante: 96 },
  { datei: 'kurzbefehl-beleg-96.png', quelle: 'kurzbefehl-beleg.svg', kante: 96 },
  { datei: 'kurzbefehl-suche-96.png', quelle: 'kurzbefehl-suche.svg', kante: 96 },
];

/** Breite der SVG-Quellen in Benutzereinheiten (viewBox 0 0 100 100). */
const SVG_BREITE = 100;

/** Zeichnet eine SVG-Quelle als quadratisches PNG. */
async function zeichne(quelle, kante) {
  const svg = readFileSync(join(QUELLE, quelle));
  // Dichte so wählen, dass das SVG genau in der Zielgröße gezeichnet wird (72 dpi = 1 px je Einheit).
  const dichte = (72 * kante) / SVG_BREITE;
  return sharp(svg, { density: dichte })
    .resize(kante, kante, { fit: 'fill' })
    .png({ compressionLevel: 9, adaptiveFiltering: false, palette: false })
    .toBuffer();
}

/** Erzeugt alle Dateien unter `ziel` (Ordner `icons/` und `favicon.svg`). */
export async function erzeugeSymbole(ziel = join(APP, 'public')) {
  const icons = join(ziel, 'icons');
  mkdirSync(icons, { recursive: true });
  for (const { datei, quelle, kante } of SYMBOLE) {
    writeFileSync(join(icons, datei), await zeichne(quelle, kante));
  }
  copyFileSync(join(QUELLE, 'favicon.svg'), join(ziel, 'favicon.svg'));
  return SYMBOLE.map((s) => join(icons, s.datei));
}

const istHauptprogramm = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (istHauptprogramm) {
  const i = process.argv.indexOf('--ziel');
  const ziel = i >= 0 && process.argv[i + 1] ? resolve(process.argv[i + 1]) : undefined;
  const dateien = await erzeugeSymbole(ziel);
  console.log(`${dateien.length} Symbole und favicon.svg erzeugt.`);
}
