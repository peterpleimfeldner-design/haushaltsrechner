/** Termine wiederkehrender Ausgaben (Teil 2, 2.9). Welle 1, Agent 1B. */
import { nichtUmgesetzt } from './nicht-umgesetzt';
import type { Datum, Vorlage, VorlageEingabe } from './typen';

/** Felder, die die Terminrechnung braucht. */
export type TerminVorlage = Pick<VorlageEingabe, 'intervall_monate' | 'tag_im_monat' | 'start_datum' | 'ende_datum'> &
  Partial<Pick<Vorlage, 'naechste_faelligkeit'>>;

/** Erster Termin nach `nach` (bei `null` der erste überhaupt), oder `''`. */
export function naechsteFaelligkeit(_vorlage: TerminVorlage, _nach: Datum | null): Datum | '' {
  return nichtUmgesetzt('naechsteFaelligkeit');
}

/** Alle Termine von `naechste_faelligkeit` bis `heute`, höchstens 24. */
export function faelligeTermine(_vorlage: TerminVorlage, _heute: Datum): Datum[] {
  return nichtUmgesetzt('faelligeTermine');
}
