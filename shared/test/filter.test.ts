/** Tests der Filter-Engine (Teil 4, FI1–FI6, FI8–FI10). Eigene kleine Daten, keine Dateien aus `testdaten/`. */
import { describe, expect, it } from 'vitest';
import {
  beschreibeFilter,
  istLeer,
  leererFilter,
  loeseZeitraum,
  pruefeFilter,
  schritte,
  vorjahr,
  vorperiode,
  wendeFilterAn,
} from '../src/filter';
import type { Eintrag, Filter, Kategorie, Namen, RelativerZeitraum, Zahlungsart, ZeitraumWahl } from '../src/typen';

function e(id: string, datum: string, betrag_cent: number, mehr: Partial<Eintrag> = {}): Eintrag {
  const halb = Math.trunc(betrag_cent / 2);
  return {
    id,
    datum,
    betrag_cent,
    haendler: 'Billa',
    kategorie_id: 'lebensmittel',
    bezahlt_von: 'A',
    teil_art: 'V',
    teil_a: 1,
    teil_b: 1,
    zahlungsart_id: 'konto',
    anlass: '',
    notiz: '',
    beleg_datei_id: '',
    quelle: 'hand',
    kein_duplikat: false,
    anteil_a_cent: betrag_cent - halb,
    anteil_b_cent: halb,
    wiederkehrend_id: '',
    korrektur_zu: '',
    abrechnung_id: '',
    geloescht: false,
    erfasst_von: 'A',
    erfasst_am: `${datum}T10:00:00Z`,
    geaendert_von: 'A',
    geaendert_am: `${datum}T10:00:00Z`,
    version: 1,
    rev: 1,
    ...mehr,
  };
}

const NOV: ZeitraumWahl = { art: 'monat', jahr: 2026, monat: 11 };
const HEUTE = '2026-12-01';

function f(mehr: Partial<Filter> = {}, zeitraum: ZeitraumWahl = NOV): Filter {
  return { ...leererFilter(zeitraum), ...mehr };
}

function ids(liste: readonly Eintrag[]): string[] {
  return liste.map((x) => x.id);
}

const rel = (was: RelativerZeitraum): ZeitraumWahl => ({ art: 'relativ', was });

describe('FI1 loeseZeitraum', () => {
  const tabelle: [string, RelativerZeitraum, string, string][] = [
    // heute = 01.12.2026
    ['2026-12-01', 'dieser_monat', '2026-12-01', '2026-12-01'],
    ['2026-12-01', 'letzter_monat', '2026-11-01', '2026-11-30'],
    ['2026-12-01', 'dieses_quartal', '2026-10-01', '2026-12-01'],
    ['2026-12-01', 'letztes_quartal', '2026-07-01', '2026-09-30'],
    ['2026-12-01', 'dieses_jahr', '2026-01-01', '2026-12-01'],
    ['2026-12-01', 'letztes_jahr', '2025-01-01', '2025-12-31'],
    ['2026-12-01', 'letzte_3_monate', '2026-09-01', '2026-11-30'],
    ['2026-12-01', 'letzte_12_monate', '2025-12-01', '2026-11-30'],
    // heute = 31.12.2026
    ['2026-12-31', 'dieser_monat', '2026-12-01', '2026-12-31'],
    ['2026-12-31', 'letzter_monat', '2026-11-01', '2026-11-30'],
    ['2026-12-31', 'dieses_quartal', '2026-10-01', '2026-12-31'],
    ['2026-12-31', 'letztes_quartal', '2026-07-01', '2026-09-30'],
    ['2026-12-31', 'dieses_jahr', '2026-01-01', '2026-12-31'],
    ['2026-12-31', 'letztes_jahr', '2025-01-01', '2025-12-31'],
    ['2026-12-31', 'letzte_3_monate', '2026-09-01', '2026-11-30'],
    ['2026-12-31', 'letzte_12_monate', '2025-12-01', '2026-11-30'],
    // heute = 01.01.2027
    ['2027-01-01', 'dieser_monat', '2027-01-01', '2027-01-01'],
    ['2027-01-01', 'letzter_monat', '2026-12-01', '2026-12-31'],
    ['2027-01-01', 'dieses_quartal', '2027-01-01', '2027-01-01'],
    ['2027-01-01', 'letztes_quartal', '2026-10-01', '2026-12-31'],
    ['2027-01-01', 'dieses_jahr', '2027-01-01', '2027-01-01'],
    ['2027-01-01', 'letztes_jahr', '2026-01-01', '2026-12-31'],
    ['2027-01-01', 'letzte_3_monate', '2026-10-01', '2026-12-31'],
    ['2027-01-01', 'letzte_12_monate', '2026-01-01', '2026-12-31'],
    // heute = 29.02.2028
    ['2028-02-29', 'dieser_monat', '2028-02-01', '2028-02-29'],
    ['2028-02-29', 'letzter_monat', '2028-01-01', '2028-01-31'],
    ['2028-02-29', 'dieses_quartal', '2028-01-01', '2028-02-29'],
    ['2028-02-29', 'letztes_quartal', '2027-10-01', '2027-12-31'],
    ['2028-02-29', 'dieses_jahr', '2028-01-01', '2028-02-29'],
    ['2028-02-29', 'letztes_jahr', '2027-01-01', '2027-12-31'],
    ['2028-02-29', 'letzte_3_monate', '2027-11-01', '2028-01-31'],
    ['2028-02-29', 'letzte_12_monate', '2027-02-01', '2028-01-31'],
  ];
  it.each(tabelle)('heute %s, %s → %s bis %s', (heute, was, von, bis) => {
    expect(loeseZeitraum(rel(was), heute)).toEqual({ von, bis });
  });

  it('alles: frühestes Belegdatum bis heute, ohne Beleg nur heute', () => {
    expect(loeseZeitraum(rel('alles'), '2026-12-01', '2025-01-03')).toEqual({ von: '2025-01-03', bis: '2026-12-01' });
    expect(loeseZeitraum(rel('alles'), '2026-12-01')).toEqual({ von: '2026-12-01', bis: '2026-12-01' });
  });

  it('Monat, Quartal und Jahr sind ganze Kalenderzeiträume, auch in der Zukunft', () => {
    expect(loeseZeitraum({ art: 'monat', jahr: 2028, monat: 2 }, HEUTE)).toEqual({ von: '2028-02-01', bis: '2028-02-29' });
    expect(loeseZeitraum({ art: 'quartal', jahr: 2026, quartal: 4 }, HEUTE)).toEqual({ von: '2026-10-01', bis: '2026-12-31' });
    expect(loeseZeitraum({ art: 'jahr', jahr: 2027 }, HEUTE)).toEqual({ von: '2027-01-01', bis: '2027-12-31' });
  });

  it('eigener Bereich bleibt, vertauschte Grenzen werden geordnet', () => {
    expect(loeseZeitraum({ art: 'bereich', von: '2026-11-10', bis: '2026-11-20' }, HEUTE)).toEqual({ von: '2026-11-10', bis: '2026-11-20' });
    expect(loeseZeitraum({ art: 'bereich', von: '2026-11-20', bis: '2026-11-10' }, HEUTE)).toEqual({ von: '2026-11-10', bis: '2026-11-20' });
  });
});

describe('FI2 vorperiode und vorjahr (Tabelle in Teil 2, 2.10.1)', () => {
  const tabelle: [string, string, string, string, string, string][] = [
    ['2026-11-01', '2026-11-30', '2026-10-01', '2026-10-31', '2025-11-01', '2025-11-30'],
    ['2026-07-01', '2026-09-30', '2026-04-01', '2026-06-30', '2025-07-01', '2025-09-30'],
    ['2026-01-01', '2026-12-31', '2025-01-01', '2025-12-31', '2025-01-01', '2025-12-31'],
    ['2026-12-01', '2026-12-17', '2026-11-01', '2026-11-17', '2025-12-01', '2025-12-17'],
    ['2026-03-01', '2026-03-31', '2026-02-01', '2026-02-28', '2025-03-01', '2025-03-31'],
    ['2026-11-10', '2026-11-20', '2026-10-30', '2026-11-09', '2025-11-10', '2025-11-20'],
    ['2028-02-01', '2028-02-29', '2028-01-01', '2028-01-31', '2027-02-01', '2027-02-28'],
  ];
  it.each(tabelle)('%s bis %s', (von, bis, pv, pb, jv, jb) => {
    expect(vorperiode({ von, bis })).toEqual({ von: pv, bis: pb });
    expect(vorjahr({ von, bis })).toEqual({ von: jv, bis: jb });
  });

  it('Monatserster über zwei Monate, Ende mitten im Monat: Tag bleibt, höchstens Monatsletzter', () => {
    expect(vorperiode({ von: '2026-04-01', bis: '2026-05-31' })).toEqual({ von: '2026-02-01', bis: '2026-03-31' });
    expect(vorperiode({ von: '2026-03-01', bis: '2026-04-30' })).toEqual({ von: '2026-01-01', bis: '2026-02-28' });
    expect(vorperiode({ von: '2026-05-01', bis: '2026-05-30' })).toEqual({ von: '2026-04-01', bis: '2026-04-30' });
    expect(vorperiode({ von: '2026-01-01', bis: '2026-02-15' })).toEqual({ von: '2025-11-01', bis: '2025-12-15' });
  });

  it('29.02. als Beginn des Vorjahrs wird 28.02.', () => {
    expect(vorjahr({ von: '2028-02-29', bis: '2028-03-05' })).toEqual({ von: '2027-02-28', bis: '2027-03-05' });
  });
});

describe('FI3 schritte', () => {
  it('Monate mit beschnittenen Rändern über den Jahreswechsel', () => {
    expect(schritte({ von: '2026-11-15', bis: '2027-02-10' }, 'monat')).toEqual([
      { schluessel: '2026-11', von: '2026-11-15', bis: '2026-11-30' },
      { schluessel: '2026-12', von: '2026-12-01', bis: '2026-12-31' },
      { schluessel: '2027-01', von: '2027-01-01', bis: '2027-01-31' },
      { schluessel: '2027-02', von: '2027-02-01', bis: '2027-02-10' },
    ]);
  });
  it('Quartale', () => {
    expect(schritte({ von: '2026-08-10', bis: '2027-01-05' }, 'quartal')).toEqual([
      { schluessel: '2026-Q3', von: '2026-08-10', bis: '2026-09-30' },
      { schluessel: '2026-Q4', von: '2026-10-01', bis: '2026-12-31' },
      { schluessel: '2027-Q1', von: '2027-01-01', bis: '2027-01-05' },
    ]);
  });
  it('Jahre', () => {
    expect(schritte({ von: '2025-06-01', bis: '2026-03-31' }, 'jahr')).toEqual([
      { schluessel: '2025', von: '2025-06-01', bis: '2025-12-31' },
      { schluessel: '2026', von: '2026-01-01', bis: '2026-03-31' },
    ]);
  });
  it('ein einzelner Tag ist ein Schritt; ein ganzes Jahr hat 12 Monate', () => {
    expect(schritte({ von: '2026-12-17', bis: '2026-12-17' }, 'monat')).toEqual([{ schluessel: '2026-12', von: '2026-12-17', bis: '2026-12-17' }]);
    expect(schritte({ von: '2026-01-01', bis: '2026-12-31' }, 'monat')).toHaveLength(12);
  });
});

describe('FI4 je Kriterium ein Treffer und ein Fehlschlag', () => {
  const ja = 'ja';
  const nein = 'nein';
  const faelle: [string, Partial<Filter>, Partial<Eintrag>, Partial<Eintrag>][] = [
    ['Kategorie', { kategorien: ['drogerie'] }, { kategorie_id: 'drogerie' }, { kategorie_id: 'lebensmittel' }],
    ['bezahlt von', { bezahlt_von: 'B' }, { bezahlt_von: 'B' }, { bezahlt_von: 'A' }],
    ['Zahlungsart', { zahlungsarten: ['pluxee'] }, { zahlungsart_id: 'pluxee' }, { zahlungsart_id: 'konto' }],
    ['Händler über normalisiere', { haendler: ['gärtnerei öhlinger'] }, { haendler: 'Gärtnerei  Öhlinger ' }, { haendler: 'Gärtnerei Maier' }],
    ['Anlass über normalisiere', { anlaesse: ['urlaub karnten 2026'] }, { anlass: 'Urlaub Kärnten 2026' }, { anlass: 'Urlaub Tirol 2026' }],
    ['Anlass leer = ohne Anlass', { anlaesse: [''] }, { anlass: '' }, { anlass: 'Urlaub' }],
    ['Text', { text: 'oma' }, { notiz: 'Geburtstag Oma' }, { notiz: 'Geburtstag Opa' }],
    ['Status offen', { status: 'offen' }, { abrechnung_id: '' }, { abrechnung_id: 'ab1' }],
    ['Status abgerechnet', { status: 'abgerechnet' }, { abrechnung_id: 'ab1' }, { abrechnung_id: '' }],
    ['Betrag von', { betrag_von_cent: 2000 }, { betrag_cent: 2000 }, { betrag_cent: 1999 }],
    ['Betrag bis', { betrag_bis_cent: 5000 }, { betrag_cent: 5000 }, { betrag_cent: 5001 }],
    ['Betrag ohne Vorzeichen', { betrag_von_cent: 2000 }, { betrag_cent: -2500 }, { betrag_cent: -1500 }],
    ['erfasst von', { erfasst_von: 'B' }, { erfasst_von: 'B' }, { erfasst_von: 'A' }],
    ['nur mit Foto', { nur_mit_foto: true }, { beleg_datei_id: 'drive-1' }, { beleg_datei_id: '' }],
  ];
  it.each(faelle)('%s', (_name, kriterium, passt, passtNicht) => {
    const liste = [e(ja, '2026-11-10', 1000, passt), e(nein, '2026-11-10', 1000, passtNicht)];
    expect(ids(wendeFilterAn(liste, f(kriterium), HEUTE))).toEqual([ja]);
  });

  it('Zeitraum: Grenzen eingeschlossen', () => {
    const liste = [e('1', '2026-10-31', 100), e('2', '2026-11-01', 100), e('3', '2026-11-30', 100), e('4', '2026-12-01', 100)];
    expect(ids(wendeFilterAn(liste, f(), HEUTE))).toEqual(['2', '3']);
  });

  it('der Parameter zeitraum ersetzt den Zeitraum des Filters', () => {
    const liste = [e('1', '2026-10-15', 100), e('2', '2026-11-15', 100)];
    expect(ids(wendeFilterAn(liste, f(), HEUTE, { von: '2026-10-01', bis: '2026-10-31' }))).toEqual(['1']);
  });

  it('alles beginnt beim frühesten Eintrag', () => {
    const liste = [e('1', '2024-03-15', 100), e('2', '2026-11-15', 100), e('3', '2026-12-02', 100)];
    expect(ids(wendeFilterAn(liste, f({}, rel('alles')), HEUTE))).toEqual(['1', '2']);
  });
});

describe('FI5 UND zwischen Kriterien, ODER in Listen (wie FD)', () => {
  const liste = [
    e('s12', '2026-11-14', 8750, { bezahlt_von: 'B', kategorie_id: 'restaurant' }),
    e('s13', '2026-08-08', 136800, { bezahlt_von: 'B', kategorie_id: 'urlaub' }),
    e('a-rest', '2026-09-01', 5000, { bezahlt_von: 'A', kategorie_id: 'restaurant' }),
    e('b-leb', '2026-09-01', 5000, { bezahlt_von: 'B', kategorie_id: 'lebensmittel' }),
    e('b-alt', '2026-05-31', 5000, { bezahlt_von: 'B', kategorie_id: 'urlaub' }),
  ];
  it('Bereich 01.06. bis 30.11.2026, bezahlt von B, Restaurant oder Hotel/Urlaub', () => {
    const filter = f(
      { bezahlt_von: 'B', kategorien: ['restaurant', 'urlaub'] },
      { art: 'bereich', von: '2026-06-01', bis: '2026-11-30' },
    );
    expect(ids(wendeFilterAn(liste, filter, HEUTE))).toEqual(['s12', 's13']);
  });

  it('Reihenfolge bleibt, Einträge bleiben unverändert', () => {
    const kopie = JSON.parse(JSON.stringify(liste)) as Eintrag[];
    const filter = f({ bezahlt_von: 'B' }, rel('alles'));
    expect(ids(wendeFilterAn(liste, filter, HEUTE))).toEqual(['s12', 's13', 'b-leb', 'b-alt']);
    expect(liste).toEqual(kopie);
  });
});

describe('FI6 Freitext', () => {
  const liste = [
    e('s27a', '2026-09-12', 3400, { haendler: 'Blumen Rosenstock', notiz: 'Geburtstag Oma' }),
    e('s27b', '2026-09-14', 2290, { haendler: 'Thalia', notiz: 'Geburtstag Oma' }),
    e('s27c', '2026-09-20', 11800, { haendler: 'Gasthaus Zur Linde', notiz: 'Essen Geburtstag Oma' }),
    e('k1', '2026-09-21', 2345, { haendler: 'Billa' }),
    e('k9', '2026-09-22', -2345, { haendler: 'Bauhaus' }),
    e('ur', '2026-09-23', 500, { haendler: 'Spar', anlass: 'Urlaub Kärnten 2026' }),
    e('go', '2026-09-24', 500, { haendler: 'Gärtnerei Öhlinger' }),
  ];
  const sept = { art: 'monat', jahr: 2026, monat: 9 } as const;
  const suche = (text: string) => ids(wendeFilterAn(liste, f({ text }, sept), HEUTE));

  it('mehrere Wörter müssen alle vorkommen, in beliebiger Reihenfolge', () => {
    expect(suche('geburtstag oma')).toEqual(['s27a', 's27b', 's27c']);
    expect(suche('oma essen')).toEqual(['s27c']);
  });
  it('Groß und Klein spielen keine Rolle', () => {
    expect(suche('OMA')).toEqual(['s27a', 's27b', 's27c']);
  });
  it('Umlaute: „karnten“ und „Kärnten“ finden den Anlass', () => {
    expect(suche('karnten')).toEqual(['ur']);
    expect(suche('KÄRNTEN')).toEqual(['ur']);
  });
  it('Treffer im Händler, auch mitten im Wort', () => {
    expect(suche('linde')).toEqual(['s27c']);
    expect(suche('hlin')).toEqual(['go']);
    expect(suche('rosen')).toEqual(['s27a']);
  });
  it('ein Betrag als Wort findet den Betrag ohne Vorzeichen', () => {
    expect(suche('23,45')).toEqual(['k1', 'k9']);
    expect(suche('23,45 billa')).toEqual(['k1']);
  });
  it('leerer Text oder nur Leerzeichen ist kein Kriterium', () => {
    expect(suche('   ')).toHaveLength(liste.length);
  });
});

describe('FI8 pruefeFilter', () => {
  it('fehlende Felder werden ergänzt', () => {
    const wert = { zeitraum: { art: 'relativ', was: 'dieses_jahr' }, kategorien: ['lebensmittel'] };
    expect(pruefeFilter(wert)).toEqual({ ...leererFilter(rel('dieses_jahr')), kategorien: ['lebensmittel'] });
  });
  it('unbekannte Felder werden verworfen', () => {
    const wert = { zeitraum: { art: 'jahr', jahr: 2026 }, farbe: 'rot', status: 'offen' };
    const ergebnis = pruefeFilter(wert);
    expect(ergebnis).toEqual({ ...leererFilter({ art: 'jahr', jahr: 2026 }), status: 'offen' });
    expect(ergebnis).not.toHaveProperty('farbe');
  });
  it('Felder mit falschem Typ fallen auf den Standardwert', () => {
    const wert = { zeitraum: { art: 'monat', jahr: 2026, monat: 11 }, kategorien: 'lebensmittel', bezahlt_von: 'C', betrag_von_cent: '20' };
    expect(pruefeFilter(wert)).toEqual(leererFilter({ art: 'monat', jahr: 2026, monat: 11 }));
  });
  it('unbekannte Felder im Zeitraum werden verworfen', () => {
    expect(pruefeFilter({ zeitraum: { art: 'quartal', jahr: 2026, quartal: 3, x: 1 } })?.zeitraum).toEqual({ art: 'quartal', jahr: 2026, quartal: 3 });
  });
  it.each([
    ['fehlt', {}],
    ['kein Objekt', { zeitraum: 'dieses_jahr' }],
    ['unbekannte Art', { zeitraum: { art: 'woche' } }],
    ['Monat 13', { zeitraum: { art: 'monat', jahr: 2026, monat: 13 } }],
    ['Quartal 5', { zeitraum: { art: 'quartal', jahr: 2026, quartal: 5 } }],
    ['Jahr kein Ganzzahl', { zeitraum: { art: 'jahr', jahr: 2026.5 } }],
    ['Bereich mit falschem Datum', { zeitraum: { art: 'bereich', von: '2026-02-30', bis: '2026-03-01' } }],
    ['unbekannte relative Angabe', { zeitraum: { art: 'relativ', was: 'morgen' } }],
  ])('kaputter Zeitraum (%s) → null', (_name, wert) => {
    expect(pruefeFilter(wert)).toBeNull();
  });
  it('kein Objekt → null', () => {
    expect(pruefeFilter(null)).toBeNull();
    expect(pruefeFilter('{}')).toBeNull();
    expect(pruefeFilter([1])).toBeNull();
  });
});

describe('FI9 gelöschte und abgeschaltete', () => {
  const liste = [e('weg', '2026-11-10', 500, { geloescht: true }), e('da', '2026-11-11', 500)];
  it('gelöschte nur mit geloeschte_zeigen', () => {
    expect(ids(wendeFilterAn(liste, f(), HEUTE))).toEqual(['da']);
    expect(ids(wendeFilterAn(liste, f({ geloeschte_zeigen: true }), HEUTE))).toEqual(['weg', 'da']);
  });
  it('abgeschaltete Kategorie und Zahlungsart filtern weiter (der Filter kennt nur IDs)', () => {
    const daten = [
      e('s18', '2026-06-22', 3100, { kategorie_id: 'haustier' }),
      e('s28', '2026-06-03', 5000, { zahlungsart_id: 'za-lagerhaus' }),
    ];
    const juni = { art: 'monat', jahr: 2026, monat: 6 } as const;
    expect(ids(wendeFilterAn(daten, f({ kategorien: ['haustier'] }, juni), HEUTE))).toEqual(['s18']);
    expect(ids(wendeFilterAn(daten, f({ zahlungsarten: ['za-lagerhaus'] }, juni), HEUTE))).toEqual(['s28']);
  });
});

describe('istLeer', () => {
  it('nur Zeitraum gesetzt → leer; jedes Kriterium → nicht leer', () => {
    expect(istLeer(f())).toBe(true);
    expect(istLeer(f({}, rel('alles')))).toBe(true);
    expect(istLeer(f({ kategorien: ['x'] }))).toBe(false);
    expect(istLeer(f({ text: 'oma' }))).toBe(false);
    expect(istLeer(f({ text: '  ' }))).toBe(true);
    expect(istLeer(f({ status: 'offen' }))).toBe(false);
    expect(istLeer(f({ betrag_bis_cent: 0 }))).toBe(false);
    expect(istLeer(f({ nur_mit_foto: true }))).toBe(false);
  });
});

describe('FI10 beschreibeFilter', () => {
  const kat = (id: string, name: string): Kategorie => ({ id, name, symbol: 'punkt', reihenfolge: 1, aktiv: true, geaendert_am: '', rev: 1 });
  const za = (id: string, name: string): Zahlungsart => ({ id, name, symbol: 'karte', reihenfolge: 1, aktiv: true, geaendert_am: '', rev: 1 });
  const kategorien = [kat('lebensmittel', 'Lebensmittel'), kat('drogerie', 'Drogerie')];
  const zahlungsarten = [za('konto', 'Konto/Karte'), za('pluxee', 'Pluxee')];
  const namen: Namen = { A: 'Peter', B: 'Sabine' };
  const heute = '2026-12-17';
  // Beträge enthalten ein geschütztes Leerzeichen (zeigeBetrag); zum Vergleich als normales Leerzeichen.
  const sag = (filter: Filter) => beschreibeFilter(filter, kategorien, zahlungsarten, namen, heute).replace(/ /g, ' ');

  it('leerer Filter nennt nur den Zeitraum', () => {
    expect(sag(f({}, { art: 'monat', jahr: 2026, monat: 12 }))).toBe('Alle Einträge, 01.12. bis 31.12.2026');
  });
  it('„alles“ heißt „gesamter Zeitraum“ (ohne Einträge kein frühestes Datum bekannt)', () => {
    expect(sag(f({ kategorien: ['drogerie'] }, rel('alles')))).toBe('Drogerie, gesamter Zeitraum');
  });
  it('ein Wert je Kriterium (Beispiel aus Teil 2)', () => {
    expect(sag(f({ kategorien: ['lebensmittel'], zahlungsarten: ['pluxee'] }, rel('dieses_jahr')))).toBe('Lebensmittel, Pluxee, 01.01. bis 17.12.2026');
  });
  it('mehrere Werte mit „oder“, alle Kriterien in fester Reihenfolge', () => {
    const filter = f(
      {
        kategorien: ['lebensmittel', 'drogerie'],
        zahlungsarten: ['konto', 'pluxee'],
        bezahlt_von: 'B',
        haendler: ['Billa', 'Spar'],
        anlaesse: ['Urlaub Kärnten 2026'],
        text: 'geburtstag oma',
        status: 'offen',
        betrag_von_cent: 2000,
        betrag_bis_cent: 5000,
        erfasst_von: 'A',
        nur_mit_foto: true,
      },
      { art: 'bereich', von: '2025-12-01', bis: '2026-01-31' },
    );
    expect(sag(filter)).toBe(
      'Lebensmittel oder Drogerie, Konto/Karte oder Pluxee, bezahlt von Sabine, Billa oder Spar, Urlaub Kärnten 2026, ' +
        'Text „geburtstag oma“, nur offene, 20,00 € bis 50,00 €, erfasst von Peter, mit Foto, 01.12.2025 bis 31.01.2026',
    );
  });
  it('Betrag nur ab oder nur bis, abgerechnet, gelöschte, unbekannte ID, ein Tag', () => {
    expect(sag(f({ betrag_von_cent: 2000, status: 'abgerechnet', kategorien: ['weg'] }, { art: 'bereich', von: heute, bis: heute }))).toBe(
      'weg, nur abgerechnete, ab 20,00 €, 17.12.2026',
    );
    expect(sag(f({ betrag_bis_cent: 5000, geloeschte_zeigen: true, anlaesse: [''] }, { art: 'bereich', von: heute, bis: heute }))).toBe(
      'ohne Anlass, bis 50,00 €, mit gelöschten, 17.12.2026',
    );
  });
});
