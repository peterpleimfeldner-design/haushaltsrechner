/** Gemeinsame Bausteine der Tests von Agent 2B (Abrechnung, Stammdaten, Einstellungen). */
import type { Aktion } from '@haushalt/shared/api';
import { heuteWien } from '@haushalt/shared/datum';
import type { Person } from '@haushalt/shared/typen';
import { zeitpunktText } from '../src/kern/router';
import { ergaenzeStartwerte, aktuelleRev } from '../src/kern/tabellenzugriff';
import type { AktionsKontext, BlattName, Zeile } from '../src/kern/umgebung';
import { erzeugeTestUmgebung, type TestUmgebung } from './attrappen/index';

/** Testumgebung mit allen Startwerten (Kategorien, Zahlungsarten, Filter, Prüfstand, Einstellungen, Meta). */
export function umgebungMitStart(zusatz: Partial<Record<BlattName, Zeile[]>> = {}): TestUmgebung {
  const u = erzeugeTestUmgebung({ blaetter: zusatz });
  ergaenzeStartwerte(u.tabellen, '2026-11-01T08:00:00Z');
  return u;
}

export function kontext(u: TestUmgebung, aktion: Aktion, person: Person = 'A'): AktionsKontext {
  const jetzt = u.uhr.jetzt();
  return { umgebung: u, aktion, person, jetzt, jetzt_text: zeitpunktText(jetzt), heute: heuteWien(jetzt) };
}

/** Eine Rohzeile im Blatt `Einträge`. Teilung 1:1, Anteile aus dem Betrag (gerade Beträge verwenden). */
export function eintragZeile(id: string, datum: string, betrag_cent: number, bezahlt_von: Person, extra: Zeile = {}): Zeile {
  const halb = betrag_cent / 2;
  return {
    id, datum, betrag_cent, haendler: 'Testladen', kategorie_id: 'lebensmittel', bezahlt_von, teil_art: 'V', teil_a: 1, teil_b: 1,
    anteil_a_cent: halb, anteil_b_cent: halb, notiz: '', beleg_datei_id: '', quelle: 'hand', wiederkehrend_id: '', korrektur_zu: '',
    kein_duplikat: false, abrechnung_id: '', geloescht: false, erfasst_von: bezahlt_von, erfasst_am: '2026-11-01T08:00:00Z',
    geaendert_von: bezahlt_von, geaendert_am: '2026-11-01T08:00:00Z', version: 1, rev: 1, letzte_op_id: '', zahlungsart_id: 'konto',
    anlass: '', ...extra,
  };
}

export function rev(u: TestUmgebung): number {
  return aktuelleRev(u.tabellen);
}

/** Wirft die Funktion einen `AktionsFehler` mit diesem Code? Liefert den Fehler zurück. */
export function fehlerVon(arbeit: () => unknown): { code: string; details?: Record<string, unknown> } {
  try {
    arbeit();
  } catch (f) {
    return f as { code: string; details?: Record<string, unknown> };
  }
  throw new Error('Es wurde kein Fehler geworfen.');
}

/** Momentaufnahme aller Blätter, um „nichts geschrieben“ zu prüfen. */
export function schnappschuss(u: TestUmgebung): string {
  return JSON.stringify([...u.tabellen.daten.entries()]);
}
