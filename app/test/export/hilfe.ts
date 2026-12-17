/**
 * Hilfen für die Export-Tests: Bestand aus den erzeugten Testdaten, CSV lesen, XLSX entpacken.
 * Die Datei endet nicht auf `.test.ts` und läuft deshalb nicht allein.
 */
import type { Bestand } from '@haushalt/shared/bestand';
import type { Abrechnung, Eintrag, Einstellungen, Kategorie, Zahlungsart } from '@haushalt/shared/typen';
import { strFromU8, unzipSync } from 'fflate';
import abrechnungen from '../../../testdaten/erzeugt/abrechnungen.json';
import eintraege from '../../../testdaten/erzeugt/eintraege.json';
import einstellungen from '../../../testdaten/erzeugt/einstellungen.json';
import kategorien from '../../../testdaten/erzeugt/kategorien.json';
import zahlungsarten from '../../../testdaten/erzeugt/zahlungsarten.json';
import testfilter from '../../../testdaten/testfilter.json';

/** Feste Uhr der Testdaten. */
export const HEUTE = '2026-12-01';

/** Erfundene Namen wie in der Vorführung. */
export const NAMEN = { A: 'Max', B: 'Anna' } as const;

export function testBestand(): Bestand {
  return {
    eintraege: structuredClone(eintraege) as unknown as Eintrag[],
    kategorien: kategorien as unknown as Kategorie[],
    zahlungsarten: zahlungsarten as unknown as Zahlungsart[],
    filter: [],
    abrechnungen: abrechnungen as unknown as Abrechnung[],
    pruefstand: [],
    wiederkehrend: [],
    einstellungen: einstellungen as unknown as Einstellungen,
    budgets: [],
    anlaesse: [],
    abzeichen: [],
    wuensche: [],
    namen: { ...NAMEN },
    person: 'A',
  };
}

export const TESTFILTER = testfilter.filter;

/** Liest CSV nach RFC 4180 (Semikolon, Anführungszeichen); ohne BOM. */
export function leseCsv(text: string): string[][] {
  const zeilen: string[][] = [];
  let zeile: string[] = [];
  let feld = '';
  let inAnf = false;
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  for (; i < text.length; i++) {
    const z = text[i];
    if (inAnf) {
      if (z === '"') {
        if (text[i + 1] === '"') {
          feld += '"';
          i++;
        } else inAnf = false;
      } else feld += z;
    } else if (z === '"') inAnf = true;
    else if (z === ';') {
      zeile.push(feld);
      feld = '';
    } else if (z === '\r' && text[i + 1] === '\n') {
      zeile.push(feld);
      zeilen.push(zeile);
      zeile = [];
      feld = '';
      i++;
    } else feld += z;
  }
  if (feld !== '' || zeile.length > 0) {
    zeile.push(feld);
    zeilen.push(zeile);
  }
  return zeilen;
}

/** „1.368,00“ oder „-25,01“ → Cent. */
export function centAus(text: string): number {
  const m = /^(-?)(\d+),(\d{2})$/.exec(text);
  if (!m) throw new Error(`kein Betrag: ${text}`);
  const cent = Number(m[2]) * 100 + Number(m[3]);
  return m[1] === '-' ? -cent : cent;
}

/** Entpackt eine XLSX-Datei und liefert die Dateien als Text. */
export async function entpacke(blob: Blob): Promise<Record<string, string>> {
  const daten = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  const aus: Record<string, string> = {};
  for (const [name, inhalt] of Object.entries(daten)) aus[name] = strFromU8(inhalt);
  return aus;
}
