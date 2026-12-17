/**
 * Kontrollsatz „Zwölf Einträge“ aus Teil 2, 2.4, von Hand abgetippt (nicht aus `testdaten/` gelesen).
 * A = Peter, B = Sabine. Die Daten der Einträge sind für den Test frei gewählt (November 2026).
 */
import type { Eintrag, Person, TeilArt } from '../../src/typen';

export interface KontrollZeile {
  nr: string;
  haendler: string;
  betrag_cent: number;
  bezahlt_von: Person;
  zahlungsart_id: string;
  teil_art: TeilArt;
  teil_a: number;
  teil_b: number;
  anteil_a_cent: number;
  anteil_b_cent: number;
  /** `null` = zählt nicht (gelöscht oder schon abgerechnet). */
  saldo_beitrag: number | null;
  geloescht: boolean;
  abrechnung_id: string;
}

const z = (
  nr: string,
  haendler: string,
  betrag_cent: number,
  bezahlt_von: Person,
  zahlungsart_id: string,
  teil_art: TeilArt,
  teil_a: number,
  teil_b: number,
  anteil_a_cent: number,
  anteil_b_cent: number,
  saldo_beitrag: number | null,
  geloescht = false,
  abrechnung_id = '',
): KontrollZeile => ({
  nr, haendler, betrag_cent, bezahlt_von, zahlungsart_id, teil_art, teil_a, teil_b,
  anteil_a_cent, anteil_b_cent, saldo_beitrag, geloescht, abrechnung_id,
});

export const KONTROLLSATZ: readonly KontrollZeile[] = [
  z('K1', 'Billa', 2345, 'A', 'konto', 'V', 1, 1, 1173, 1172, 1172),
  z('K2', 'Spar', 1000, 'B', 'pluxee', 'V', 1, 2, 333, 667, -333),
  z('K3', 'Hofer', 1001, 'A', 'pluxee', 'V', 1, 2, 334, 667, 667),
  z('K4', 'dm', 1999, 'B', 'konto', 'V', 2, 1, 1332, 667, -1332),
  z('K5', 'Apotheke', 1290, 'B', 'konto', 'V', 0, 1, 0, 1290, 0),
  z('K6', 'OMV', 6437, 'A', 'konto', 'V', 0, 1, 0, 6437, 6437),
  z('K7', 'Bauhaus', 14900, 'A', 'konto', 'V', 30, 70, 4470, 10430, 10430),
  z('K8', 'Gasthaus', 8750, 'B', 'bar', 'B', 5000, 3750, 5000, 3750, -5000),
  z('K9', 'Bauhaus (Rückgabe)', -2501, 'A', 'konto', 'V', 1, 1, -1251, -1250, -1250),
  z('K10', 'Billa', 500, 'A', 'konto', 'V', 1, 1, 250, 250, null, true),
  z('K11', 'Energie AG', 8900, 'A', 'konto', 'V', 1, 1, 4450, 4450, null, false, 'AB-alt'),
  z('K12', 'Trafik', 1, 'B', 'bar', 'V', 1, 1, 0, 1, 0),
];

/** Ein vollständiger Eintrag mit Grundwerten; `teil` überschreibt einzelne Felder. */
export function eintrag(teil: Partial<Eintrag> & Pick<Eintrag, 'id'>): Eintrag {
  return {
    datum: '2026-11-15',
    betrag_cent: 100,
    haendler: '',
    kategorie_id: 'sonstiges',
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
    anteil_a_cent: 50,
    anteil_b_cent: 50,
    wiederkehrend_id: '',
    korrektur_zu: '',
    abrechnung_id: '',
    geloescht: false,
    erfasst_von: 'A',
    erfasst_am: '2026-11-15T10:00:00Z',
    geaendert_von: 'A',
    geaendert_am: '2026-11-15T10:00:00Z',
    version: 1,
    rev: 1,
    ...teil,
  };
}

/** Kontrollsatz als Einträge; Datum 01.11. (K1) bis 12.11.2026 (K12). */
export function kontrollEintraege(): Eintrag[] {
  return KONTROLLSATZ.map((k, i) =>
    eintrag({
      id: k.nr,
      datum: `2026-11-${String(i + 1).padStart(2, '0')}`,
      betrag_cent: k.betrag_cent,
      haendler: k.haendler,
      bezahlt_von: k.bezahlt_von,
      zahlungsart_id: k.zahlungsart_id,
      teil_art: k.teil_art,
      teil_a: k.teil_a,
      teil_b: k.teil_b,
      anteil_a_cent: k.anteil_a_cent,
      anteil_b_cent: k.anteil_b_cent,
      geloescht: k.geloescht,
      abrechnung_id: k.abrechnung_id,
    }),
  );
}
