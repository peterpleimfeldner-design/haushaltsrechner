/** Baut einen vollständigen, erfundenen Eintrag; die Anteile kommen aus der zweiten Rechnung. */
import type { Eintrag, Person, Quelle, TeilArt } from '@haushalt/shared/typen';
import { anteile } from './zweitrechnung';

export interface EintragRoh {
  id: string;
  datum: string;
  betrag_cent: number;
  haendler: string;
  kategorie_id: string;
  bezahlt_von: Person;
  teil_art?: TeilArt;
  teil_a?: number;
  teil_b?: number;
  zahlungsart_id?: string;
  anlass?: string;
  notiz?: string;
  beleg_datei_id?: string;
  quelle?: Quelle;
  kein_duplikat?: boolean;
  wiederkehrend_id?: string;
  korrektur_zu?: string;
  geloescht?: boolean;
  /** Standard: der Zahler. */
  erfasst_von?: Person;
  /** Standard: Belegdatum, 10:00 UTC. */
  erfasst_am?: string;
}

export function baueEintrag(r: EintragRoh): Eintrag {
  const teil_art = r.teil_art ?? 'V';
  const teil_a = r.teil_a ?? 1;
  const teil_b = r.teil_b ?? 1;
  const { a, b } = anteile(r.betrag_cent, r.bezahlt_von, teil_art, teil_a, teil_b);
  const erfasst_von = r.erfasst_von ?? r.bezahlt_von;
  const erfasst_am = r.erfasst_am ?? `${r.datum}T10:00:00Z`;
  return {
    id: r.id,
    datum: r.datum,
    betrag_cent: r.betrag_cent,
    haendler: r.haendler,
    kategorie_id: r.kategorie_id,
    bezahlt_von: r.bezahlt_von,
    teil_art,
    teil_a,
    teil_b,
    zahlungsart_id: r.zahlungsart_id ?? 'konto',
    anlass: r.anlass ?? '',
    notiz: r.notiz ?? '',
    beleg_datei_id: r.beleg_datei_id ?? '',
    quelle: r.quelle ?? 'hand',
    kein_duplikat: r.kein_duplikat ?? false,
    anteil_a_cent: a,
    anteil_b_cent: b,
    wiederkehrend_id: r.wiederkehrend_id ?? '',
    korrektur_zu: r.korrektur_zu ?? '',
    abrechnung_id: '',
    geloescht: r.geloescht ?? false,
    erfasst_von,
    erfasst_am,
    geaendert_von: erfasst_von,
    geaendert_am: erfasst_am,
    version: 1,
    rev: 0,
  };
}
