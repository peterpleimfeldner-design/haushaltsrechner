/** Tests X1–X4 und X6 (Teil 4): CSV-Export. */
import { leererFilter, loeseZeitraum, fruehestesDatum, wendeFilterAn } from '@haushalt/shared/filter';
import { kennzahlen } from '@haushalt/shared/statistik';
import type { Eintrag, Filter } from '@haushalt/shared/typen';
import { describe, expect, it } from 'vitest';
import { csvAlsBlob, csvFuerEintraege, csvFuerZeitraum, SPALTEN_CSV } from '../../src/export/csv';
import { centAus, HEUTE, leseCsv, TESTFILTER, testBestand } from './hilfe';

const KOPF = [
  'Datum',
  'Händler',
  'Kategorie',
  'Betrag',
  'Bezahlt von',
  'Zahlungsart',
  'Teilung',
  'Anteil Max',
  'Anteil Anna',
  'Anlass',
  'Notiz',
  'Abgerechnet',
  'Erfasst von',
  'Erfasst am',
];
const SP = Object.fromEntries(KOPF.map((k, i) => [k, i])) as Record<string, number>;

function eintrag(bestand: ReturnType<typeof testBestand>, id: string): Eintrag {
  const e = bestand.eintraege.find((x) => x.id === id);
  if (!e) throw new Error(`Eintrag ${id} fehlt`);
  return e;
}

describe('X1 Format', () => {
  const bestand = testBestand();
  const basis = eintrag(bestand, 's16');
  const liste: Eintrag[] = [
    { ...basis, id: 'x1', betrag_cent: 2345, notiz: 'Brot; Milch und "Bio"-Eier', haendler: 'Billa' },
    { ...basis, id: 'x2', betrag_cent: -2501, notiz: 'zwei\nZeilen', teil_art: 'B', teil_a: 1000, teil_b: 1501 },
  ];
  const text = csvFuerEintraege(liste, bestand);

  it('beginnt mit BOM und endet jede Zeile mit CRLF', () => {
    expect(text.charCodeAt(0)).toBe(0xfeff);
    expect(text.endsWith('\r\n')).toBe(true);
    expect(text.replace(/\r\n/g, '').includes('\r')).toBe(false);
  });

  it('Kopfzeile mit Semikolon und Namen der Personen', () => {
    expect(text.slice(1).split('\r\n')[0]).toBe(KOPF.join(';'));
    expect(SPALTEN_CSV(bestand.namen)).toEqual(KOPF);
  });

  it('Dezimalkomma, Datum TT.MM.JJJJ, negatives Vorzeichen', () => {
    const z = leseCsv(text);
    expect(z[1]?.[SP.Datum!]).toBe('06.06.2026');
    expect(z[1]?.[SP.Betrag!]).toBe('23,45');
    expect(z[2]?.[SP.Betrag!]).toBe('-25,01');
  });

  it('Anführungszeichen bei ; und " und Zeilenumbruch im Text', () => {
    expect(text).toContain(';"Brot; Milch und ""Bio""-Eier";');
    expect(text).toContain(';"zwei\nZeilen";');
    const z = leseCsv(text);
    expect(z[1]?.[SP.Notiz!]).toBe('Brot; Milch und "Bio"-Eier');
    expect(z[2]?.[SP.Notiz!]).toBe('zwei\nZeilen');
    expect(z).toHaveLength(3);
  });

  it('Teilung als Text: Verhältnis und fester Betrag', () => {
    const z = leseCsv(text);
    expect(z[1]?.[SP.Teilung!]).toBe(`${basis.teil_a}:${basis.teil_b}`);
    expect(z[2]?.[SP.Teilung!]).toBe('fest 10,00 / 15,01');
  });

  it('Blob ist UTF-8 mit BOM (Bytes EF BB BF)', async () => {
    const blob = csvAlsBlob(text);
    expect(blob.type).toBe('text/csv;charset=utf-8');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  });
});

describe('X2 Formelschutz (s15)', () => {
  const bestand = testBestand();
  const s15 = eintrag(bestand, 's15');
  const z = leseCsv(csvFuerEintraege([s15], bestand));

  it('Text mit =, +, -, @ am Anfang bekommt ein Hochkomma', () => {
    expect(z[1]?.[SP['Händler']!]).toBe("'@home Möbel");
    expect(z[1]?.[SP.Notiz!]).toBe("'-10 % Rabatt");
  });

  it('auch = und + und Tabulator', () => {
    const t = leseCsv(
      csvFuerEintraege(
        [
          { ...s15, haendler: '=SUMME(A1)', notiz: '+43 664', anlass: '\tx' },
        ],
        bestand,
      ),
    );
    expect(t[1]?.[SP['Händler']!]).toBe("'=SUMME(A1)");
    expect(t[1]?.[SP.Notiz!]).toBe("'+43 664");
    expect(t[1]?.[SP.Anlass!]).toBe("'\tx");
  });

  it('Beträge bleiben Zahlen ohne Hochkomma', () => {
    const t = leseCsv(csvFuerEintraege([{ ...s15, betrag_cent: -500 }], bestand));
    expect(t[1]?.[SP.Betrag!]).toBe('-5,00');
  });
});

describe('X3 Umlaute (s16)', () => {
  it('bleiben unverändert', () => {
    const bestand = testBestand();
    const z = leseCsv(csvFuerEintraege([eintrag(bestand, 's16')], bestand));
    expect(z[1]?.[SP['Händler']!]).toBe('Gärtnerei Öhlinger');
    expect(z[1]?.[SP.Betrag!]).toBe('43,20');
  });
});

describe('X4 Summe der Betragsspalte = Statistiksumme', () => {
  it('Juni bis November 2026', () => {
    const bestand = testBestand();
    const zeitraum = { von: '2026-06-01', bis: '2026-11-30' };
    const z = leseCsv(csvFuerZeitraum(bestand, zeitraum));
    const summe = z.slice(1).reduce((s, r) => s + centAus(r[SP.Betrag!]!), 0);
    const k = kennzahlen(bestand.eintraege, leererFilter({ art: 'bereich', ...zeitraum }), HEUTE);
    expect(z.length - 1).toBe(k.anzahl);
    expect(summe).toBe(k.summe_cent);
  });

  it('Zeitraum: gelöschte fehlen, Reihenfolge nach Datum', () => {
    const bestand = testBestand();
    const z = leseCsv(csvFuerZeitraum(bestand, { von: '2026-10-01', bis: '2026-10-31' }));
    const daten = z.slice(1).map((r) => r[SP.Datum!]!.split('.').reverse().join('-'));
    expect([...daten].sort()).toEqual(daten);
    // s09 ist gelöscht (Billa, 15.10.2026, 5,00 €).
    expect(z.some((r) => r[SP['Händler']!] === 'Billa' && r[SP.Betrag!] === '5,00' && r[SP.Datum!] === '15.10.2026')).toBe(
      false,
    );
  });

  it('Abgerechnet zeigt den Stichtag, offen bleibt leer', () => {
    const bestand = testBestand();
    const ab = bestand.abrechnungen.find((a) => a.id === 'AB1')!;
    const s10 = eintrag(bestand, 's10');
    const s08 = eintrag(bestand, 's08');
    const z = leseCsv(csvFuerEintraege([s10, s08], bestand));
    expect(z[1]?.[SP.Abgerechnet!]).toBe(ab.bis_datum.split('-').reverse().join('.'));
    expect(z[2]?.[SP.Abgerechnet!]).toBe('');
  });

  it('Namen statt Kürzel, Zeitpunkt in Wiener Zeit', () => {
    const bestand = testBestand();
    const s16 = eintrag(bestand, 's16');
    const z = leseCsv(
      csvFuerEintraege([{ ...s16, bezahlt_von: 'B', erfasst_von: 'A', erfasst_am: '2026-06-06T22:30:00Z' }], bestand),
    );
    expect(z[1]?.[SP['Bezahlt von']!]).toBe('Anna');
    expect(z[1]?.[SP['Erfasst von']!]).toBe('Max');
    // Sommerzeit: UTC + 2 → nächster Tag 00:30.
    expect(z[1]?.[SP['Erfasst am']!]).toBe('07.06.2026 00:30');
    expect(z[1]?.[SP.Kategorie!]).toBe(bestand.kategorien.find((k) => k.id === s16.kategorie_id)!.name);
  });
});

describe('X6 csvFuerEintraege mit den Testfiltern FC und FE', () => {
  for (const kuerzel of ['FC', 'FE'] as const) {
    it(kuerzel, () => {
      const bestand = testBestand();
      const filter = TESTFILTER[kuerzel].filter as unknown as Filter;
      // Die Liste zeigt die jüngsten zuerst; der Export behält genau diese Reihenfolge.
      const gezeigt = wendeFilterAn(bestand.eintraege, filter, HEUTE).sort((a, b) =>
        a.datum === b.datum ? b.id.localeCompare(a.id) : b.datum.localeCompare(a.datum),
      );
      const z = leseCsv(csvFuerEintraege(gezeigt, bestand));
      const zeilen = z.slice(1);
      expect(zeilen).toHaveLength(gezeigt.length);
      zeilen.forEach((r, i) => {
        const e = gezeigt[i]!;
        expect(r[SP.Datum!]).toBe(e.datum.split('-').reverse().join('.'));
        expect(centAus(r[SP.Betrag!]!)).toBe(e.betrag_cent);
        expect(r[SP.Zahlungsart!]).not.toBe('');
      });
      expect(zeilen.some((r) => /summe/i.test(r.join(';')))).toBe(false);
      const summe = zeilen.reduce((s, r) => s + centAus(r[SP.Betrag!]!), 0);
      expect(summe).toBe(kennzahlen(bestand.eintraege, filter, HEUTE).summe_cent);
      if (kuerzel === 'FE') {
        expect(summe).toBe(152_700);
        expect(zeilen.every((r) => r[SP.Anlass!] === 'Urlaub Kärnten 2026')).toBe(true);
      } else {
        expect(zeilen.every((r) => r[SP.Zahlungsart!] === 'Pluxee-Gutschein')).toBe(true);
        const z0 = loeseZeitraum(filter.zeitraum, HEUTE, fruehestesDatum(bestand.eintraege));
        expect(z0).toEqual({ von: '2026-01-01', bis: '2026-12-01' });
      }
    });
  }
});
