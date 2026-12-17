/**
 * Sitzungstoken am Gerät (Teil 1, 1.5): ein Eintrag `hr.sitzung` in `localStorage`.
 * Das Token des Servers gilt 30 Tage und verlängert sich bei Benutzung (`sitzung_neu`).
 * Lesen überlebt kaputtes JSON; Schreiben wirft nie.
 */
import type { Namen, Person, Zeitpunkt } from '@haushalt/shared/typen';

export const SITZUNG_SCHLUESSEL = 'hr.sitzung';

export interface GespeicherteSitzung {
  sitzung: string;
  person: Person;
  namen: Namen;
  gueltig_bis: Zeitpunkt;
}

function speicher(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function leseSitzung(): GespeicherteSitzung | null {
  try {
    const roh = speicher()?.getItem(SITZUNG_SCHLUESSEL);
    if (!roh) return null;
    const s = JSON.parse(roh) as Partial<GespeicherteSitzung>;
    if (typeof s?.sitzung !== 'string' || s.sitzung === '' || (s.person !== 'A' && s.person !== 'B')) return null;
    const namen = s.namen && typeof s.namen.A === 'string' && typeof s.namen.B === 'string' ? s.namen : { A: 'A', B: 'B' };
    return { sitzung: s.sitzung, person: s.person, namen, gueltig_bis: typeof s.gueltig_bis === 'string' ? s.gueltig_bis : '' };
  } catch {
    return null;
  }
}

export function speichereSitzung(s: GespeicherteSitzung): void {
  try {
    speicher()?.setItem(SITZUNG_SCHLUESSEL, JSON.stringify(s));
  } catch {
    // Speicher voll oder gesperrt: dann gilt die Sitzung nur bis zum Neuladen.
  }
}

/** Übernimmt ein erneuertes Token (`sitzung_neu`). */
export function erneuereSitzung(token: string): void {
  const alt = leseSitzung();
  if (alt) speichereSitzung({ ...alt, sitzung: token });
}

export function loescheSitzung(): void {
  try {
    speicher()?.removeItem(SITZUNG_SCHLUESSEL);
  } catch {
    // nichts zu tun
  }
}
