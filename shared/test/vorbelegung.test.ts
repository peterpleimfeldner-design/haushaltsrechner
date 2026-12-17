import { describe, expect, it } from 'vitest';
import { haeufigeKategorien, haeufigeZahlungsarten, vorbelegungFuerKategorie } from '../src/vorbelegung';
import { eintrag, ids, kategorie, zahlungsart } from './suchen-hilfe';

const heute = '2026-12-01';

describe('S10 vorbelegungFuerKategorie', () => {
  it('nimmt die Teilung des zuletzt erfassten Eintrags der Kategorie', () => {
    const liste = [
      eintrag({ kategorie_id: 'garten', teil_a: 1, teil_b: 2, erfasst_am: '2026-11-01T08:00:00Z', datum: '2026-11-20' }),
      eintrag({ kategorie_id: 'garten', teil_a: 2, teil_b: 1, erfasst_am: '2026-11-05T08:00:00Z', datum: '2026-11-01' }),
      eintrag({ kategorie_id: 'drogerie', teil_a: 3, teil_b: 1, erfasst_am: '2026-11-30T08:00:00Z' }),
    ];
    expect(vorbelegungFuerKategorie(liste, 'garten')).toEqual({ teil_art: 'V', teil_a: 2, teil_b: 1 });
  });

  it('übergeht gelöschte Einträge und Korrekturen', () => {
    const liste = [
      eintrag({ kategorie_id: 'garten', teil_a: 1, teil_b: 2, erfasst_am: '2026-11-01T08:00:00Z' }),
      eintrag({ kategorie_id: 'garten', teil_a: 5, teil_b: 1, erfasst_am: '2026-11-02T08:00:00Z', geloescht: true }),
      eintrag({ kategorie_id: 'garten', teil_a: 4, teil_b: 1, erfasst_am: '2026-11-03T08:00:00Z', quelle: 'korrektur' }),
    ];
    expect(vorbelegungFuerKategorie(liste, 'garten')).toEqual({ teil_art: 'V', teil_a: 1, teil_b: 2 });
  });

  it('fester Betrag fällt auf 1:1', () => {
    const liste = [eintrag({ kategorie_id: 'garten', teil_art: 'B', teil_a: 1000, teil_b: 1345 })];
    expect(vorbelegungFuerKategorie(liste, 'garten')).toEqual({ teil_art: 'V', teil_a: 1, teil_b: 1 });
  });

  it('ohne Eintrag 1:1', () => {
    expect(vorbelegungFuerKategorie([], 'garten')).toEqual({ teil_art: 'V', teil_a: 1, teil_b: 1 });
  });
});

describe('S11 haeufigeKategorien', () => {
  const kategorien = [kategorie('lebensmittel', 1), kategorie('drogerie', 2), kategorie('garten', 3), kategorie('alt', 4, false), kategorie('tanken', 5)];

  it('sortiert nach Zahl der letzten 90 Tage, Gleichstand nach reihenfolge, inaktive fehlen', () => {
    const liste = [
      eintrag({ kategorie_id: 'garten', datum: '2026-11-30' }),
      eintrag({ kategorie_id: 'garten', datum: '2026-09-02' }), // genau 90 Tage, zählt
      eintrag({ kategorie_id: 'drogerie', datum: '2026-11-10' }),
      eintrag({ kategorie_id: 'lebensmittel', datum: '2026-11-11' }),
      eintrag({ kategorie_id: 'tanken', datum: '2026-09-01' }), // 91 Tage, zählt nicht
      eintrag({ kategorie_id: 'tanken', datum: '2026-11-11', geloescht: true }),
      eintrag({ kategorie_id: 'alt', datum: '2026-11-20' }),
      eintrag({ kategorie_id: 'alt', datum: '2026-11-21' }),
    ];
    expect(ids(haeufigeKategorien(liste, kategorien, heute))).toEqual(['garten', 'lebensmittel', 'drogerie', 'tanken']);
  });

  it('ohne Einträge nach reihenfolge', () => {
    const gemischt = [kategorie('b', 2), kategorie('a', 1), kategorie('c', 3)];
    expect(ids(haeufigeKategorien([], gemischt, heute))).toEqual(['a', 'b', 'c']);
  });
});

describe('S12 haeufigeZahlungsarten', () => {
  const arten = [zahlungsart('konto', 1), zahlungsart('bar', 2), zahlungsart('pluxee', 3), zahlungsart('kredit', 4, false)];

  it('konto immer zuerst, dann nach Häufigkeit, abgeschaltete fehlen', () => {
    const liste = [
      eintrag({ zahlungsart_id: 'pluxee', datum: '2026-11-20' }),
      eintrag({ zahlungsart_id: 'pluxee', datum: '2026-11-21' }),
      eintrag({ zahlungsart_id: 'bar', datum: '2026-11-22' }),
      eintrag({ zahlungsart_id: 'kredit', datum: '2026-11-22' }),
      eintrag({ zahlungsart_id: 'kredit', datum: '2026-11-23' }),
      eintrag({ zahlungsart_id: 'kredit', datum: '2026-11-24' }),
    ];
    expect(ids(haeufigeZahlungsarten(liste, arten, heute))).toEqual(['konto', 'pluxee', 'bar']);
  });

  it('Gleichstand nach reihenfolge', () => {
    expect(ids(haeufigeZahlungsarten([], [zahlungsart('pluxee', 3), zahlungsart('bar', 2), zahlungsart('konto', 9)], heute))).toEqual([
      'konto',
      'bar',
      'pluxee',
    ]);
  });
});
