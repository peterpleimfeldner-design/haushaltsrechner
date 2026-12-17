/** ZU15 Fixkosten (Teil 2, 2.13.2). */
import { describe, expect, it } from 'vitest';
import type { Intervall, Vorlage } from '../../src/typen';
import { fixkosten, intervallText } from '../../src/zusatz/fixkosten';

const HEUTE = '2026-12-17';

function v(id: string, teil: Partial<Vorlage> = {}): Vorlage {
  return {
    id,
    haendler: id,
    betrag_cent: 1000,
    kategorie_id: 'sonstiges',
    bezahlt_von: 'A',
    teil_art: 'V',
    teil_a: 1,
    teil_b: 1,
    zahlungsart_id: 'konto',
    intervall_monate: 1,
    tag_im_monat: 5,
    start_datum: '2026-01-05',
    ende_datum: '',
    aktiv: true,
    notiz: '',
    naechste_faelligkeit: '2027-01-05',
    geaendert_von: 'A',
    geaendert_am: '2026-01-01T00:00:00Z',
    version: 1,
    rev: 1,
    ...teil,
  };
}

describe('ZU15 fixkosten', () => {
  it('Beispiel aus Teil 2: Strom 89,00 € monatlich und Versicherung 240,00 € jährlich', () => {
    const f = fixkosten(
      [
        v('strom', { haendler: 'Energie AG', betrag_cent: 8900, kategorie_id: 'strom', tag_im_monat: 5, start_datum: '2026-06-05', naechste_faelligkeit: '2026-12-05' }),
        v('vers', { haendler: 'Versicherung', betrag_cent: 24000, intervall_monate: 12, tag_im_monat: 15, start_datum: '2026-03-15', naechste_faelligkeit: '2027-03-15' }),
      ],
      HEUTE,
    );
    expect(f.zeilen.map((z) => [z.vorlage_id, z.monat_cent, z.jahr_cent])).toEqual([
      ['strom', 8900, 106800],
      ['vers', 2000, 24000],
    ]);
    expect(f.summe_monat_cent).toBe(10900);
    expect(f.summe_jahr_cent).toBe(130800);
    // Strom am 05.12. schon fällig gewesen: nächster Termin nach heute ist der 05.01.
    expect(f.zeilen[0]!.naechste_faelligkeit).toBe('2027-01-05');
    expect(f.zeilen[1]!.naechste_faelligkeit).toBe('2027-03-15');
  });

  it.each<[Intervall, number, number]>([
    [1, 1200, 14400],
    [2, 600, 7200],
    [3, 400, 4800],
    [6, 200, 2400],
    [12, 100, 1200],
  ])('Intervall %i Monate: 12,00 € → %i Cent im Monat, %i im Jahr', (intervall_monate, monat, jahr) => {
    const f = fixkosten([v('x', { betrag_cent: 1200, intervall_monate })], HEUTE);
    expect(f.zeilen[0]).toMatchObject({ monat_cent: monat, jahr_cent: jahr });
  });

  it('Monatswert wird kaufmännisch gerundet', () => {
    // 10,00 € alle 3 Monate → 3,333… → 3,33 €; 10,01 € alle 6 Monate → 1,668… → 1,67 €.
    expect(fixkosten([v('x', { intervall_monate: 3 })], HEUTE).zeilen[0]!.monat_cent).toBe(333);
    expect(fixkosten([v('x', { betrag_cent: 1001, intervall_monate: 6 })], HEUTE).zeilen[0]!.monat_cent).toBe(167);
  });

  it('abgeschaltete und beendete Vorlagen fehlen, eine laufende mit Ende bleibt', () => {
    const f = fixkosten(
      [
        v('aus', { aktiv: false }),
        v('vorbei', { ende_datum: '2026-12-16' }),
        v('heute_zu_ende', { ende_datum: HEUTE, naechste_faelligkeit: '' }),
        v('laeuft', { ende_datum: '2027-06-30' }),
      ],
      HEUTE,
    );
    expect(f.zeilen.map((z) => z.vorlage_id)).toEqual(['laeuft']);
  });

  it('noch nicht gestartete Vorlage zählt mit, nächste Fälligkeit ist ihr Start', () => {
    const f = fixkosten([v('neu', { start_datum: '2027-02-01', tag_im_monat: 1, naechste_faelligkeit: '2027-02-01' })], HEUTE);
    expect(f.zeilen[0]!.naechste_faelligkeit).toBe('2027-02-01');
  });

  it('Anteile je Person aus berechneAnteile auf den Jahresbetrag', () => {
    const f = fixkosten(
      [
        v('halb', { betrag_cent: 8900 }), // 1.068,00 → 534,00 / 534,00
        v('drittel', { betrag_cent: 1001, bezahlt_von: 'B', teil_a: 1, teil_b: 2 }), // 120,12 → A trägt 40,04 (abgerundet), B 80,08
        v('nur_a', { betrag_cent: 48600, intervall_monate: 6, teil_a: 1, teil_b: 0 }), // 972,00 nur A
        v('fest', { betrag_cent: 1000, teil_art: 'B', teil_a: 300, teil_b: 700 }), // je Termin 3,00 / 7,00 → im Jahr 36,00 / 84,00
      ],
      HEUTE,
    );
    const je = Object.fromEntries(f.zeilen.map((z) => [z.vorlage_id, [z.jahr_a_cent, z.jahr_b_cent]]));
    expect(je).toEqual({
      halb: [53400, 53400],
      drittel: [4004, 8008],
      nur_a: [97200, 0],
      fest: [3600, 8400],
    });
    expect(f.jahr_a_cent).toBe(53400 + 4004 + 97200 + 3600);
    expect(f.jahr_b_cent).toBe(53400 + 8008 + 0 + 8400);
    expect(f.jahr_a_cent + f.jahr_b_cent).toBe(f.summe_jahr_cent);
  });

  it('sortiert nach Monatsbetrag absteigend, dann nach Händler; leer ohne Vorlagen', () => {
    const f = fixkosten([v('b', { haendler: 'B' }), v('gross', { betrag_cent: 5000 }), v('a', { haendler: 'A' })], HEUTE);
    expect(f.zeilen.map((z) => z.vorlage_id)).toEqual(['gross', 'a', 'b']);
    expect(fixkosten([], HEUTE)).toEqual({ zeilen: [], summe_monat_cent: 0, summe_jahr_cent: 0, jahr_a_cent: 0, jahr_b_cent: 0 });
  });

  it('intervallText', () => {
    expect([1, 2, 3, 6, 12].map((i) => intervallText(i as Intervall))).toEqual([
      'monatlich',
      'alle 2 Monate',
      'vierteljährlich',
      'halbjährlich',
      'jährlich',
    ]);
  });
});
