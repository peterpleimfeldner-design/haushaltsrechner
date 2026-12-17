import { describe, expect, it } from 'vitest';
import { findeDuplikate, moeglicheDoppelte } from '../src/duplikat';
import { eintrag, ids } from './suchen-hilfe';

describe('S1 Abstand in Tagen', () => {
  const kandidat = { id: 'neu', datum: '2026-12-10', betrag_cent: 2345 };

  it('7 Tage auseinander ist ein Duplikat, in beide Richtungen', () => {
    const vor = eintrag({ id: 'vor', datum: '2026-12-03' });
    const nach = eintrag({ id: 'nach', datum: '2026-12-17' });
    expect(ids(findeDuplikate(kandidat, [vor, nach]))).toEqual(expect.arrayContaining(['vor', 'nach']));
  });

  it('8 Tage auseinander ist keines', () => {
    const vor = eintrag({ id: 'vor', datum: '2026-12-02' });
    const nach = eintrag({ id: 'nach', datum: '2026-12-18' });
    expect(findeDuplikate(kandidat, [vor, nach])).toEqual([]);
  });

  it('der Kandidat selbst, gelöschte und andere Beträge zählen nicht; abgerechnete zählen', () => {
    const selbst = eintrag({ id: 'neu', datum: '2026-12-10' });
    const geloescht = eintrag({ id: 'weg', datum: '2026-12-10', geloescht: true });
    const anders = eintrag({ id: 'anders', datum: '2026-12-10', betrag_cent: 2346 });
    const abgerechnet = eintrag({ id: 'alt', datum: '2026-12-09', abrechnung_id: 'r1' });
    expect(ids(findeDuplikate(kandidat, [selbst, geloescht, anders, abgerechnet]))).toEqual(['alt']);
  });

  it('sortiert nach Abstand, dann erfasst_am absteigend', () => {
    const fern = eintrag({ id: 'fern', datum: '2026-12-04', erfasst_am: '2026-12-11T09:00:00Z' });
    const nahFrueh = eintrag({ id: 'nahFrueh', datum: '2026-12-11', erfasst_am: '2026-12-11T08:00:00Z' });
    const nahSpaet = eintrag({ id: 'nahSpaet', datum: '2026-12-09', erfasst_am: '2026-12-11T10:00:00Z' });
    expect(ids(findeDuplikate(kandidat, [fern, nahFrueh, nahSpaet]))).toEqual(['nahSpaet', 'nahFrueh', 'fern']);
  });
});

describe('S2 Vorzeichen', () => {
  it('gleicher Betrag mit anderem Vorzeichen ist kein Duplikat', () => {
    const gutschrift = eintrag({ id: 'g', datum: '2026-12-10', betrag_cent: -2345 });
    expect(findeDuplikate({ id: 'neu', datum: '2026-12-10', betrag_cent: 2345 }, [gutschrift])).toEqual([]);
  });

  it('zwei gleiche Gutschriften sind Duplikate', () => {
    const gutschrift = eintrag({ id: 'g', datum: '2026-12-10', betrag_cent: -500 });
    expect(ids(findeDuplikate({ id: 'neu', datum: '2026-12-11', betrag_cent: -500 }, [gutschrift]))).toEqual(['g']);
  });
});

describe('S3 Storno-Paare', () => {
  const original = eintrag({ id: 'orig', datum: '2026-12-05', betrag_cent: 2345, abrechnung_id: 'r1' });
  const storno = eintrag({ id: 'storno', datum: '2026-12-06', betrag_cent: -2345, quelle: 'korrektur', korrektur_zu: 'orig', kein_duplikat: true });
  const neu = eintrag({ id: 'neu', datum: '2026-12-06', betrag_cent: 2345, quelle: 'korrektur', korrektur_zu: 'orig', kein_duplikat: true });

  it('die Berichtigung findet ihr Original nicht als Duplikat', () => {
    expect(findeDuplikate(neu, [original, storno])).toEqual([]);
  });

  it('das Original findet seine Berichtigung nicht als Duplikat', () => {
    expect(findeDuplikate(original, [neu, storno])).toEqual([]);
  });

  it('Storno und Berichtigung zum selben Original sind verbunden', () => {
    const neuNegativ = eintrag({ id: 'n2', datum: '2026-12-06', betrag_cent: -2345, quelle: 'korrektur', korrektur_zu: 'orig' });
    expect(findeDuplikate(neuNegativ, [storno])).toEqual([]);
  });

  it('kein Paar in „Vielleicht doppelt“', () => {
    expect(moeglicheDoppelte([original, storno, neu])).toEqual([]);
  });
});

describe('S4 kein_duplikat am späteren Eintrag', () => {
  it('später erfasster mit kein_duplikat = true: kein Paar', () => {
    const a = eintrag({ id: 'a', erfasst_am: '2026-12-01T08:00:00Z' });
    const b = eintrag({ id: 'b', erfasst_am: '2026-12-02T08:00:00Z', kein_duplikat: true });
    expect(moeglicheDoppelte([a, b])).toEqual([]);
  });

  it('nur der früher erfasste mit kein_duplikat = true: Paar bleibt', () => {
    const a = eintrag({ id: 'a', erfasst_am: '2026-12-01T08:00:00Z', kein_duplikat: true });
    const b = eintrag({ id: 'b', erfasst_am: '2026-12-02T08:00:00Z' });
    const paare = moeglicheDoppelte([b, a]);
    expect(paare.map(ids)).toEqual([['a', 'b']]);
  });
});

describe('S5 jedes Paar einmal', () => {
  it('drei gleiche Einträge ergeben drei Paare, keines doppelt', () => {
    const a = eintrag({ id: 'a', datum: '2026-12-01', erfasst_am: '2026-12-01T08:00:00Z' });
    const b = eintrag({ id: 'b', datum: '2026-12-02', erfasst_am: '2026-12-02T08:00:00Z' });
    const c = eintrag({ id: 'c', datum: '2026-12-03', erfasst_am: '2026-12-03T08:00:00Z' });
    const x = eintrag({ id: 'x', datum: '2026-12-03', betrag_cent: 999 });
    const paare = moeglicheDoppelte([a, b, c, x]).map(ids);
    expect(paare).toHaveLength(3);
    expect(paare).toEqual([
      ['b', 'c'],
      ['a', 'c'],
      ['a', 'b'],
    ]);
  });

  it('gelöschte Einträge bilden keine Paare', () => {
    const a = eintrag({ id: 'a' });
    const b = eintrag({ id: 'b', geloescht: true, erfasst_am: '2026-12-02T08:00:00Z' });
    expect(moeglicheDoppelte([a, b])).toEqual([]);
  });
});
