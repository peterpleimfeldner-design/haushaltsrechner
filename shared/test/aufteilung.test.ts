import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { berechneAnteile } from '../src/aufteilung';
import type { Person } from '../src/typen';
import { KONTROLLSATZ } from './hilfen/kontrollsatz';

const LAEUFE = 10_000;
const anderePerson = (p: Person): Person => (p === 'A' ? 'B' : 'A');

const betragArb = fc.integer({ min: -9_999_999, max: 9_999_999 }).filter((b) => b !== 0);
const personArb = fc.constantFrom<Person>('A', 'B');
const teileArb = fc
  .tuple(fc.integer({ min: 0, max: 10_000 }), fc.integer({ min: 0, max: 10_000 }))
  .filter(([a, b]) => a + b >= 1);

describe('R1 Kontrollsatz Zeile für Zeile', () => {
  for (const k of KONTROLLSATZ) {
    it(`${k.nr} ${k.haendler}: Anteil A ${k.anteil_a_cent}, Anteil B ${k.anteil_b_cent}`, () => {
      expect(berechneAnteile(k.betrag_cent, k.bezahlt_von, k.teil_art, k.teil_a, k.teil_b)).toEqual({
        a: k.anteil_a_cent,
        b: k.anteil_b_cent,
      });
    });
  }

  it('s21 und s22 aus Teil 4 (Pluxee) rechnen wie jede andere Zahlung', () => {
    expect(berechneAnteile(3840, 'B', 'V', 1, 1)).toEqual({ a: 1920, b: 1920 });
    expect(berechneAnteile(2500, 'A', 'V', 1, 2)).toEqual({ a: 834, b: 1666 });
  });
});

describe('R7 fester Betrag und ungültige Teilung werfen', () => {
  it('fester Betrag mit falscher Summe wirft', () => {
    expect(() => berechneAnteile(8750, 'B', 'B', 5000, 3000)).toThrow(/Teilung|Betrag/);
  });
  it('fester Betrag bei Gutschrift: Teile ohne Vorzeichen, Anteile mit', () => {
    expect(berechneAnteile(-1000, 'A', 'B', 300, 700)).toEqual({ a: -300, b: -700 });
  });
  it('Verhältnis mit Summe 0 wirft', () => {
    expect(() => berechneAnteile(1000, 'A', 'V', 0, 0)).toThrow(/Teilung|Betrag/);
  });
  it('Betrag 0 wirft', () => {
    expect(() => berechneAnteile(0, 'A', 'V', 1, 1)).toThrow(/Teilung|Betrag/);
  });
});

describe('R3 Eigenschaftstests der Aufteilung (Teil 2, 2.12, je 10 000 Fälle)', () => {
  it('1. a + b = betrag_cent', () => {
    fc.assert(
      fc.property(betragArb, personArb, teileArb, (betrag, zahler, [ta, tb]) => {
        const { a, b } = berechneAnteile(betrag, zahler, 'V', ta, tb);
        return Number.isInteger(a) && Number.isInteger(b) && a + b === betrag;
      }),
      { numRuns: LAEUFE },
    );
  });

  it('2. Anteil der Person, die nicht bezahlt hat, liegt unter 1 Cent unter dem genauen Wert und nie darüber', () => {
    fc.assert(
      fc.property(betragArb, personArb, teileArb, (betrag, zahler, [ta, tb]) => {
        const anteile = berechneAnteile(betrag, zahler, 'V', ta, tb);
        const q = Math.abs(zahler === 'A' ? anteile.b : anteile.a);
        const n = zahler === 'A' ? tb : ta;
        const genau_mal_summe = Math.abs(betrag) * n; // genauer Wert × (ta + tb)
        const s = ta + tb;
        return q * s <= genau_mal_summe && genau_mal_summe < (q + 1) * s;
      }),
      { numRuns: LAEUFE },
    );
  });

  it('3. Tauschen der Personen tauscht die Anteile', () => {
    fc.assert(
      fc.property(betragArb, personArb, teileArb, (betrag, zahler, [ta, tb]) => {
        const hin = berechneAnteile(betrag, zahler, 'V', ta, tb);
        const zurueck = berechneAnteile(betrag, anderePerson(zahler), 'V', tb, ta);
        return hin.a === zurueck.b && hin.b === zurueck.a;
      }),
      { numRuns: LAEUFE },
    );
  });

  it('4. Erweitern des Verhältnisses ändert nichts', () => {
    fc.assert(
      fc.property(
        betragArb,
        personArb,
        fc.tuple(fc.integer({ min: 0, max: 100 }), fc.integer({ min: 0, max: 100 })).filter(([a, b]) => a + b >= 1),
        fc.integer({ min: 2, max: 100 }),
        (betrag, zahler, [ta, tb], k) => {
          const einfach = berechneAnteile(betrag, zahler, 'V', ta, tb);
          const erweitert = berechneAnteile(betrag, zahler, 'V', ta * k, tb * k);
          return einfach.a === erweitert.a && einfach.b === erweitert.b;
        },
      ),
      { numRuns: LAEUFE },
    );
    expect(berechneAnteile(1000, 'A', 'V', 1, 2)).toEqual(berechneAnteile(1000, 'A', 'V', 50, 100));
    expect(berechneAnteile(1000, 'B', 'V', 2, 4)).toEqual(berechneAnteile(1000, 'B', 'V', 1, 2));
  });

  it('5. 1:0 und 0:1 geben den ganzen Betrag an eine Person, unabhängig vom Zahler', () => {
    fc.assert(
      fc.property(betragArb, personArb, (betrag, zahler) => {
        const nurA = berechneAnteile(betrag, zahler, 'V', 1, 0);
        const nurB = berechneAnteile(betrag, zahler, 'V', 0, 1);
        return nurA.a === betrag && nurA.b === 0 && nurB.a === 0 && nurB.b === betrag;
      }),
      { numRuns: LAEUFE },
    );
  });
});
