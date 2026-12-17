/**
 * Saldo, Abrechnung und Live-Anzeige des Stands (Teil 2, 2.3). Welle 1, Agent 1A.
 */
import { runde } from './geld';
import type { Datum, Eintrag, Person } from './typen';

export interface AbrechnungsZahlen {
  ids: string[];
  anzahl: number;
  /** Frühestes Datum, `null` wenn leer. */
  von_datum: Datum | null;
  summe_cent: number;
  bezahlt_a_cent: number;
  bezahlt_b_cent: number;
  anteil_a_cent: number;
  anteil_b_cent: number;
  /** > 0: B schuldet A. < 0: A schuldet B. */
  saldo_cent: number;
}

export interface StandAnzeige {
  richtung: 'bekommt' | 'zahlt' | 'quitt';
  /** |saldo_cent| */
  betrag_cent: number;
  /** −1000 … 1000; > 0: A liegt vorne (A bekommt Geld). Unabhängig von der Person. */
  auslenkung_promille: number;
}

/** Bezahlt von A → `+anteil_b_cent`; bezahlt von B → `−anteil_a_cent`. Die Zahlungsart zählt nicht. */
export function saldoBeitrag(eintrag: Eintrag): number {
  const beitrag = eintrag.bezahlt_von === 'A' ? eintrag.anteil_b_cent : -eintrag.anteil_a_cent;
  return beitrag === 0 ? 0 : beitrag;
}

/** Offen: nicht gelöscht und ohne `abrechnung_id`. Reihenfolge bleibt erhalten. */
export function offeneEintraege(eintraege: readonly Eintrag[]): Eintrag[] {
  return eintraege.filter((e) => !e.geloescht && e.abrechnung_id === '');
}

/** Alle offenen Einträge mit `datum ≤ bis_datum`; prüft die drei Gleichungen und wirft bei Verletzung. */
export function berechneAbrechnung(eintraege: readonly Eintrag[], bis_datum: Datum): AbrechnungsZahlen {
  const zahlen: AbrechnungsZahlen = {
    ids: [],
    anzahl: 0,
    von_datum: null,
    summe_cent: 0,
    bezahlt_a_cent: 0,
    bezahlt_b_cent: 0,
    anteil_a_cent: 0,
    anteil_b_cent: 0,
    saldo_cent: 0,
  };
  for (const e of offeneEintraege(eintraege)) {
    // Text `JJJJ-MM-TT` lässt sich direkt vergleichen.
    if (e.datum > bis_datum) continue;
    zahlen.ids.push(e.id);
    if (zahlen.von_datum === null || e.datum < zahlen.von_datum) zahlen.von_datum = e.datum;
    zahlen.summe_cent += e.betrag_cent;
    if (e.bezahlt_von === 'A') zahlen.bezahlt_a_cent += e.betrag_cent;
    else zahlen.bezahlt_b_cent += e.betrag_cent;
    zahlen.anteil_a_cent += e.anteil_a_cent;
    zahlen.anteil_b_cent += e.anteil_b_cent;
    zahlen.saldo_cent += saldoBeitrag(e);
  }
  zahlen.anzahl = zahlen.ids.length;

  // Drei Gleichungen (Teil 2, 2.3). Eine Verletzung wäre ein Datenfehler im Sheet.
  if (zahlen.bezahlt_a_cent + zahlen.bezahlt_b_cent !== zahlen.summe_cent) {
    throw new Error('Abrechnung: Gleichung 1 verletzt (bezahlt A + bezahlt B ≠ Summe)');
  }
  if (zahlen.anteil_a_cent + zahlen.anteil_b_cent !== zahlen.summe_cent) {
    throw new Error('Abrechnung: Gleichung 2 verletzt (Anteil A + Anteil B ≠ Summe)');
  }
  if (zahlen.saldo_cent !== zahlen.bezahlt_a_cent - zahlen.anteil_a_cent) {
    throw new Error('Abrechnung: Gleichung 3 verletzt (Saldo ≠ bezahlt A − Anteil A)');
  }
  return zahlen;
}

/** Stand aus Sicht von `person` für die Startseite. */
export function standAnzeige(zahlen: AbrechnungsZahlen, person: Person): StandAnzeige {
  const saldo = zahlen.saldo_cent;
  // Aus Sicht von A: Saldo > 0 heißt, A bekommt Geld. Für B umgekehrt.
  const sicht = person === 'A' ? saldo : -saldo;
  const richtung: StandAnzeige['richtung'] = sicht > 0 ? 'bekommt' : sicht < 0 ? 'zahlt' : 'quitt';
  const roh = runde(saldo * 1000, Math.max(Math.abs(zahlen.summe_cent), 1));
  const auslenkung = Math.max(-1000, Math.min(1000, roh));
  return {
    richtung,
    betrag_cent: Math.abs(saldo),
    auslenkung_promille: auslenkung === 0 ? 0 : auslenkung,
  };
}
