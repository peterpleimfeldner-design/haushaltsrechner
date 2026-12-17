/** Duplikate (Teil 2, 2.5). Welle 1, Agent 1B. */
import { tageZwischen } from './datum';
import type { Eintrag, EintragEingabe } from './typen';

/** Kandidat für die Suche: ein gespeicherter Eintrag oder ein Entwurf vor dem Speichern. */
export type DuplikatKandidat = Pick<EintragEingabe, 'id' | 'datum' | 'betrag_cent'> & { korrektur_zu?: string };

/** Höchster Abstand in Tagen, bei dem gleiche Beträge als mögliches Duplikat gelten. */
const FENSTER_TAGE = 7;

/**
 * Über `korrektur_zu` verbunden: der eine berichtigt oder storniert den anderen,
 * oder beide gehören zum selben Original (Storno und Berichtigung).
 */
function verbunden(a: DuplikatKandidat, b: DuplikatKandidat): boolean {
  const za = a.korrektur_zu ?? '';
  const zb = b.korrektur_zu ?? '';
  return za === b.id || zb === a.id || (za !== '' && za === zb);
}

function abstand(a: DuplikatKandidat, b: DuplikatKandidat): number {
  return Math.abs(tageZwischen(a.datum, b.datum));
}

function istDuplikat(kandidat: DuplikatKandidat, e: Eintrag): boolean {
  return (
    e.id !== kandidat.id &&
    !e.geloescht &&
    e.betrag_cent === kandidat.betrag_cent &&
    abstand(kandidat, e) <= FENSTER_TAGE &&
    !verbunden(kandidat, e)
  );
}

/** Absteigend nach `erfasst_am`; bei Gleichstand nach `id`, damit die Reihenfolge eindeutig ist. */
function spaeterZuerst(a: Eintrag, b: Eintrag): number {
  if (a.erfasst_am !== b.erfasst_am) return a.erfasst_am < b.erfasst_am ? 1 : -1;
  return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
}

/** Andere, nicht gelöschte Einträge mit gleichem Betrag und Datum ±7 Tage; sortiert nach Abstand, dann `erfasst_am` absteigend. */
export function findeDuplikate(kandidat: DuplikatKandidat, eintraege: readonly Eintrag[]): Eintrag[] {
  return eintraege
    .filter((e) => istDuplikat(kandidat, e))
    .sort((a, b) => abstand(kandidat, a) - abstand(kandidat, b) || spaeterZuerst(a, b));
}

/**
 * Paare für „Vielleicht doppelt“: der später erfasste hat `kein_duplikat = false`; jedes Paar einmal.
 * Jedes Paar steht als [früher erfasst, später erfasst]. Die Liste beginnt mit dem Paar,
 * dessen späterer Eintrag zuletzt erfasst wurde.
 */
export function moeglicheDoppelte(eintraege: readonly Eintrag[]): [Eintrag, Eintrag][] {
  const lebend = eintraege.filter((e) => !e.geloescht).sort(spaeterZuerst);
  const paare: [Eintrag, Eintrag][] = [];
  for (let i = 0; i < lebend.length; i++) {
    const spaeter = lebend[i]!;
    if (spaeter.kein_duplikat) continue;
    for (let j = i + 1; j < lebend.length; j++) {
      const frueher = lebend[j]!;
      if (istDuplikat(spaeter, frueher)) paare.push([frueher, spaeter]);
    }
  }
  return paare;
}
