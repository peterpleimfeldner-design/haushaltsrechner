import { describe, expect, it } from 'vitest';
import {
  heuteWien,
  istGueltigesDatum,
  letzterTagImMonat,
  monatVon,
  plusTage,
  tageZwischen,
  zeigeDatum,
} from '../src/datum';

describe('D1 heuteWien', () => {
  const faelle: [string, string][] = [
    // Silvester: Wien ist im Winter UTC+1.
    ['2026-12-31T22:30:00Z', '2026-12-31'],
    ['2026-12-31T23:30:00Z', '2027-01-01'],
    // Zeitumstellung auf Sommerzeit am 29.03.2026 um 01:00 UTC.
    ['2026-03-28T22:30:00Z', '2026-03-28'],
    ['2026-03-28T23:30:00Z', '2026-03-29'],
    ['2026-03-29T22:30:00Z', '2026-03-30'],
    // Zeitumstellung auf Winterzeit am 25.10.2026 um 01:00 UTC.
    ['2026-10-24T22:30:00Z', '2026-10-25'],
    ['2026-10-25T22:30:00Z', '2026-10-25'],
    ['2026-10-25T23:30:00Z', '2026-10-26'],
    // Feste Uhr der Tests (Teil 4, 4.1).
    ['2026-12-01T08:00:00Z', '2026-12-01'],
  ];
  it.each(faelle)('%s → %s', (zeit, soll) => {
    expect(heuteWien(new Date(zeit))).toBe(soll);
  });
});

describe('D2 plusTage', () => {
  const faelle: [string, number, string][] = [
    ['2026-12-17', 0, '2026-12-17'],
    ['2026-01-31', 1, '2026-02-01'],
    ['2026-12-31', 1, '2027-01-01'],
    ['2027-01-01', -1, '2026-12-31'],
    ['2028-02-28', 1, '2028-02-29'],
    ['2028-02-29', 1, '2028-03-01'],
    ['2026-02-28', 1, '2026-03-01'],
    ['2026-03-28', 2, '2026-03-30'],
    ['2026-10-24', 2, '2026-10-26'],
    ['2026-11-28', -60, '2026-09-29'],
    ['2026-01-01', 365, '2027-01-01'],
  ];
  it.each(faelle)('%s %+i → %s', (datum, n, soll) => {
    expect(plusTage(datum, n)).toBe(soll);
  });
});

describe('D3 tageZwischen', () => {
  it('zählt ganze Tage über die Zeitumstellung hinweg', () => {
    expect(tageZwischen('2026-03-28', '2026-03-30')).toBe(2);
    expect(tageZwischen('2026-10-24', '2026-10-26')).toBe(2);
    expect(tageZwischen('2026-03-01', '2026-11-01')).toBe(245);
  });

  it('ist b minus a, also negativ, wenn b vor a liegt', () => {
    expect(tageZwischen('2026-11-30', '2026-12-01')).toBe(1);
    expect(tageZwischen('2026-12-01', '2026-11-30')).toBe(-1);
    expect(tageZwischen('2026-12-17', '2026-12-17')).toBe(0);
    expect(tageZwischen('2028-02-01', '2028-03-01')).toBe(29);
  });
});

describe('D4 istGueltigesDatum', () => {
  it.each(['2026-12-17', '2028-02-29', '2000-01-01', '2026-01-31'])('%s ist gültig', (text) => {
    expect(istGueltigesDatum(text)).toBe(true);
  });
  it.each(['2026-02-30', '2026-13-01', '26-1-1', '2027-02-29', '2026-00-10', '2026-04-31', '', '2026-12-1', '2026-12-17T00:00:00Z', ' 2026-12-17'])(
    '%j ist ungültig',
    (text) => {
      expect(istGueltigesDatum(text)).toBe(false);
    },
  );
});

describe('monatVon, zeigeDatum, letzterTagImMonat', () => {
  it('monatVon liefert JJJJ-MM', () => {
    expect(monatVon('2026-12-17')).toBe('2026-12');
  });

  it('zeigeDatum liefert TT.MM.JJJJ', () => {
    expect(zeigeDatum('2026-12-07')).toBe('07.12.2026');
  });

  it('letzterTagImMonat kennt Schaltjahre', () => {
    expect(letzterTagImMonat(2026, 2)).toBe(28);
    expect(letzterTagImMonat(2028, 2)).toBe(29);
    expect(letzterTagImMonat(2100, 2)).toBe(28);
    expect(letzterTagImMonat(2000, 2)).toBe(29);
    expect(letzterTagImMonat(2026, 4)).toBe(30);
    expect(letzterTagImMonat(2026, 12)).toBe(31);
  });
});
