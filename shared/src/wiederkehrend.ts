/** Termine wiederkehrender Ausgaben (Teil 2, 2.9). Welle 1, Agent 1B. */
import { istGueltigesDatum, letzterTagImMonat } from './datum';
import type { Datum, Vorlage, VorlageEingabe } from './typen';

/** Felder, die die Terminrechnung braucht. */
export type TerminVorlage = Pick<VorlageEingabe, 'intervall_monate' | 'tag_im_monat' | 'start_datum' | 'ende_datum'> &
  Partial<Pick<Vorlage, 'naechste_faelligkeit'>>;

/** Höchstzahl der Buchungen je Vorlage und Lauf (Teil 1, 1.7). */
const HOECHSTENS = 24;

function pruefeDatum(text: string, feld: string): void {
  if (!istGueltigesDatum(text)) throw new RangeError(`Ungültiges Datum in ${feld}: ${JSON.stringify(text)}`);
}

/** Monate seit Jahr 0 (Januar = 0), damit sich Monate einfach zählen lassen. */
function monatsIndex(datum: Datum): number {
  return Number(datum.slice(0, 4)) * 12 + Number(datum.slice(5, 7)) - 1;
}

/** Termin `k` der Vorlage, ohne Prüfung auf Start und Ende. */
function termin(v: TerminVorlage, k: number): Datum {
  const index = monatsIndex(v.start_datum) + k * v.intervall_monate;
  const jahr = Math.floor(index / 12);
  const monat = (index % 12) + 1;
  const tag = Math.min(v.tag_im_monat, letzterTagImMonat(jahr, monat));
  return `${String(jahr).padStart(4, '0')}-${String(monat).padStart(2, '0')}-${String(tag).padStart(2, '0')}`;
}

/** Erster Termin nach `nach` (bei `null` der erste überhaupt), oder `''`. */
export function naechsteFaelligkeit(vorlage: TerminVorlage, nach: Datum | null): Datum | '' {
  pruefeDatum(vorlage.start_datum, 'start_datum');
  if (vorlage.ende_datum !== '') pruefeDatum(vorlage.ende_datum, 'ende_datum');
  if (nach !== null) pruefeDatum(nach, 'nach');

  // Erst ab dem Takt springen, in dem `nach` liegt; davor kann kein passender Termin liegen.
  let k = nach === null ? 0 : Math.max(0, Math.floor((monatsIndex(nach) - monatsIndex(vorlage.start_datum)) / vorlage.intervall_monate));
  for (;; k++) {
    const t = termin(vorlage, k);
    if (vorlage.ende_datum !== '' && t > vorlage.ende_datum) return '';
    if (t < vorlage.start_datum) continue;
    if (nach === null || t > nach) return t;
  }
}

/** Alle Termine von `naechste_faelligkeit` bis `heute`, höchstens 24. */
export function faelligeTermine(vorlage: TerminVorlage, heute: Datum): Datum[] {
  pruefeDatum(heute, 'heute');
  let t = vorlage.naechste_faelligkeit === undefined ? naechsteFaelligkeit(vorlage, null) : vorlage.naechste_faelligkeit;
  const termine: Datum[] = [];
  while (t !== '' && t <= heute && termine.length < HOECHSTENS) {
    if (vorlage.ende_datum !== '' && t > vorlage.ende_datum) break;
    termine.push(t);
    t = naechsteFaelligkeit(vorlage, t);
  }
  return termine;
}
