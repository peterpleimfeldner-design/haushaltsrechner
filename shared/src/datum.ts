/**
 * Kalendertage als Text `JJJJ-MM-TT` (Teil 2, 2.8). Gerechnet wird über `Date.UTC`,
 * damit Sommer- und Winterzeit keine Rolle spielen. Kein Zugriff auf die Uhr:
 * Der Zeitpunkt wird immer übergeben.
 */

const MUSTER = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_JE_TAG = 86_400_000;

const wienFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Vienna',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function teile(datum: string): [number, number, number] {
  const m = MUSTER.exec(datum);
  if (!m) throw new RangeError(`Kein Datum im Format JJJJ-MM-TT: ${JSON.stringify(datum)}`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function alsUtcTag(datum: string): number {
  const [j, m, t] = teile(datum);
  return Date.UTC(j, m - 1, t) / MS_JE_TAG;
}

function ausUtcMs(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Kalendertag in Wien zum Zeitpunkt `jetzt`. */
export function heuteWien(jetzt: Date): string {
  const t: Record<string, string> = {};
  for (const teil of wienFormat.formatToParts(jetzt)) t[teil.type] = teil.value;
  return `${t.year}-${t.month}-${t.day}`;
}

/** Datum plus `n` Tage (auch negativ). */
export function plusTage(datum: string, n: number): string {
  return ausUtcMs((alsUtcTag(datum) + n) * MS_JE_TAG);
}

/** Zahl der Tage von `a` bis `b` (also `b − a`); negativ, wenn `b` vor `a` liegt. */
export function tageZwischen(a: string, b: string): number {
  return alsUtcTag(b) - alsUtcTag(a);
}

/** Monat eines Datums als `JJJJ-MM`. */
export function monatVon(datum: string): string {
  teile(datum);
  return datum.slice(0, 7);
}

/** Wahr, wenn der Text genau ein gültiger Kalendertag im Format `JJJJ-MM-TT` ist. */
export function istGueltigesDatum(text: string): boolean {
  const m = MUSTER.exec(text);
  if (!m) return false;
  const jahr = Number(m[1]);
  const monat = Number(m[2]);
  const tag = Number(m[3]);
  if (monat < 1 || monat > 12 || tag < 1) return false;
  return tag <= letzterTagImMonat(jahr, monat);
}

/** Datum als `TT.MM.JJJJ` (Anzeige und Export). */
export function zeigeDatum(datum: string): string {
  const [j, m, t] = teile(datum);
  return `${String(t).padStart(2, '0')}.${String(m).padStart(2, '0')}.${j}`;
}

/** Letzter Tag eines Monats (`monat` 1–12). */
export function letzterTagImMonat(jahr: number, monat: number): number {
  return new Date(Date.UTC(jahr, monat, 0)).getUTCDate();
}
