/** Liest die Theme-Dateien aus `app/src/stil/themes/` für die Tests (U1, TH1, TH3, TH4). */
import { readFileSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const HIER = dirname(fileURLToPath(import.meta.url));

/** Pfad relativ zu `app/test/thema/`; ein Schrägstrich am Ende bleibt erhalten. */
export function pfadRelativ(rel: string): string {
  return resolve(HIER, rel) + (rel.endsWith('/') ? sep : '');
}

export const THEMEN_ORDNER = pfadRelativ('../../src/stil/themes/');
export const SRC_ORDNER = pfadRelativ('../../src/');
export const THEMEN = ['enzian', 'petrol', 'schiefer', 'kobalt'] as const;
export const MODI = ['hell', 'dunkel'] as const;

/** Farb-Tokens aus Teil 3, 3.3, in jeder Fassung genau diese. */
export const FARB_TOKENS = [
  '--grund', '--flaeche', '--flaeche-2', '--tinte', '--tinte-2', '--linie',
  '--a', '--a-text', '--a-zart', '--auf-a', '--b', '--b-text', '--b-zart', '--auf-b',
  '--gut', '--fehler', '--warnung-fl', '--warnung-text',
  // Feste Farbe je Kategorie in der Auswertung (ui/kategorieFarben.ts).
  '--kat-1', '--kat-2', '--kat-3', '--kat-4', '--kat-5', '--kat-6',
  '--kat-7', '--kat-8', '--kat-9', '--kat-10', '--kat-11', '--kat-12',
] as const;

/** Schrift-Tokens aus Teil 3, 3.4. */
export const SCHRIFT_TOKENS = ['--schrift-zahl', '--schrift-text'] as const;

export type Fassung = Record<string, string>;

function ohneKommentare(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

/** Alle Blöcke einer Theme-Datei: Selektor und Deklarationen. */
export function bloecke(css: string): { selektor: string; werte: Fassung }[] {
  const liste: { selektor: string; werte: Fassung }[] = [];
  const muster = /([^{}]+)\{([^{}]*)\}/g;
  for (const treffer of ohneKommentare(css).matchAll(muster)) {
    const werte: Fassung = {};
    for (const zeile of (treffer[2] ?? '').split(';')) {
      const i = zeile.indexOf(':');
      if (i < 0) continue;
      werte[zeile.slice(0, i).trim()] = zeile.slice(i + 1).trim();
    }
    liste.push({ selektor: (treffer[1] ?? '').trim(), werte });
  }
  return liste;
}

export function themaCss(thema: string): string {
  return readFileSync(`${THEMEN_ORDNER}${thema}.css`, 'utf8');
}

/** Die Werte einer Fassung, gefunden über den Selektor `[data-thema='…'][data-modus='…']`. */
export function fassung(thema: string, modus: string): Fassung {
  const gesucht = `[data-thema='${thema}'][data-modus='${modus}']`;
  const block = bloecke(themaCss(thema)).find((b) =>
    b.selektor
      .split(',')
      .map((s) => s.trim().replace(/"/g, "'"))
      .includes(gesucht),
  );
  if (!block) throw new Error(`Block ${gesucht} fehlt in ${thema}.css`);
  return block.werte;
}
