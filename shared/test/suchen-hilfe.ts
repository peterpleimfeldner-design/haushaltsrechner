/** Testhilfe für die Suchen (Agent 1B): baut vollständige, erfundene Einträge und Stammdaten. */
import type { Eintrag, Kategorie, Zahlungsart } from '../src/typen';

let zaehler = 0;

/** Ein offener, nicht gelöschter Eintrag mit festen Grundwerten; `teil` überschreibt einzelne Felder. */
export function eintrag(teil: Partial<Eintrag> = {}): Eintrag {
  zaehler += 1;
  const betrag = teil.betrag_cent ?? 2345;
  return {
    id: `e${zaehler}`,
    datum: '2026-12-01',
    betrag_cent: betrag,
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
    anteil_a_cent: Math.trunc(betrag / 2),
    anteil_b_cent: betrag - Math.trunc(betrag / 2),
    wiederkehrend_id: '',
    korrektur_zu: '',
    abrechnung_id: '',
    geloescht: false,
    erfasst_von: 'A',
    erfasst_am: '2026-12-01T08:00:00Z',
    geaendert_von: 'A',
    geaendert_am: '2026-12-01T08:00:00Z',
    version: 1,
    rev: 1,
    ...teil,
  };
}

export function kategorie(id: string, reihenfolge: number, aktiv = true): Kategorie {
  return { id, name: id, symbol: 'punkt', reihenfolge, aktiv, geaendert_am: '2026-01-01T00:00:00Z', rev: 1 };
}

export function zahlungsart(id: string, reihenfolge: number, aktiv = true): Zahlungsart {
  return { id, name: id, symbol: 'karte', reihenfolge, aktiv, geaendert_am: '2026-01-01T00:00:00Z', rev: 1 };
}

export const ids = (liste: readonly { id: string }[]): string[] => liste.map((x) => x.id);
