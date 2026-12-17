/**
 * Abgleich der Sollwerte aus `erzeugt/erwartet.json` (zweite, unabhängige Rechnung, 1C) mit den
 * Funktionen aus `shared/` (Teil 4: R8, T2, FI7). Welle 2, Agent 2F.
 *
 * Grundlage sind die Einträge, wie der Server sie liefert (`alsGeliefert`: leere Zahlungsart = `konto`).
 * Bekannte Abweichungen stehen in `ABWEICHUNGEN` und laufen als `it.fails`: Der Lauf bleibt grün,
 * die Liste bleibt sichtbar. Wird eine Abweichung behoben, schlägt `it.fails` an und der Eintrag
 * muss hier gelöscht werden.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { berechneAbrechnung, saldoBeitrag, type AbrechnungsZahlen } from '@haushalt/shared/abrechnung';
import { sucheBetrag } from '@haushalt/shared/betragssuche';
import { moeglicheDoppelte } from '@haushalt/shared/duplikat';
import { leererFilter, vorjahr, wendeFilterAn } from '@haushalt/shared/filter';
import { kennzahlen, kreuztabelle, nachPerson, rangliste, trend, verlauf, type Gruppe } from '@haushalt/shared/statistik';
import type { Eintrag, Filter, Zeitraum } from '@haushalt/shared/typen';
import { BETRAGSSUCHE_ANFRAGEN, TESTFILTER } from '../src/erwartet';
import { alsGeliefert, HEUTE } from '../src/generator';

const wurzel = join(dirname(fileURLToPath(import.meta.url)), '..');
const lies = <T>(name: string): T => JSON.parse(readFileSync(join(wurzel, 'erzeugt', name), 'utf8')) as T;

type Soll = Record<string, any>;
const soll = lies<Soll>('erwartet.json');
const eintraege: Eintrag[] = alsGeliefert(lies<Eintrag[]>('eintraege.json'));
const heute: string = soll.heute;

/**
 * Bekannte Abweichungen zwischen `shared/` und der zweiten Rechnung.
 * Schlüssel = Name der Prüfung. Jede Zeile beginnt mit `KOORDINATION:` und nennt, welche Seite recht hat.
 */
const ABWEICHUNGEN: Record<string, string> = {};

/** Normale Prüfung oder, bei einer bekannten Abweichung, `it.fails`. */
function pruefe(name: string, fn: () => void): void {
  if (ABWEICHUNGEN[name] !== undefined) it.fails(`${name} [bekannte Abweichung]`, fn);
  else it(name, fn);
}

/** Abrechnungszahlen in der Form der zweiten Rechnung. */
function alsZahlen(z: AbrechnungsZahlen) {
  return {
    ids: [...z.ids].sort(),
    anzahl: z.anzahl,
    von_datum: z.von_datum,
    summe_cent: z.summe_cent,
    bezahlt_a_cent: z.bezahlt_a_cent,
    bezahlt_b_cent: z.bezahlt_b_cent,
    anteil_a_cent: z.anteil_a_cent,
    anteil_b_cent: z.anteil_b_cent,
    saldo_cent: z.saldo_cent,
  };
}

function sollZahlen(z: Soll) {
  return { ...z, ids: [...(z.ids as string[])].sort() };
}

// ───────────────────────── R8: Abrechnung ─────────────────────────

describe('R8 Abrechnung = erwartet.json', () => {
  pruefe('R8 Anteile und Saldo-Beitrag je Eintrag', () => {
    const ist = Object.fromEntries(
      eintraege.map((e) => [e.id, { anteil_a_cent: e.anteil_a_cent, anteil_b_cent: e.anteil_b_cent, saldo_beitrag: saldoBeitrag(e) }]),
    );
    expect(ist).toEqual(soll.eintraege);
  });

  for (const stichtag of Object.keys(soll.offene_abrechnung)) {
    pruefe(`R8 offene Abrechnung bis ${stichtag}`, () => {
      expect(alsZahlen(berechneAbrechnung(eintraege, stichtag))).toEqual(sollZahlen(soll.offene_abrechnung[stichtag]));
    });
  }

  for (const id of Object.keys(soll.abrechnungen)) {
    pruefe(`R8 abgeschlossene Abrechnung ${id}`, () => {
      // berechneAbrechnung zählt nur offene Einträge; für eine abgeschlossene Abrechnung werden ihre
      // Einträge als offen betrachtet und mit offenem Stichtag gerechnet.
      const ihre = eintraege.filter((e) => e.abrechnung_id === id).map((e) => ({ ...e, abrechnung_id: '' }));
      expect(alsZahlen(berechneAbrechnung(ihre, '9999-12-31'))).toEqual(sollZahlen(soll.abrechnungen[id]));
    });
  }
});

// ───────────────────────── FI7 und T2: Testfilter FA bis FH ─────────────────────────

const RANGLISTEN: Gruppe[] = ['kategorie', 'zahlungsart', 'haendler', 'anlass'];

describe('FI7 und T2 Testfilter = erwartet.json', () => {
  it('erwartet.json enthält genau die Testfilter FA bis FH', () => {
    expect(Object.keys(soll.testfilter).sort()).toEqual(Object.keys(TESTFILTER).sort());
  });

  for (const [k, { filter }] of Object.entries(TESTFILTER) as [string, { filter: Filter }][]) {
    const s = soll.testfilter[k] as Soll;

    pruefe(`FI7 ${k} gefilterte IDs`, () => {
      expect(wendeFilterAn(eintraege, filter, heute).map((e) => e.id).sort()).toEqual([...(s.ids as string[])].sort());
    });

    pruefe(`T2 ${k} Kennzahlen`, () => {
      expect(kennzahlen(eintraege, filter, heute)).toEqual(s.kennzahlen);
    });

    for (const schritt of ['monat', 'quartal'] as const) {
      pruefe(`T2 ${k} Verlauf je ${schritt}`, () => {
        expect(verlauf(eintraege, filter, heute, schritt)).toEqual(s.verlauf[schritt]);
      });
    }

    for (const gruppe of RANGLISTEN) {
      pruefe(`T2 ${k} Rangliste nach ${gruppe}`, () => {
        expect(rangliste(eintraege, filter, heute, gruppe)).toEqual(s.rangliste[gruppe]);
      });
    }

    pruefe(`T2 ${k} nach Person`, () => {
      expect(nachPerson(eintraege, filter, heute)).toEqual(s.nachPerson);
    });

    if (s.kreuztabelle) {
      for (const schritt of ['monat', 'quartal'] as const) {
        pruefe(`T2 ${k} Kreuztabelle ${schritt} × Kategorie`, () => {
          expect(kreuztabelle(eintraege, filter, heute, schritt, 'kategorie')).toEqual(s.kreuztabelle[`${schritt}_kategorie`]);
        });
      }
    }
  }
});

// ───────────────────────── T2: Trend und Zahlungsarten ─────────────────────────

describe('T2 Trend und Zahlungsarten = erwartet.json', () => {
  const alles = leererFilter({ art: 'relativ', was: 'alles' });

  pruefe('T2 Trend ohne Filter', () => {
    expect(trend(eintraege, alles, heute)).toEqual(soll.trend.leer);
  });

  pruefe('T2 Trend Lebensmittel', () => {
    expect(trend(eintraege, { ...alles, kategorien: ['lebensmittel'] }, heute)).toEqual(soll.trend.lebensmittel);
  });

  pruefe('T2 Summen je Zahlungsart mit Vorjahr', () => {
    const sz = soll.zahlungsarten as { zeitraum: Zeitraum; vorjahr_zeitraum: Zeitraum; je_zahlungsart: Record<string, Soll> };
    expect(vorjahr(sz.zeitraum)).toEqual(sz.vorjahr_zeitraum);
    const filterZeitraum = (z: Zeitraum) => leererFilter({ art: 'bereich', von: z.von, bis: z.bis });
    const jetzt = rangliste(eintraege, filterZeitraum(sz.zeitraum), heute, 'zahlungsart');
    const frueher = rangliste(eintraege, filterZeitraum(sz.vorjahr_zeitraum), heute, 'zahlungsart');
    const np = (z: Zeitraum, za: string) => nachPerson(eintraege, { ...filterZeitraum(z), zahlungsarten: [za] }, heute);
    const ist: Record<string, Soll> = {};
    for (const za of Object.keys(sz.je_zahlungsart)) {
      const j = jetzt.find((r) => r.gruppe === za);
      const f = frueher.find((r) => r.gruppe === za);
      const pj = np(sz.zeitraum, za);
      const pf = np(sz.vorjahr_zeitraum, za);
      ist[za] = {
        anzahl: j?.anzahl ?? 0,
        summe_cent: j?.summe_cent ?? 0,
        bezahlt_a_cent: pj.bezahlt.a,
        bezahlt_b_cent: pj.bezahlt.b,
        vorjahr: { anzahl: f?.anzahl ?? 0, summe_cent: f?.summe_cent ?? 0, bezahlt_a_cent: pf.bezahlt.a, bezahlt_b_cent: pf.bezahlt.b },
      };
    }
    expect(ist).toEqual(sz.je_zahlungsart);
  });
});

// ───────────────────────── Suchen (1B): Duplikate und Betragssuche ─────────────────────────

describe('Suchen = erwartet.json', () => {
  pruefe('mögliche Doppelte (als Menge)', () => {
    const ist = moeglicheDoppelte(eintraege).map(([a, b]) => `${a.id}|${b.id}`).sort();
    const erwartetePaare = (soll.moegliche_doppelte as [string, string][]).map(([a, b]) => `${a}|${b}`).sort();
    expect(ist).toEqual(erwartetePaare);
  });

  pruefe('Betragssuche: Anfragen wie in erwartet.json', () => {
    expect((soll.betragssuche as Soll[]).map(({ treffer: _t, ...rest }) => rest)).toEqual(BETRAGSSUCHE_ANFRAGEN);
  });

  for (const [i, anfrage] of (soll.betragssuche as Soll[]).entries()) {
    pruefe(`Betragssuche ${i + 1}: ${anfrage.betrag_cent} Cent am ${anfrage.bezug_datum}`, () => {
      const ist = sucheBetrag(eintraege, anfrage.betrag_cent, anfrage.bezug_datum).map((t) => ({
        id: t.eintrag.id,
        genau: t.genau,
        differenz_cent: t.differenz_cent,
        tage_abstand: t.tage_abstand,
      }));
      expect(ist).toEqual(anfrage.treffer);
    });
  }
});

describe('Grundlage', () => {
  it('heute in erwartet.json ist die feste Uhr der Testdaten', () => {
    expect(heute).toBe(HEUTE);
  });
});
