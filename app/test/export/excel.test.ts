/** Test X5 (Teil 4): Excel-Export. Die Datei wird entpackt und ihr XML geprüft. */
import { leererFilter } from '@haushalt/shared/filter';
import { kennzahlen } from '@haushalt/shared/statistik';
import type { Filter } from '@haushalt/shared/typen';
import { describe, expect, it } from 'vitest';
import { excelBlaetter, excelFuerAbrechnung, excelFuerFilter, excelFuerZeitraum } from '../../src/export/excel';
import { entpacke, HEUTE, TESTFILTER, testBestand } from './hilfe';

/** Excel-Seriennummer eines Kalendertags (Tage seit 30.12.1899). */
function serie(datum: string): number {
  const [j, m, t] = datum.split('-').map(Number) as [number, number, number];
  return (Date.UTC(j, m - 1, t) - Date.UTC(1899, 11, 30)) / 86_400_000;
}

function blattnamen(dateien: Record<string, string>): string[] {
  return [...(dateien['xl/workbook.xml'] ?? '').matchAll(/<sheet [^>]*name="([^"]+)"/g)].map((m) => m[1]!);
}

/** Zelle einer Zeile im Blatt-XML. */
function zelle(xml: string, adresse: string): string | undefined {
  const m = new RegExp(`<c r="${adresse}"[^>]*?(?:/>|>.*?</c>)`).exec(xml);
  return m?.[0];
}

const zeitraum = { von: '2026-06-01', bis: '2026-11-30' };

// Lädt die Excel-Bibliothek kalt; unter voller Testlast länger als 5 s.
describe('X5 Excel', { timeout: 60_000 }, () => {
  it('Blätter vorhanden (auch „Zahlungsarten“), Umlaute im Blattnamen', async () => {
    const dateien = await entpacke(await excelFuerZeitraum(testBestand(), zeitraum));
    expect(blattnamen(dateien)).toEqual(['Einträge', 'Monate', 'Kategorien', 'Zahlungsarten']);
  });

  it('Abrechnung bekommt zusätzlich das Blatt „Abrechnung“', async () => {
    const bestand = testBestand();
    const ab = bestand.abrechnungen.find((a) => a.id === 'AB1')!;
    const dateien = await entpacke(await excelFuerAbrechnung(bestand, ab));
    expect(blattnamen(dateien)).toEqual(['Einträge', 'Monate', 'Kategorien', 'Zahlungsarten', 'Abrechnung']);
    const blaetter = excelBlaetter(bestand, {
      eintraege: bestand.eintraege.filter((e) => e.abrechnung_id === 'AB1' && !e.geloescht),
      vorjahr: [],
      zeitraum: { von: ab.von_datum, bis: ab.bis_datum },
      abrechnung: ab,
    });
    const abBlatt = blaetter.find((b) => b.name === 'Abrechnung')!;
    const werte = abBlatt.zeilen.flat().map((z) => (z && typeof z === 'object' && 'wert' in z ? z.wert : z));
    expect(werte).toContain(ab.summe_cent / 100);
    expect(werte).toContain(Math.abs(ab.saldo_cent) / 100);
  });

  it('Betrag als Zahl mit Format #,##0.00, Datum als Datum', async () => {
    const bestand = testBestand();
    const s16 = bestand.eintraege.find((e) => e.id === 's16')!;
    const blob = await excelFuerFilter(bestand, leererFilter({ art: 'bereich', ...zeitraum }), HEUTE, [s16]);
    const dateien = await entpacke(blob);
    const blatt = dateien['xl/worksheets/sheet1.xml']!;
    const datum = zelle(blatt, 'A2')!;
    const betrag = zelle(blatt, 'D2')!;
    expect(datum).not.toMatch(/ t="s"/);
    expect(datum).toContain(`<v>${serie('2026-06-06')}</v>`);
    expect(betrag).not.toMatch(/ t="s"/);
    expect(betrag).toContain('<v>43.2</v>');
    const stile = dateien['xl/styles.xml']!;
    expect(stile).toMatch(/formatCode="dd\.mm\.yyyy"/);
    // Stil der Datumszelle zeigt auf ein Datumsformat, der Betrag auf das Zahlformat.
    const fmt = (z: string): string => {
      const s = Number(/ s="(\d+)"/.exec(z)![1]);
      const xfs = /<cellXfs[^>]*>(.*?)<\/cellXfs>/s.exec(stile)![1]!;
      const xf = [...xfs.matchAll(/<xf [^>]*>/g)][s]![0];
      const id = /numFmtId="(\d+)"/.exec(xf)![1];
      // Eingebaute Formate der XLSX-Norm stehen nicht in styles.xml (ID 4 = #,##0.00).
      if (id === '4') return '#,##0.00';
      return new RegExp(`<numFmt numFmtId="${id}" formatCode="([^"]+)"`).exec(stile)![1]!;
    };
    expect(fmt(datum)).toBe('dd.mm.yyyy');
    expect(fmt(betrag)).toBe('#,##0.00');
    // Umlaute (s16) unverändert.
    expect(dateien['xl/sharedStrings.xml']).toContain('Gärtnerei Öhlinger');
  });

  it('Formelschutz (s15): Text bleibt Text, keine Formel in der Datei', async () => {
    const bestand = testBestand();
    const s15 = bestand.eintraege.find((e) => e.id === 's15')!;
    const dateien = await entpacke(
      await excelFuerFilter(bestand, leererFilter({ art: 'monat', jahr: 2026, monat: 11 }), HEUTE, [
        { ...s15, notiz: '=1+1' },
      ]),
    );
    const blatt = dateien['xl/worksheets/sheet1.xml']!;
    expect(blatt).not.toContain('<f>');
    expect(zelle(blatt, 'B2')).toMatch(/ t="s"/);
    expect(dateien['xl/sharedStrings.xml']).toContain('@home Möbel');
    expect(dateien['xl/sharedStrings.xml']).toContain('=1+1');
  });

  it('Monate, Kategorien und Zahlungsarten ergeben dieselbe Summe wie die Statistik', () => {
    const bestand = testBestand();
    const filter = TESTFILTER.FA.filter as unknown as Filter;
    const k = kennzahlen(bestand.eintraege, filter, HEUTE);
    const blaetter = excelBlaetter(bestand, {
      eintraege: bestand.eintraege.filter((e) => !e.geloescht && e.datum >= '2026-01-01' && e.datum <= '2026-12-31'),
      vorjahr: bestand.eintraege.filter((e) => !e.geloescht && e.datum >= '2025-01-01' && e.datum <= '2025-12-31'),
      zeitraum: { von: '2026-01-01', bis: '2026-12-31' },
    });
    const summeSpalte = (name: string, spalte: number): number =>
      Math.round(
        blaetter
          .find((b) => b.name === name)!
          .zeilen.slice(1)
          .reduce((s, z) => {
            const w = z[spalte];
            return s + (typeof w === 'number' ? w : w && typeof w === 'object' && 'wert' in w ? Number(w.wert) : 0);
          }, 0) * 100,
      );
    expect(summeSpalte('Einträge', 3)).toBe(k.summe_cent);
    expect(summeSpalte('Monate', 1)).toBe(k.summe_cent);
    expect(summeSpalte('Kategorien', 1)).toBe(k.summe_cent);
    expect(summeSpalte('Zahlungsarten', 1)).toBe(k.summe_cent);
    expect(blaetter.find((b) => b.name === 'Monate')!.zeilen).toHaveLength(13);
  });
});
