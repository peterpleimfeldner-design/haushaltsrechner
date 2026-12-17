/**
 * Gemeinsame Grundlage von CSV und Excel: eine Zeile je Eintrag mit lesbaren Werten
 * (Namen statt Kürzel und IDs). CSV und Excel formatieren diese Werte nur noch.
 */
import type { Bestand } from '@haushalt/shared/bestand';
import { leererFilter, wendeFilterAn } from '@haushalt/shared/filter';
import type { Datum, Eintrag, Namen, Person, Zeitraum } from '@haushalt/shared/typen';

export interface ExportZeile {
  datum: Datum;
  haendler: string;
  kategorie: string;
  betrag_cent: number;
  bezahlt_von: string;
  zahlungsart: string;
  /** „1:2“ oder „fest 50,00 / 37,50“. */
  teilung: string;
  anteil_a_cent: number;
  anteil_b_cent: number;
  anlass: string;
  notiz: string;
  /** Stichtag der Abrechnung; leer = offen. */
  abgerechnet: Datum | '';
  erfasst_von: string;
  /** Wiener Ortszeit. */
  erfasst_am: { datum: Datum; zeit: string } | null;
}

/** Spaltenköpfe von CSV und Blatt „Einträge“ (Teil 1, 1.10). */
export function spalten(namen: Namen): string[] {
  return [
    'Datum',
    'Händler',
    'Kategorie',
    'Betrag',
    'Bezahlt von',
    'Zahlungsart',
    'Teilung',
    `Anteil ${namen.A}`,
    `Anteil ${namen.B}`,
    'Anlass',
    'Notiz',
    'Abgerechnet',
    'Erfasst von',
    'Erfasst am',
  ];
}

/** Cent als Zahl mit Dezimalkomma ohne Tausenderpunkt, z. B. `-25,01`. */
export function betragText(cent: number): string {
  const betrag = Math.abs(cent);
  const text = `${Math.floor(betrag / 100)},${String(betrag % 100).padStart(2, '0')}`;
  return cent < 0 ? `-${text}` : text;
}

/** `JJJJ-MM-TT` → `TT.MM.JJJJ`. */
export function datumText(datum: Datum): string {
  return `${datum.slice(8, 10)}.${datum.slice(5, 7)}.${datum.slice(0, 4)}`;
}

const WIEN = new Intl.DateTimeFormat('de-AT', {
  timeZone: 'Europe/Vienna',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** Zeitpunkt (UTC) als Kalendertag und Uhrzeit in Wien. */
export function wienerZeit(zeitpunkt: string): { datum: Datum; zeit: string } | null {
  const d = new Date(zeitpunkt);
  if (!zeitpunkt || Number.isNaN(d.getTime())) return null;
  const teile = Object.fromEntries(WIEN.formatToParts(d).map((t) => [t.type, t.value]));
  return { datum: `${teile.year}-${teile.month}-${teile.day}`, zeit: `${teile.hour}:${teile.minute}` };
}

/**
 * Formelschutz (Teil 1, 1.1): Text, der mit `=`, `+`, `-` oder `@` beginnt, bekommt ein `'` davor.
 * Tabulator und Wagenrücklauf am Anfang gelten ebenso als gefährlich.
 */
export function schuetzeFormel(text: string): string {
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
}

function teilung(e: Eintrag): string {
  return e.teil_art === 'V' ? `${e.teil_a}:${e.teil_b}` : `fest ${betragText(e.teil_a)} / ${betragText(e.teil_b)}`;
}

/** Wandelt Einträge in Exportzeilen; Reihenfolge bleibt. */
export function exportZeilen(eintraege: readonly Eintrag[], bestand: Bestand): ExportZeile[] {
  const kategorien = new Map(bestand.kategorien.map((k) => [k.id, k.name]));
  const zahlungsarten = new Map(bestand.zahlungsarten.map((z) => [z.id, z.name]));
  const stichtage = new Map(bestand.abrechnungen.map((a) => [a.id, a.bis_datum]));
  const name = (p: Person): string => bestand.namen[p] ?? p;
  return eintraege.map((e) => ({
    datum: e.datum,
    haendler: e.haendler,
    kategorie: kategorien.get(e.kategorie_id) ?? e.kategorie_id,
    betrag_cent: e.betrag_cent,
    bezahlt_von: name(e.bezahlt_von),
    zahlungsart: zahlungsarten.get(e.zahlungsart_id) ?? e.zahlungsart_id,
    teilung: teilung(e),
    anteil_a_cent: e.anteil_a_cent,
    anteil_b_cent: e.anteil_b_cent,
    anlass: e.anlass,
    notiz: e.notiz,
    abgerechnet: e.abrechnung_id === '' ? '' : (stichtage.get(e.abrechnung_id) ?? ''),
    erfasst_von: name(e.erfasst_von),
    erfasst_am: wienerZeit(e.erfasst_am),
  }));
}

/** Grundmenge eines Zeitraums: alle nicht gelöschten Einträge, offen und abgerechnet, nach Datum. */
export function eintraegeIm(bestand: Bestand, zeitraum: Zeitraum): Eintrag[] {
  const filter = leererFilter({ art: 'bereich', von: zeitraum.von, bis: zeitraum.bis });
  return nachDatum(wendeFilterAn(bestand.eintraege, filter, zeitraum.bis, zeitraum));
}

/** Aufsteigend nach Datum, dann nach Erfassungszeit; die Eingabe bleibt unverändert. */
export function nachDatum(eintraege: readonly Eintrag[]): Eintrag[] {
  return [...eintraege].sort((a, b) =>
    a.datum === b.datum ? a.erfasst_am.localeCompare(b.erfasst_am) : a.datum.localeCompare(b.datum),
  );
}
