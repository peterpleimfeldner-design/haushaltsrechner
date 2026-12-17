import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import {
  betragAusEingabe,
  eingabeAusBetrag,
  leseBetrag,
  runde,
  tippeBetrag,
  zeigeBetrag,
  zeigeBetragMitVorzeichen,
  type Taste,
} from '../src/geld';

const NBSP = ' ';
const MINUS = '−';

function tippe(folge: Taste[], start = ''): string {
  return folge.reduce((text, taste) => tippeBetrag(text, taste), start);
}

describe('G1 leseBetrag: Tabelle aus Teil 2, 2.1', () => {
  const faelle: [string, number | null][] = [
    ['23,45', 2345],
    ['23.45', 2345],
    ['1.234,56', 123456],
    ['1,234.56', 123456],
    ['€ 23,45', 2345],
    ['23,45 EUR', 2345],
    ['23,-', 2300],
    ['23', 2300],
    ['23,5', 2350],
    ['-5,00', -500],
    ['0,01', 1],
    ['23,456', null],
    ['abc', null],
    ['', null],
    ['1.2.3', null],
  ];
  it.each(faelle)('%j → %j', (text, soll) => {
    expect(leseBetrag(text)).toBe(soll);
  });

  it('liest auch das echte Minuszeichen, geschützte Leerzeichen und die Endungen .- und ,–', () => {
    expect(leseBetrag(`${MINUS}25,01`)).toBe(-2501);
    expect(leseBetrag(`1${NBSP}234,56${NBSP}€`)).toBe(123456);
    expect(leseBetrag('23.-')).toBe(2300);
    expect(leseBetrag('23,–')).toBe(2300);
  });

  it('liest einen einzelnen Punkt mit drei Ziffern als Tausender, ein Komma mit drei Ziffern nicht (Tabelle: 23,456 → null)', () => {
    expect(leseBetrag('1.234')).toBe(123400);
    expect(leseBetrag('1.234.567')).toBe(123456700);
    expect(leseBetrag('1,234')).toBeNull();
    expect(leseBetrag('1,234,567')).toBeNull();
    expect(leseBetrag('1234.567')).toBeNull();
    expect(leseBetrag('12345,678')).toBeNull();
  });

  it('lehnt fremde Zeichen und leere Teile ab', () => {
    expect(leseBetrag('12a,00')).toBeNull();
    expect(leseBetrag('€')).toBeNull();
    expect(leseBetrag('-')).toBeNull();
    expect(leseBetrag(',50')).toBeNull();
    expect(leseBetrag('5,')).toBeNull();
  });
});

describe('G2 zeigeBetrag', () => {
  const faelle: [number, string][] = [
    [0, `0,00${NBSP}€`],
    [1, `0,01${NBSP}€`],
    [99, `0,99${NBSP}€`],
    [100, `1,00${NBSP}€`],
    [2345, `23,45${NBSP}€`],
    [123456, `1.234,56${NBSP}€`],
    [-2501, `${MINUS}25,01${NBSP}€`],
    [9999999, `99.999,99${NBSP}€`],
    [-123456789, `${MINUS}1.234.567,89${NBSP}€`],
  ];
  it.each(faelle)('%i → %j', (cent, soll) => {
    expect(zeigeBetrag(cent)).toBe(soll);
  });

  it('zeigeBetragMitVorzeichen setzt + vor positive Beträge, sonst wie zeigeBetrag', () => {
    expect(zeigeBetragMitVorzeichen(2345)).toBe(`+23,45${NBSP}€`);
    expect(zeigeBetragMitVorzeichen(-2501)).toBe(`${MINUS}25,01${NBSP}€`);
    expect(zeigeBetragMitVorzeichen(0)).toBe(`0,00${NBSP}€`);
  });
});

describe('G3 Rückweg', () => {
  it('leseBetrag(zeigeBetrag(x)) = x für 1000 Zufallswerte', () => {
    fc.assert(
      fc.property(fc.integer({ min: -9_999_999, max: 9_999_999 }), (x) => leseBetrag(zeigeBetrag(x)) === x),
      { numRuns: 1000, seed: 20261217 },
    );
  });
});

describe('G4 Betragseingabe mit Komma: Tabelle aus Teil 2, 2.1', () => {
  const faelle: [Taste[], string, number][] = [
    [['1', '0'], '10', 1000],
    [['1', ',', '2'], '1,2', 120],
    [['2', '3', ',', '4', '5'], '23,45', 2345],
    [[',', '5'], '0,5', 50],
    [['0', '7'], '7', 700],
    [['1', ',', '2', '3', '4'], '1,23', 123],
    [['1', ',', ','], '1,', 100],
    [['1', '2', '3', '4', '5', '6'], '12345', 1234500],
    [['1', ',', '2', 'loeschen', 'loeschen'], '1', 100],
    [[], '', 0],
  ];
  it.each(faelle)('%j → Text %j, %i Cent', (folge, text, cent) => {
    const ergebnis = tippe(folge);
    expect(ergebnis).toBe(text);
    expect(betragAusEingabe(ergebnis)).toBe(cent);
  });

  it('0 nach 0 bleibt "0"', () => {
    expect(tippe(['0', '0'])).toBe('0');
  });

  it('Löschen am leeren Text bleibt leer, alles_loeschen leert', () => {
    expect(tippeBetrag('', 'loeschen')).toBe('');
    expect(tippeBetrag('123,45', 'alles_loeschen')).toBe('');
  });

  it('nach dem Komma sind Ziffern frei, auch Nullen', () => {
    expect(tippe(['0', ',', '0', '5'])).toBe('0,05');
    expect(betragAusEingabe('0,05')).toBe(5);
  });
});

describe('G5 eingabeAusBetrag', () => {
  const faelle: [number, string][] = [
    [0, '0'],
    [5, '0,05'],
    [120, '1,20'],
    [1000, '10'],
    [2345, '23,45'],
    [9999999, '99999,99'],
  ];
  it.each(faelle)('%i → %j und zurück', (cent, text) => {
    expect(eingabeAusBetrag(cent)).toBe(text);
    expect(betragAusEingabe(text)).toBe(cent);
  });

  it('nimmt den Betrag ohne Vorzeichen', () => {
    expect(eingabeAusBetrag(-2345)).toBe('23,45');
  });
});

describe('G6 Zufallstest der Tastenfolgen (Teil 2, 2.12)', () => {
  const taste = fc.constantFrom<Taste>('0', '1', '2', '3', '4', '5', '6', '7', '8', '9', ',', 'loeschen', 'alles_loeschen');

  it('der Text bleibt immer gültig und liest sich gleich', () => {
    fc.assert(
      fc.property(fc.array(taste, { maxLength: 30 }), (folge) => {
        const text = tippe(folge);
        expect(text).toMatch(/^(|0|[1-9]\d{0,4})(,\d{0,2})?$/);
        expect((text.match(/,/g) ?? []).length).toBeLessThanOrEqual(1);
        const cent = betragAusEingabe(text);
        expect(cent).toBeGreaterThanOrEqual(0);
        expect(cent).toBeLessThanOrEqual(9_999_999);
        if (text !== '' && !text.endsWith(',')) {
          expect(leseBetrag(text)).toBe(cent);
        }
      }),
      { numRuns: 5000, seed: 20261217 },
    );
  });

  it('betragAusEingabe(eingabeAusBetrag(c)) = c im ganzen Bereich', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 9_999_999 }), (c) => betragAusEingabe(eingabeAusBetrag(c)) === c),
      { numRuns: 5000, seed: 20261217 },
    );
  });
});

describe('runde: kaufmännisch mit ganzen Zahlen (Teil 2, 2.10.3)', () => {
  it('rundet halbe Werte vom Nullpunkt weg', () => {
    expect(runde(5, 2)).toBe(3);
    expect(runde(-5, 2)).toBe(-3);
    expect(runde(4, 3)).toBe(1);
    expect(runde(10_791_000, 35_222)).toBe(306);
    expect(runde(0, 7)).toBe(0);
    expect(runde(8900, 1)).toBe(8900);
  });

  it('wirft bei einem Teiler kleiner 1', () => {
    expect(() => runde(5, 0)).toThrow();
  });
});
