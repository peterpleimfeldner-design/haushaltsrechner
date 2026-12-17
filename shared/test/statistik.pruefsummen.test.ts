/**
 * T1: Prüfsummen 1 bis 7 aus Teil 2, 2.10.3 – an eigenen kleinen Daten mit festen Filtern
 * (nach dem Muster der Testfilter FA bis FH) und für 1 000 Zufallsfilter auf Zufallslisten
 * (fast-check mit festem Startwert).
 */
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { leererFilter, loeseZeitraum, schritte, wendeFilterAn, type Schritt } from '../src/filter';
import { kennzahlen, kreuztabelle, nachPerson, rangliste, verlauf, type Gruppe } from '../src/statistik';
import type { Eintrag, Filter, Person, ZeitraumWahl } from '../src/typen';

const GRUPPEN: Gruppe[] = ['kategorie', 'zahlungsart', 'haendler', 'anlass', 'person_bezahlt'];
const SCHRITTE: Schritt[] = ['monat', 'quartal', 'jahr'];

const summe = (liste: readonly Eintrag[]) => liste.reduce((s, x) => s + x.betrag_cent, 0);
const summeVon = (zahlen: readonly number[]) => zahlen.reduce((s, x) => s + x, 0);

/** Prüft die Gleichungen 1 bis 5 für einen Filter. */
function pruefeSummen(eintraege: readonly Eintrag[], filter: Filter, heute: string): void {
  const auswahl = wendeFilterAn(eintraege, { ...filter, geloeschte_zeigen: false }, heute);
  const k = kennzahlen(eintraege, filter, heute);
  // 1.
  expect(k.summe_cent).toBe(summe(auswahl));
  expect(k.anzahl).toBe(auswahl.length);
  for (const schritt of SCHRITTE) {
    const v = verlauf(eintraege, filter, heute, schritt);
    // 2.
    expect(summeVon(v.map((s) => s.summe_cent))).toBe(k.summe_cent);
    expect(summeVon(v.map((s) => s.anzahl))).toBe(k.anzahl);
    for (const s of v) {
      expect(s.anteil_a_cent + s.anteil_b_cent).toBe(s.summe_cent);
      expect(s.bezahlt_a_cent + s.bezahlt_b_cent).toBe(s.summe_cent);
    }
    for (const gruppe of GRUPPEN) {
      // 4.
      const t = kreuztabelle(eintraege, filter, heute, schritt, gruppe);
      expect(t.spalten.map((s) => s.summe_cent)).toEqual(v.map((s) => s.summe_cent));
      expect(t.summe_cent).toBe(k.summe_cent);
      expect(t.zeilen.length).toBeLessThanOrEqual(5);
      for (const z of t.zeilen) expect(summeVon(z.werte_cent)).toBe(z.summe_cent);
      if (t.uebrige) expect(summeVon(t.uebrige.werte_cent)).toBe(t.uebrige.summe_cent);
      t.spalten.forEach((spalte, i) => {
        const zeilen = summeVon(t.zeilen.map((z) => z.werte_cent[i] ?? 0)) + (t.uebrige?.werte_cent[i] ?? 0);
        expect(zeilen).toBe(spalte.summe_cent);
      });
    }
  }
  for (const gruppe of GRUPPEN) {
    // 3.
    const r = rangliste(eintraege, filter, heute, gruppe);
    expect(summeVon(r.map((z) => z.summe_cent))).toBe(k.summe_cent);
    expect(summeVon(r.map((z) => z.anzahl))).toBe(k.anzahl);
  }
  // 5.
  const p = nachPerson(eintraege, filter, heute);
  expect(p.bezahlt.a + p.bezahlt.b).toBe(k.summe_cent);
  expect(p.getragen.a + p.getragen.b).toBe(k.summe_cent);
}

/** 6. Ein zusätzliches Kriterium verkleinert die Auswahl nie. */
function pruefeTeilmenge(eintraege: readonly Eintrag[], filter: Filter, zusatz: Partial<Filter>, heute: string): void {
  const weit = new Set(wendeFilterAn(eintraege, filter, heute).map((x) => x.id));
  const eng = wendeFilterAn(eintraege, { ...filter, ...zusatz }, heute);
  for (const x of eng) expect(weit.has(x.id)).toBe(true);
}

/** 7. Die Teile eines Zeitraums ergeben zusammen den ganzen Zeitraum. */
function pruefeZerlegung(eintraege: readonly Eintrag[], filter: Filter, heute: string, jahr: number): void {
  const ids = (von: string, bis: string) => wendeFilterAn(eintraege, filter, heute, { von, bis }).map((x) => x.id);
  const ganzesJahr = ids(`${jahr}-01-01`, `${jahr}-12-31`);
  const ausQuartalen: string[] = [];
  for (const q of schritte({ von: `${jahr}-01-01`, bis: `${jahr}-12-31` }, 'quartal')) {
    const ausMonaten = schritte(q, 'monat').flatMap((m) => ids(m.von, m.bis));
    const quartal = ids(q.von, q.bis);
    expect([...ausMonaten].sort()).toEqual([...quartal].sort());
    ausQuartalen.push(...quartal);
  }
  expect(ausQuartalen.sort()).toEqual([...ganzesJahr].sort());
}

// ───────────────────────── eigene kleine Daten ─────────────────────────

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

const KLEIN: Eintrag[] = [
  e('s04a', '2026-11-21', 4780),
  e('s04b', '2026-11-23', 4780, { erfasst_von: 'B' }),
  e('s09', '2026-10-15', 500, { geloescht: true }),
  e('s11', '2026-11-05', -2501, { haendler: 'Bauhaus (Rückgabe)', kategorie_id: 'haushalt' }),
  e('s12', '2026-11-14', 8750, { haendler: 'Gasthaus Zur Linde', kategorie_id: 'restaurant', bezahlt_von: 'B', teil_art: 'B', anteil_a_cent: 5000, anteil_b_cent: 3750 }),
  e('s13', '2026-08-08', 136800, { haendler: 'Hotel Seeblick', kategorie_id: 'urlaub', bezahlt_von: 'B', anlass: 'Urlaub Kärnten 2026' }),
  e('s16', '2026-06-06', 4320, { haendler: 'Gärtnerei Öhlinger', kategorie_id: 'garten' }),
  e('s20a', '2025-11-30', 1999, { haendler: 'Spar' }),
  e('s20b', '2025-06-01', 2999, { haendler: 'Spar', abrechnung_id: 'ab0' }),
  e('s21', '2026-11-17', 3840, { bezahlt_von: 'B', zahlungsart_id: 'pluxee' }),
  e('s22', '2026-11-19', 2500, { haendler: 'Spar', zahlungsart_id: 'pluxee', anteil_a_cent: 834, anteil_b_cent: 1666 }),
  e('s23', '2026-11-20', 980, { haendler: 'Café am Platz', kategorie_id: 'restaurant', zahlungsart_id: 'bar' }),
  e('s26b', '2026-08-05', 7120, { haendler: 'OMV', kategorie_id: 'tanken', anlass: 'Urlaub Kärnten 2026' }),
  e('s27a', '2026-09-12', 3400, { haendler: 'Blumen Rosenstock', kategorie_id: 'geschenke', notiz: 'Geburtstag Oma' }),
  e('s27c', '2026-09-20', 11800, { haendler: 'Gasthaus Zur Linde', kategorie_id: 'restaurant', notiz: 'Essen Geburtstag Oma' }),
  e('s28', '2026-06-03', 5000, { haendler: 'Lagerhaus', bezahlt_von: 'B', zahlungsart_id: 'za-lagerhaus', abrechnung_id: 'ab1' }),
  e('s30', '2026-06-02', 1200, { haendler: 'gärtnerei öhlinger', kategorie_id: 'garten' }),
];

const FESTE_FILTER: [string, Filter][] = [
  ['FA', leererFilter({ art: 'jahr', jahr: 2026 })],
  ['FB', { ...leererFilter({ art: 'quartal', jahr: 2026, quartal: 3 }), kategorien: ['lebensmittel'] }],
  ['FC', { ...leererFilter({ art: 'relativ', was: 'dieses_jahr' }), zahlungsarten: ['pluxee'] }],
  ['FD', { ...leererFilter({ art: 'bereich', von: '2026-06-01', bis: '2026-11-30' }), bezahlt_von: 'B', kategorien: ['restaurant', 'urlaub'] }],
  ['FE', { ...leererFilter({ art: 'relativ', was: 'alles' }), anlaesse: ['Urlaub Kärnten 2026'] }],
  ['FF', { ...leererFilter({ art: 'relativ', was: 'letzte_3_monate' }), text: 'geburtstag oma' }],
  ['FG', { ...leererFilter({ art: 'monat', jahr: 2026, monat: 11 }), haendler: ['Billa'], betrag_von_cent: 2000, betrag_bis_cent: 5000 }],
  ['FH', { ...leererFilter({ art: 'jahr', jahr: 2026 }), status: 'offen' }],
];

describe('T1 Prüfsummen an eigenen kleinen Daten (feste Filter FA bis FH, heute 01.12.2026)', () => {
  it.each(FESTE_FILTER)('%s', (_name, filter) => {
    pruefeSummen(KLEIN, filter, '2026-12-01');
    pruefeZerlegung(KLEIN, filter, '2026-12-01', 2026);
    pruefeTeilmenge(KLEIN, filter, { nur_mit_foto: true }, '2026-12-01');
  });

  it('erwartete Auswahl einzelner Filter', () => {
    const auswahl = (name: string) => {
      const filter = FESTE_FILTER.find(([n]) => n === name)?.[1];
      if (!filter) throw new Error(name);
      return wendeFilterAn(KLEIN, filter, '2026-12-01').map((x) => x.id);
    };
    expect(auswahl('FC')).toEqual(['s21', 's22']);
    expect(auswahl('FD')).toEqual(['s12', 's13']);
    expect(auswahl('FE')).toEqual(['s13', 's26b']);
    expect(auswahl('FF')).toEqual(['s27a', 's27c']);
    expect(auswahl('FG')).toEqual(['s04a', 's04b', 's21']);
    expect(kennzahlen(KLEIN, FESTE_FILTER[0]![1], '2026-12-01').vorperiode?.zeitraum).toEqual({ von: '2025-01-01', bis: '2025-12-31' });
  });
});

// ───────────────────────── Zufall ─────────────────────────

const HAENDLER = ['Billa', 'billa', 'BILLA ', 'Spar', 'Hofer', 'Gärtnerei Öhlinger', 'gärtnerei öhlinger', 'OMV', 'dm', ''];
const KATEGORIEN = ['lebensmittel', 'drogerie', 'garten', 'tanken', 'restaurant', 'urlaub', 'haustier'];
const ZAHLUNGSARTEN = ['konto', 'bar', 'pluxee', 'za-lagerhaus'];
const ANLAESSE = ['', '', '', 'Urlaub Kärnten 2026', 'urlaub kärnten 2026', 'Hochzeit'];
const NOTIZEN = ['', '', 'Geburtstag Oma', 'Essen Geburtstag Oma', 'Rabatt 23,45'];
const person = fc.constantFrom<Person>('A', 'B');

const datumArb = fc
  .record({ j: fc.integer({ min: 2024, max: 2027 }), m: fc.integer({ min: 1, max: 12 }), t: fc.integer({ min: 1, max: 28 }) })
  .map(({ j, m, t }) => `${j}-${String(m).padStart(2, '0')}-${String(t === 28 && m === 2 && j === 2024 ? 29 : t).padStart(2, '0')}`);

const eintragArb = fc
  .record({
    datum: datumArb,
    betrag: fc.oneof(fc.integer({ min: 1, max: 200000 }), fc.integer({ min: -20000, max: -1 })),
    anteilA: fc.double({ min: 0, max: 1, noNaN: true }),
    haendler: fc.constantFrom(...HAENDLER),
    kategorie: fc.constantFrom(...KATEGORIEN),
    zahlungsart: fc.constantFrom(...ZAHLUNGSARTEN),
    anlass: fc.constantFrom(...ANLAESSE),
    notiz: fc.constantFrom(...NOTIZEN),
    zahler: person,
    erfasser: person,
    abgerechnet: fc.boolean(),
    geloescht: fc.integer({ min: 0, max: 9 }).map((n) => n === 0),
    foto: fc.boolean(),
  })
  .map((r) => {
    const a = Math.trunc(r.betrag * r.anteilA);
    return e('', r.datum, r.betrag, {
      haendler: r.haendler,
      kategorie_id: r.kategorie,
      zahlungsart_id: r.zahlungsart,
      anlass: r.anlass,
      notiz: r.notiz,
      bezahlt_von: r.zahler,
      erfasst_von: r.erfasser,
      abrechnung_id: r.abgerechnet ? 'ab' : '',
      geloescht: r.geloescht,
      beleg_datei_id: r.foto ? 'foto' : '',
      anteil_a_cent: a,
      anteil_b_cent: r.betrag - a,
    });
  });

const listeArb = fc.array(eintragArb, { minLength: 0, maxLength: 250, size: 'max' }).map((l) => l.map((x, i) => ({ ...x, id: `z${i}` })));

const zeitraumArb: fc.Arbitrary<ZeitraumWahl> = fc.oneof(
  fc.record({ art: fc.constant('monat' as const), jahr: fc.integer({ min: 2024, max: 2027 }), monat: fc.integer({ min: 1, max: 12 }) }),
  fc.record({ art: fc.constant('quartal' as const), jahr: fc.integer({ min: 2024, max: 2027 }), quartal: fc.constantFrom<1 | 2 | 3 | 4>(1, 2, 3, 4) }),
  fc.record({ art: fc.constant('jahr' as const), jahr: fc.integer({ min: 2024, max: 2027 }) }),
  fc.tuple(datumArb, datumArb).map(([a, b]) => ({ art: 'bereich' as const, von: a, bis: b })),
  fc.record({
    art: fc.constant('relativ' as const),
    was: fc.constantFrom(
      'dieser_monat',
      'letzter_monat',
      'dieses_quartal',
      'letztes_quartal',
      'dieses_jahr',
      'letztes_jahr',
      'letzte_3_monate',
      'letzte_12_monate',
      'alles',
    ),
  }),
);

const vielleicht = <T>(arb: fc.Arbitrary<T>, leer: T) => fc.oneof({ weight: 5, arbitrary: fc.constant(leer) }, { weight: 1, arbitrary: arb });
const betragGrenze = vielleicht<number | null>(fc.integer({ min: 0, max: 100000 }), null);

const filterArb: fc.Arbitrary<Filter> = fc.record({
  zeitraum: zeitraumArb,
  kategorien: vielleicht(fc.subarray(KATEGORIEN, { minLength: 1 }), [] as string[]),
  bezahlt_von: vielleicht<Person | null>(person, null),
  zahlungsarten: vielleicht(fc.subarray(ZAHLUNGSARTEN, { minLength: 1 }), [] as string[]),
  haendler: vielleicht(fc.subarray(HAENDLER, { minLength: 1 }), [] as string[]),
  anlaesse: vielleicht(fc.subarray(ANLAESSE, { minLength: 1 }), [] as string[]),
  text: vielleicht(fc.constantFrom('oma', 'GEBURTSTAG oma', 'gä', 'billa', '23,45', 'karnten 2026'), ''),
  status: fc.constantFrom<Filter['status']>('alle', 'alle', 'alle', 'alle', 'offen', 'abgerechnet'),
  betrag_von_cent: betragGrenze,
  betrag_bis_cent: betragGrenze,
  erfasst_von: vielleicht<Person | null>(person, null),
  nur_mit_foto: vielleicht(fc.constant(true), false),
  geloeschte_zeigen: fc.boolean(),
});

const zusatzArb: fc.Arbitrary<Partial<Filter>> = fc.oneof(
  fc.subarray(KATEGORIEN, { minLength: 1 }).map((kategorien) => ({ kategorien })),
  person.map((bezahlt_von) => ({ bezahlt_von })),
  fc.constantFrom('oma', 'billa', '23,45').map((text) => ({ text })),
  fc.constant({ status: 'offen' as const }),
  fc.constant({ nur_mit_foto: true }),
  fc.integer({ min: 0, max: 50000 }).map((betrag_von_cent) => ({ betrag_von_cent })),
);

describe('T1 Prüfsummen für 1 000 Zufallsfilter', () => {
  it('Gleichungen 1 bis 7 gelten', () => {
    let geprueft = 0;
    let mitAuswahl = 0;
    fc.assert(
      fc.property(listeArb, filterArb, zusatzArb, datumArb, fc.integer({ min: 2024, max: 2027 }), (liste, filter, zusatz, heute, jahr) => {
        // Ein Zusatzkriterium ist nur dann eines, wenn es den Filter wirklich enger macht (ein leeres Feld wird ergänzt).
        const enger: Partial<Filter> = {};
        if (zusatz.kategorien && filter.kategorien.length === 0) enger.kategorien = zusatz.kategorien;
        if (zusatz.bezahlt_von && filter.bezahlt_von === null) enger.bezahlt_von = zusatz.bezahlt_von;
        if (zusatz.text && filter.text === '') enger.text = zusatz.text;
        if (zusatz.status && filter.status === 'alle') enger.status = zusatz.status;
        if (zusatz.nur_mit_foto) enger.nur_mit_foto = true;
        if (zusatz.betrag_von_cent !== undefined && filter.betrag_von_cent === null) enger.betrag_von_cent = zusatz.betrag_von_cent;

        pruefeSummen(liste, filter, heute);
        pruefeTeilmenge(liste, filter, enger, heute);
        pruefeZerlegung(liste, filter, heute, jahr);
        // Der aufgelöste Zeitraum ist nie verkehrt herum.
        const z = loeseZeitraum(filter.zeitraum, heute, liste[0]?.datum);
        expect(z.von <= z.bis).toBe(true);
        if (wendeFilterAn(liste, { ...filter, geloeschte_zeigen: false }, heute).length > 0) mitAuswahl++;
        geprueft++;
      }),
      { seed: 20261217, numRuns: 1000 },
    );
    expect(geprueft).toBe(1000);
    // Die Zufallsfilter sollen oft etwas auswählen, sonst prüfen die Gleichungen nur Nullen.
    // Mit festem Startwert wählen 633 von 1000 Filtern mindestens einen Eintrag aus.
    expect(mitAuswahl, 'Zufallsfilter mit Auswahl').toBeGreaterThan(300);
  });
});
