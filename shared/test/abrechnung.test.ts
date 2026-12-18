import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import {
  offeneUebertraege,
  uebertragCent,
  berechneAbrechnung,
  offeneEintraege,
  saldoBeitrag,
  standAnzeige,
  type AbrechnungsZahlen,
} from '../src/abrechnung';
import { berechneAnteile } from '../src/aufteilung';
import { zeigeBetrag } from '../src/geld';
import type { Eintrag, Person } from '../src/typen';
import { eintrag, KONTROLLSATZ, kontrollEintraege } from './hilfen/kontrollsatz';

const STICHTAG = '2026-12-17';

/** Satz aus Sicht der Startseite, nur für die Lesbarkeit des Tests. */
function satz(zahlen: AbrechnungsZahlen): string {
  if (zahlen.saldo_cent > 0) return `Sabine schuldet Peter ${zeigeBetrag(zahlen.saldo_cent)}`;
  if (zahlen.saldo_cent < 0) return `Peter schuldet Sabine ${zeigeBetrag(-zahlen.saldo_cent)}`;
  return 'quitt';
}

describe('saldoBeitrag (Kontrollsatz, Spalte „Saldo-Beitrag“)', () => {
  const eintraege = kontrollEintraege();
  for (const k of KONTROLLSATZ) {
    if (k.saldo_beitrag === null) continue;
    it(`${k.nr}: ${k.saldo_beitrag}`, () => {
      const e = eintraege.find((x) => x.id === k.nr)!;
      expect(saldoBeitrag(e)).toBe(k.saldo_beitrag);
    });
  }
});

describe('R2 Summen des Kontrollsatzes', () => {
  const zahlen = berechneAbrechnung(kontrollEintraege(), STICHTAG);

  it('liefert die Werte aus Teil 2, 2.4', () => {
    expect(zahlen.anzahl).toBe(10);
    expect(zahlen.summe_cent).toBe(35_222);
    expect(zahlen.bezahlt_a_cent).toBe(22_182);
    expect(zahlen.bezahlt_b_cent).toBe(13_040);
    expect(zahlen.anteil_a_cent).toBe(11_391);
    expect(zahlen.anteil_b_cent).toBe(23_831);
    expect(zahlen.saldo_cent).toBe(10_791);
  });

  it('Sabine schuldet Peter 107,91 €', () => {
    // geschütztes Leerzeichen aus zeigeBetrag
    expect(satz(zahlen)).toBe('Sabine schuldet Peter 107,91\u00a0€');
  });

  it('ids in der Reihenfolge der Eingabe und frühestes Datum', () => {
    expect(zahlen.ids).toEqual(['K1', 'K2', 'K3', 'K4', 'K5', 'K6', 'K7', 'K8', 'K9', 'K12']);
    expect(zahlen.von_datum).toBe('2026-11-01');
  });

  it('Saldo ist die Summe der Saldo-Beiträge', () => {
    const offen = kontrollEintraege().filter((e) => !e.geloescht && e.abrechnung_id === '');
    expect(offen.reduce((s, e) => s + saldoBeitrag(e), 0)).toBe(zahlen.saldo_cent);
  });
});

describe('R4 gelöschte und abgerechnete Einträge zählen nicht', () => {
  it('offeneEintraege lässt K10 (gelöscht) und K11 (abgerechnet) weg', () => {
    const ids = offeneEintraege(kontrollEintraege()).map((e) => e.id);
    expect(ids).not.toContain('K10');
    expect(ids).not.toContain('K11');
    expect(ids).toHaveLength(10);
  });
  it('berechneAbrechnung lässt sie weg', () => {
    const zahlen = berechneAbrechnung(kontrollEintraege(), STICHTAG);
    expect(zahlen.ids).not.toContain('K10');
    expect(zahlen.ids).not.toContain('K11');
  });
});

describe('R5 Stichtag', () => {
  const e = eintrag({ id: 'x', datum: '2026-11-30', betrag_cent: 1000, anteil_a_cent: 500, anteil_b_cent: 500 });
  it('Eintrag am Stichtag zählt', () => {
    expect(berechneAbrechnung([e], '2026-11-30').ids).toEqual(['x']);
  });
  it('Eintrag am Tag danach zählt nicht', () => {
    expect(berechneAbrechnung([e], '2026-11-29').ids).toEqual([]);
  });
  it('ohne untere Grenze: sehr alte offene Einträge zählen mit', () => {
    const alt = { ...e, id: 'alt', datum: '2001-01-01' };
    expect(berechneAbrechnung([alt, e], '2026-11-30')).toMatchObject({ anzahl: 2, von_datum: '2001-01-01' });
  });
});

describe('R6 leere Liste', () => {
  it('ergibt Nullen und von_datum = null', () => {
    expect(berechneAbrechnung([], STICHTAG)).toEqual({
      ids: [],
      anzahl: 0,
      von_datum: null,
      summe_cent: 0,
      bezahlt_a_cent: 0,
      bezahlt_b_cent: 0,
      anteil_a_cent: 0,
      anteil_b_cent: 0,
      saldo_cent: 0,
    });
  });
});

describe('R9 verletzte Gleichung wirft', () => {
  it('manipulierter anteil_a_cent', () => {
    const e = kontrollEintraege();
    e[0] = { ...e[0]!, anteil_a_cent: e[0]!.anteil_a_cent + 1 };
    expect(() => berechneAbrechnung(e, STICHTAG)).toThrow(/Gleichung/);
  });
});

describe('R10 Zahlungsart ändert nichts', () => {
  it('Kontrollsatz mit vertauschten Zahlungsarten ergibt dieselbe Abrechnung', () => {
    const normal = berechneAbrechnung(kontrollEintraege(), STICHTAG);
    const arten = ['konto', 'bar', 'pluxee', 'za-lagerhaus', ''];
    const vertauscht = kontrollEintraege().map((e, i) => ({ ...e, zahlungsart_id: arten[(i * 7 + 3) % arten.length]! }));
    expect(berechneAbrechnung(vertauscht, STICHTAG)).toEqual(normal);
  });

  it('s21 (Pluxee, B zahlt) und s22 (Pluxee, A zahlt) zählen wie Kartenzahlungen', () => {
    const mache = (zahlungsart_id: string): Eintrag[] => {
      const s21 = berechneAnteile(3840, 'B', 'V', 1, 1);
      const s22 = berechneAnteile(2500, 'A', 'V', 1, 2);
      return [
        eintrag({ id: 's21', datum: '2026-11-17', betrag_cent: 3840, bezahlt_von: 'B', zahlungsart_id, anteil_a_cent: s21.a, anteil_b_cent: s21.b }),
        eintrag({ id: 's22', datum: '2026-11-19', betrag_cent: 2500, bezahlt_von: 'A', teil_a: 1, teil_b: 2, zahlungsart_id, anteil_a_cent: s22.a, anteil_b_cent: s22.b }),
      ];
    };
    const pluxee = mache('pluxee');
    expect(saldoBeitrag(pluxee[0]!)).toBe(-1920);
    expect(saldoBeitrag(pluxee[1]!)).toBe(1666);
    expect(berechneAbrechnung(pluxee, STICHTAG)).toEqual(berechneAbrechnung(mache('konto'), STICHTAG));
  });
});

describe('R11 standAnzeige', () => {
  const zahlen = berechneAbrechnung(kontrollEintraege(), STICHTAG);

  it('Kontrollsatz: 306 ‰, A bekommt 10 791', () => {
    expect(standAnzeige(zahlen, 'A')).toEqual({ richtung: 'bekommt', betrag_cent: 10_791, auslenkung_promille: 306 });
  });
  it('Kontrollsatz: B zahlt 10 791, Auslenkung unabhängig von der Person', () => {
    expect(standAnzeige(zahlen, 'B')).toEqual({ richtung: 'zahlt', betrag_cent: 10_791, auslenkung_promille: 306 });
  });
  it('negativer Saldo: A zahlt, B bekommt, Auslenkung negativ', () => {
    const z: AbrechnungsZahlen = { ...zahlen, saldo_cent: -10_791, bezahlt_a_cent: 0, anteil_a_cent: 10_791 };
    expect(standAnzeige(z, 'A')).toEqual({ richtung: 'zahlt', betrag_cent: 10_791, auslenkung_promille: -306 });
    expect(standAnzeige(z, 'B')).toEqual({ richtung: 'bekommt', betrag_cent: 10_791, auslenkung_promille: -306 });
  });
  it('Saldo 0 → quitt', () => {
    const e = eintrag({ id: 'q', betrag_cent: 1000, bezahlt_von: 'A', teil_a: 1, teil_b: 0, anteil_a_cent: 1000, anteil_b_cent: 0 });
    const z = berechneAbrechnung([e], STICHTAG);
    for (const p of ['A', 'B'] as Person[]) {
      expect(standAnzeige(z, p)).toEqual({ richtung: 'quitt', betrag_cent: 0, auslenkung_promille: 0 });
    }
  });
  it('Begrenzung auf ±1000 (Gutschrift macht die Summe klein)', () => {
    const e1 = eintrag({ id: 'e1', betrag_cent: 1000, bezahlt_von: 'A', teil_a: 0, teil_b: 1, anteil_a_cent: 0, anteil_b_cent: 1000 });
    const e2 = eintrag({ id: 'e2', betrag_cent: -900, bezahlt_von: 'B', teil_a: 1, teil_b: 0, anteil_a_cent: -900, anteil_b_cent: 0 });
    const z = berechneAbrechnung([e1, e2], STICHTAG);
    expect(z.saldo_cent).toBe(1900);
    expect(standAnzeige(z, 'A').auslenkung_promille).toBe(1000);
    const spiegel: AbrechnungsZahlen = { ...z, saldo_cent: -1900 };
    expect(standAnzeige(spiegel, 'B').auslenkung_promille).toBe(-1000);
  });
  it('leere Liste → 0 und quitt', () => {
    expect(standAnzeige(berechneAbrechnung([], STICHTAG), 'A')).toEqual({ richtung: 'quitt', betrag_cent: 0, auslenkung_promille: 0 });
  });
});

describe('R3 Eigenschaftstests der Abrechnung (Teil 2, 2.12, je 10 000 Fälle)', () => {
  const eintragArb = fc
    .record({
      betrag: fc.integer({ min: -9_999_999, max: 9_999_999 }).filter((b) => b !== 0),
      zahler: fc.constantFrom<Person>('A', 'B'),
      fest: fc.boolean(),
      ta: fc.integer({ min: 0, max: 10_000 }),
      tb: fc.integer({ min: 0, max: 10_000 }),
      tag: fc.integer({ min: 1, max: 28 }),
      geloescht: fc.boolean(),
      abgerechnet: fc.boolean(),
      zahlungsart: fc.constantFrom('konto', 'bar', 'pluxee'),
    })
    .map((r) => {
      let teil_art: 'V' | 'B' = 'V';
      let ta = r.ta;
      let tb = r.tb;
      if (r.fest) {
        teil_art = 'B';
        const m = Math.abs(r.betrag);
        ta = r.ta % (m + 1);
        tb = m - ta;
      } else if (ta + tb === 0) {
        ta = 1;
      }
      const anteile = berechneAnteile(r.betrag, r.zahler, teil_art, ta, tb);
      return { r, teil_art, ta, tb, anteile };
    });
  const listeArb = fc.array(eintragArb, { maxLength: 30 }).map((liste) =>
    liste.map(({ r, teil_art, ta, tb, anteile }, i) =>
      eintrag({
        id: `z${i}`,
        datum: `2026-11-${String(r.tag).padStart(2, '0')}`,
        betrag_cent: r.betrag,
        bezahlt_von: r.zahler,
        teil_art,
        teil_a: ta,
        teil_b: tb,
        zahlungsart_id: r.zahlungsart,
        anteil_a_cent: anteile.a,
        anteil_b_cent: anteile.b,
        geloescht: r.geloescht,
        abrechnung_id: r.abgerechnet ? 'AB' : '',
      }),
    ),
  );

  it('6. die drei Gleichungen aus 2.3 gelten für jede Liste', () => {
    fc.assert(
      fc.property(listeArb, fc.integer({ min: 1, max: 30 }), (liste, tag) => {
        const z = berechneAbrechnung(liste, `2026-11-${String(Math.min(tag, 28)).padStart(2, '0')}`);
        return (
          z.bezahlt_a_cent + z.bezahlt_b_cent === z.summe_cent &&
          z.anteil_a_cent + z.anteil_b_cent === z.summe_cent &&
          z.saldo_cent === z.bezahlt_a_cent - z.anteil_a_cent &&
          z.anzahl === z.ids.length
        );
      }),
      { numRuns: 10_000 },
    );
  });

  it('7. Vertauschen der Zahlungsarten ändert die Abrechnung nicht', () => {
    fc.assert(
      fc.property(listeArb, fc.integer({ min: 0, max: 1000 }), (liste, verschiebung) => {
        const arten = liste.map((e) => e.zahlungsart_id);
        const getauscht = liste.map((e, i) => ({ ...e, zahlungsart_id: arten[(i + verschiebung) % arten.length]! }));
        expect(berechneAbrechnung(getauscht, STICHTAG)).toEqual(berechneAbrechnung(liste, STICHTAG));
      }),
      { numRuns: 10_000 },
    );
  });
});

describe('Mitgenommen (offeneUebertraege)', () => {
  const ab = (id: string, bis: string, saldo_cent: number, ausgeglichen_am = '', status: 'abgeschlossen' | 'zurueckgenommen' = 'abgeschlossen') =>
    ({ id, bis_datum: bis, saldo_cent, ausgeglichen_am, status, abgeschlossen_am: `${bis}T20:00:00Z` }) as unknown as import('../src/typen').Abrechnung;
  it('nur abgeschlossene, nicht überwiesene mit Saldo; älteste zuerst', () => {
    const liste = [ab('dez', '2026-12-31', -500), ab('nov', '2026-11-30', 3000), ab('okt', '2026-10-31', 100, '2026-11-02'), ab('weg', '2026-09-30', 70, '', 'zurueckgenommen'), ab('null', '2026-08-31', 0)];
    expect(offeneUebertraege(liste).map((a) => a.id)).toEqual(['nov', 'dez']);
    expect(uebertragCent(offeneUebertraege(liste))).toBe(2500);
    expect(offeneUebertraege(liste, 'dez').map((a) => a.id)).toEqual(['nov']);
  });
});
