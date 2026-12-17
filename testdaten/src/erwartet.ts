/** Inhalt von `erwartet.json` (Teil 4, 4.4), vollständig aus der zweiten Rechnung. */
import type { Eintrag, Filter, Zeitraum } from '@haushalt/shared/typen';
import testfilterDatei from '../testfilter.json';
import { leererFilter } from './stammdaten';
import {
  abgeschlossen,
  abrechnung,
  betragssuche,
  filtere,
  kennzahlen,
  kreuztabelle,
  moeglicheDoppelte,
  nachPerson,
  rangliste,
  saldoBeitrag,
  trend,
  verlauf,
  vorjahr,
  zahlungsartSummen,
} from './zweitrechnung';

export const TESTFILTER = testfilterDatei.filter as unknown as Record<string, { beschreibung: string; filter: Filter }>;

/** Fünf feste Anfragen an die Betragssuche (darunter s17). */
export const BETRAGSSUCHE_ANFRAGEN: readonly { betrag_cent: number; bezug_datum: string; zweck: string }[] = [
  { betrag_cent: 6437, bezug_datum: '2026-11-28', zweck: 's17: genau s17a, ähnlich s17b, s17c nicht (1,03 € entfernt)' },
  { betrag_cent: 4780, bezug_datum: '2026-11-22', zweck: 's04: beide Billa-Einträge' },
  { betrag_cent: 6000, bezug_datum: '2026-10-06', zweck: 's05: beide OMV-Einträge' },
  { betrag_cent: 2501, bezug_datum: '2026-11-10', zweck: 's11: Gutschrift über den Betrag ohne Vorzeichen' },
  { betrag_cent: 7777, bezug_datum: '2026-11-28', zweck: 'kein Treffer erwartet (Nachtragen, E6)' },
];

function ohneIds<T extends { ids: string[] }>(x: T): Omit<T, 'ids'> {
  const { ids: _weg, ...rest } = x;
  return rest;
}

function summenJeZahlungsart(eintraege: Eintrag[], z: Zeitraum) {
  const jetzt = zahlungsartSummen(eintraege, z);
  const vj = vorjahr(z);
  const frueher = zahlungsartSummen(eintraege, vj);
  const schluessel = [...new Set([...Object.keys(jetzt), ...Object.keys(frueher)])].sort();
  const leer = { anzahl: 0, summe_cent: 0, bezahlt_a_cent: 0, bezahlt_b_cent: 0 };
  return {
    zeitraum: z,
    vorjahr_zeitraum: vj,
    je_zahlungsart: Object.fromEntries(
      schluessel.map((k) => [k, { ...(jetzt[k] ? ohneIds(jetzt[k]) : leer), vorjahr: frueher[k] ? ohneIds(frueher[k]) : leer }]),
    ),
  };
}

export function erwartet(eintraege: Eintrag[], heute: string) {
  const testfilter: Record<string, unknown> = {};
  for (const [k, { filter }] of Object.entries(TESTFILTER)) {
    const eintrag: Record<string, unknown> = {
      ids: filtere(eintraege, filter, heute).map((e) => e.id),
      kennzahlen: kennzahlen(eintraege, filter, heute),
      verlauf: { monat: verlauf(eintraege, filter, heute, 'monat'), quartal: verlauf(eintraege, filter, heute, 'quartal') },
      rangliste: {
        kategorie: rangliste(eintraege, filter, heute, 'kategorie'),
        zahlungsart: rangliste(eintraege, filter, heute, 'zahlungsart'),
        haendler: rangliste(eintraege, filter, heute, 'haendler'),
        anlass: rangliste(eintraege, filter, heute, 'anlass'),
      },
      nachPerson: nachPerson(eintraege, filter, heute),
    };
    if (k === 'FA' || k === 'FD') {
      eintrag['kreuztabelle'] = {
        monat_kategorie: kreuztabelle(eintraege, filter, heute, 'monat', 'kategorie'),
        quartal_kategorie: kreuztabelle(eintraege, filter, heute, 'quartal', 'kategorie'),
      };
    }
    testfilter[k] = eintrag;
  }
  const alles = leererFilter({ art: 'relativ', was: 'alles' });
  return {
    hinweis:
      'Erzeugt von testdaten/src/erwartet.ts aus der zweiten Rechnung (Teil 4, 4.3). Nicht von Hand ändern. Grundlage sind die Einträge, wie der Server sie liefert (leere Zahlungsart = konto). Im Streitfall entscheidet kontrollsatz.json.',
    heute,
    eintraege: Object.fromEntries(eintraege.map((e) => [e.id, { anteil_a_cent: e.anteil_a_cent, anteil_b_cent: e.anteil_b_cent, saldo_beitrag: saldoBeitrag(e) }])),
    offene_abrechnung: { '2026-11-30': abrechnung(eintraege, '2026-11-30'), '2026-10-31': abrechnung(eintraege, '2026-10-31') },
    abrechnungen: { AB0: abgeschlossen(eintraege, 'AB0'), AB1: abgeschlossen(eintraege, 'AB1') },
    testfilter,
    trend: {
      leer: trend(eintraege, alles, heute),
      lebensmittel: trend(eintraege, { ...alles, kategorien: ['lebensmittel'] }, heute),
    },
    zahlungsarten: summenJeZahlungsart(eintraege, { von: '2026-06-01', bis: '2026-11-30' }),
    moegliche_doppelte: moeglicheDoppelte(eintraege),
    betragssuche: BETRAGSSUCHE_ANFRAGEN.map((a) => ({ ...a, treffer: betragssuche(eintraege, a.betrag_cent, a.bezug_datum) })),
  };
}
