/** Filter-Engine und Zeiträume (Teil 2, 2.10.1 und 2.10.2). Welle 1, Agent 1H. */
import { istGueltigesDatum, letzterTagImMonat, plusTage, tageZwischen, zeigeDatum } from './datum';
import { leseBetrag, zeigeBetrag } from './geld';
import type { Datum, Eintrag, Filter, Kategorie, Namen, Person, RelativerZeitraum, Zahlungsart, Zeitraum, ZeitraumWahl } from './typen';

export type { Filter, Zeitraum, ZeitraumWahl, RelativerZeitraum } from './typen';

export type Schritt = 'monat' | 'quartal' | 'jahr';

export interface ZeitSchritt {
  /** `"2026-11"`, `"2026-Q4"` oder `"2026"`. */
  schluessel: string;
  von: Datum;
  bis: Datum;
}

// ───────────────────────── Hilfen für Kalendertage ─────────────────────────

const zwei = (n: number): string => String(n).padStart(2, '0');

function tag(jahr: number, monat: number, t: number): Datum {
  return `${String(jahr).padStart(4, '0')}-${zwei(monat)}-${zwei(t)}`;
}

function zerlege(datum: Datum): [number, number, number] {
  return [Number(datum.slice(0, 4)), Number(datum.slice(5, 7)), Number(datum.slice(8, 10))];
}

/** Monatsnummer seit Jahr 0 (für Verschieben und Zählen von Monaten). */
function monatsIndex(jahr: number, monat: number): number {
  return jahr * 12 + (monat - 1);
}

function ausIndex(index: number): [number, number] {
  return [Math.floor(index / 12), (index % 12) + 1];
}

function monatsErster(index: number): Datum {
  const [j, m] = ausIndex(index);
  return tag(j, m, 1);
}

function monatsLetzter(index: number): Datum {
  const [j, m] = ausIndex(index);
  return tag(j, m, letzterTagImMonat(j, m));
}

function istMonatsletzter(datum: Datum): boolean {
  const [j, m, t] = zerlege(datum);
  return t === letzterTagImMonat(j, m);
}

/** Verschiebt ein Datum um `n` Monate; der Tag bleibt, höchstens der Monatsletzte. */
function plusMonate(datum: Datum, n: number): Datum {
  const [j, m, t] = zerlege(datum);
  const [nj, nm] = ausIndex(monatsIndex(j, m) + n);
  return tag(nj, nm, Math.min(t, letzterTagImMonat(nj, nm)));
}

/** Zahl der Kalendermonate, die der Zeitraum berührt (mindestens 1). */
export function monateIm(z: Zeitraum): number {
  const [vj, vm] = zerlege(z.von);
  const [bj, bm] = zerlege(z.bis);
  return Math.max(1, monatsIndex(bj, bm) - monatsIndex(vj, vm) + 1);
}

// ───────────────────────── Zeitraum ─────────────────────────

/** `fruehestes` = frühestes Belegdatum (für `alles`), sonst heute. */
export function loeseZeitraum(wahl: ZeitraumWahl, heute: Datum, fruehestes?: Datum): Zeitraum {
  switch (wahl.art) {
    case 'monat': {
      const i = monatsIndex(wahl.jahr, wahl.monat);
      return { von: monatsErster(i), bis: monatsLetzter(i) };
    }
    case 'quartal': {
      const i = monatsIndex(wahl.jahr, (wahl.quartal - 1) * 3 + 1);
      return { von: monatsErster(i), bis: monatsLetzter(i + 2) };
    }
    case 'jahr':
      return { von: tag(wahl.jahr, 1, 1), bis: tag(wahl.jahr, 12, 31) };
    case 'bereich':
      return wahl.von <= wahl.bis ? { von: wahl.von, bis: wahl.bis } : { von: wahl.bis, bis: wahl.von };
    case 'relativ':
      return loeseRelativ(wahl.was, heute, fruehestes);
  }
}

function loeseRelativ(was: RelativerZeitraum, heute: Datum, fruehestes?: Datum): Zeitraum {
  const [j, m] = zerlege(heute);
  const dieser = monatsIndex(j, m);
  const quartalsBeginn = monatsIndex(j, Math.floor((m - 1) / 3) * 3 + 1);
  switch (was) {
    case 'dieser_monat':
      return { von: monatsErster(dieser), bis: heute };
    case 'letzter_monat':
      return { von: monatsErster(dieser - 1), bis: monatsLetzter(dieser - 1) };
    case 'dieses_quartal':
      return { von: monatsErster(quartalsBeginn), bis: heute };
    case 'letztes_quartal':
      return { von: monatsErster(quartalsBeginn - 3), bis: monatsLetzter(quartalsBeginn - 1) };
    case 'dieses_jahr':
      return { von: tag(j, 1, 1), bis: heute };
    case 'letztes_jahr':
      return { von: tag(j - 1, 1, 1), bis: tag(j - 1, 12, 31) };
    case 'letzte_3_monate':
      return { von: monatsErster(dieser - 3), bis: monatsLetzter(dieser - 1) };
    case 'letzte_12_monate':
      return { von: monatsErster(dieser - 12), bis: monatsLetzter(dieser - 1) };
    case 'alles': {
      const von = fruehestes && fruehestes < heute ? fruehestes : heute;
      return { von, bis: heute };
    }
  }
}

/** Der gleich lange Zeitraum unmittelbar davor. */
export function vorperiode(z: Zeitraum): Zeitraum {
  if (z.von.endsWith('-01')) {
    const m = monateIm(z);
    const von = plusMonate(z.von, -m);
    if (istMonatsletzter(z.bis)) {
      const [bj, bm] = zerlege(z.bis);
      return { von, bis: monatsLetzter(monatsIndex(bj, bm) - m) };
    }
    return { von, bis: plusMonate(z.bis, -m) };
  }
  const n = tageZwischen(z.von, z.bis) + 1;
  return { von: plusTage(z.von, -n), bis: plusTage(z.von, -1) };
}

function einJahrFrueher(datum: Datum): Datum {
  const [j, m, t] = zerlege(datum);
  return tag(j - 1, m, Math.min(t, letzterTagImMonat(j - 1, m)));
}

/** Derselbe Zeitraum ein Jahr früher; 29.02. wird 28.02. */
export function vorjahr(z: Zeitraum): Zeitraum {
  return { von: einJahrFrueher(z.von), bis: einJahrFrueher(z.bis) };
}

const MONATE_JE_SCHRITT: Record<Schritt, number> = { monat: 1, quartal: 3, jahr: 12 };

function schluesselFuer(index: number, schritt: Schritt): string {
  const [j, m] = ausIndex(index);
  if (schritt === 'monat') return `${j}-${zwei(m)}`;
  if (schritt === 'quartal') return `${j}-Q${Math.floor((m - 1) / 3) + 1}`;
  return String(j);
}

/** Teilt den Zeitraum in Schritte; Ränder beschnitten, leere Schritte erscheinen. */
export function schritte(z: Zeitraum, schritt: Schritt): ZeitSchritt[] {
  const laenge = MONATE_JE_SCHRITT[schritt];
  const [vj, vm] = zerlege(z.von);
  const [bj, bm] = zerlege(z.bis);
  const ende = monatsIndex(bj, bm);
  // Erster Monat des Schritts, in dem `von` liegt.
  let start = monatsIndex(vj, vm);
  start -= start % laenge;
  const ergebnis: ZeitSchritt[] = [];
  for (let i = start; i <= ende; i += laenge) {
    const von = monatsErster(i);
    const bis = monatsLetzter(i + laenge - 1);
    ergebnis.push({
      schluessel: schluesselFuer(i, schritt),
      von: von < z.von ? z.von : von,
      bis: bis > z.bis ? z.bis : bis,
    });
  }
  return ergebnis;
}

// ───────────────────────── Filter ─────────────────────────

/**
 * Wie `normalisiere` aus `vorschlaege.ts` (Teil 2, 2.7): Rand weg, Leerzeichen zusammenfassen,
 * klein, Akzente und Umlaute auf den Grundbuchstaben, ß → ss.
 * Eigene Fassung, weil `vorschlaege.ts` in Welle 1 parallel entsteht (Agent 1G);
 * die Koordination kann sie nach dem Zusammenführen durch den Import ersetzen.
 */
export function normalisiereText(text: string): string {
  return text
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

export function leererFilter(zeitraum: ZeitraumWahl): Filter {
  return {
    zeitraum,
    kategorien: [],
    bezahlt_von: null,
    zahlungsarten: [],
    haendler: [],
    anlaesse: [],
    text: '',
    status: 'alle',
    betrag_von_cent: null,
    betrag_bis_cent: null,
    erfasst_von: null,
    nur_mit_foto: false,
    geloeschte_zeigen: false,
  };
}

/** Frühestes Datum der Einträge, die in die Grundmenge kommen können (für `alles`). */
export function fruehestesDatum(eintraege: readonly Eintrag[], mitGeloeschten = false): Datum | undefined {
  let frueh: Datum | undefined;
  for (const e of eintraege) {
    if (e.geloescht && !mitGeloeschten) continue;
    if (frueh === undefined || e.datum < frueh) frueh = e.datum;
  }
  return frueh;
}

/** Eine Prüffunktion für alle Kriterien außer Zeitraum und Gelöscht. */
function kriterienPruefung(filter: Filter): (e: Eintrag) => boolean {
  const kategorien = filter.kategorien.length > 0 ? new Set(filter.kategorien) : null;
  const zahlungsarten = filter.zahlungsarten.length > 0 ? new Set(filter.zahlungsarten) : null;
  const haendler = filter.haendler.length > 0 ? new Set(filter.haendler.map(normalisiereText)) : null;
  const anlaesse = filter.anlaesse.length > 0 ? new Set(filter.anlaesse.map(normalisiereText)) : null;
  const woerter = normalisiereText(filter.text)
    .split(' ')
    .filter((w) => w !== '')
    .map((w) => ({ wort: w, betrag: leseBetrag(w) }));
  const { bezahlt_von, status, betrag_von_cent, betrag_bis_cent, erfasst_von, nur_mit_foto } = filter;

  return (e) => {
    if (kategorien && !kategorien.has(e.kategorie_id)) return false;
    if (bezahlt_von !== null && e.bezahlt_von !== bezahlt_von) return false;
    if (zahlungsarten && !zahlungsarten.has(e.zahlungsart_id)) return false;
    if (haendler && !haendler.has(normalisiereText(e.haendler))) return false;
    if (anlaesse && !anlaesse.has(normalisiereText(e.anlass))) return false;
    if (status === 'offen' && e.abrechnung_id !== '') return false;
    if (status === 'abgerechnet' && e.abrechnung_id === '') return false;
    const betrag = Math.abs(e.betrag_cent);
    if (betrag_von_cent !== null && betrag < betrag_von_cent) return false;
    if (betrag_bis_cent !== null && betrag > betrag_bis_cent) return false;
    if (erfasst_von !== null && e.erfasst_von !== erfasst_von) return false;
    if (nur_mit_foto && e.beleg_datei_id === '') return false;
    if (woerter.length > 0) {
      const text = normalisiereText(`${e.notiz} ${e.haendler} ${e.anlass}`);
      for (const { wort, betrag: wortBetrag } of woerter) {
        if (!text.includes(wort) && wortBetrag !== betrag) return false;
      }
    }
    return true;
  };
}

/** Wählt Einträge aus; Reihenfolge bleibt; `zeitraum` ersetzt den Zeitraum des Filters. */
export function wendeFilterAn(eintraege: readonly Eintrag[], filter: Filter, heute: Datum, zeitraum?: Zeitraum): Eintrag[] {
  const z = zeitraum ?? loeseZeitraum(filter.zeitraum, heute, fruehestesDatum(eintraege, filter.geloeschte_zeigen));
  const passt = kriterienPruefung(filter);
  return eintraege.filter(
    (e) => (filter.geloeschte_zeigen || !e.geloescht) && e.datum >= z.von && e.datum <= z.bis && passt(e),
  );
}

/** Nur der Zeitraum ist gesetzt. */
export function istLeer(filter: Filter): boolean {
  return (
    filter.kategorien.length === 0 &&
    filter.bezahlt_von === null &&
    filter.zahlungsarten.length === 0 &&
    filter.haendler.length === 0 &&
    filter.anlaesse.length === 0 &&
    filter.text.trim() === '' &&
    filter.status === 'alle' &&
    filter.betrag_von_cent === null &&
    filter.betrag_bis_cent === null &&
    filter.erfasst_von === null &&
    !filter.nur_mit_foto &&
    !filter.geloeschte_zeigen
  );
}

// ───────────────────────── Gespeicherte Filter lesen ─────────────────────────

const RELATIVE: readonly RelativerZeitraum[] = [
  'dieser_monat',
  'letzter_monat',
  'dieses_quartal',
  'letztes_quartal',
  'dieses_jahr',
  'letztes_jahr',
  'letzte_3_monate',
  'letzte_12_monate',
  'alles',
];

function istObjekt(wert: unknown): wert is Record<string, unknown> {
  return typeof wert === 'object' && wert !== null && !Array.isArray(wert);
}

const istJahr = (w: unknown): w is number => Number.isInteger(w) && (w as number) >= 1 && (w as number) <= 9999;
const istGanzIn = (w: unknown, min: number, max: number): w is number => Number.isInteger(w) && (w as number) >= min && (w as number) <= max;
const istPerson = (w: unknown): w is Person => w === 'A' || w === 'B';
const istTextListe = (w: unknown): w is string[] => Array.isArray(w) && w.every((x) => typeof x === 'string');
const istCent = (w: unknown): w is number => Number.isSafeInteger(w) && (w as number) >= 0;

function pruefeZeitraum(wert: unknown): ZeitraumWahl | null {
  if (!istObjekt(wert)) return null;
  switch (wert.art) {
    case 'monat':
      return istJahr(wert.jahr) && istGanzIn(wert.monat, 1, 12) ? { art: 'monat', jahr: wert.jahr, monat: wert.monat } : null;
    case 'quartal':
      return istJahr(wert.jahr) && istGanzIn(wert.quartal, 1, 4)
        ? { art: 'quartal', jahr: wert.jahr, quartal: wert.quartal as 1 | 2 | 3 | 4 }
        : null;
    case 'jahr':
      return istJahr(wert.jahr) ? { art: 'jahr', jahr: wert.jahr } : null;
    case 'bereich':
      return typeof wert.von === 'string' && typeof wert.bis === 'string' && istGueltigesDatum(wert.von) && istGueltigesDatum(wert.bis)
        ? { art: 'bereich', von: wert.von, bis: wert.bis }
        : null;
    case 'relativ':
      return RELATIVE.includes(wert.was as RelativerZeitraum) ? { art: 'relativ', was: wert.was as RelativerZeitraum } : null;
    default:
      return null;
  }
}

/** Liest ein beliebiges JSON-Objekt als Filter; `null`, wenn der Zeitraum unlesbar ist. */
export function pruefeFilter(wert: unknown): Filter | null {
  if (!istObjekt(wert)) return null;
  const zeitraum = pruefeZeitraum(wert.zeitraum);
  if (!zeitraum) return null;
  const f = leererFilter(zeitraum);
  if (istTextListe(wert.kategorien)) f.kategorien = [...wert.kategorien];
  if (istPerson(wert.bezahlt_von)) f.bezahlt_von = wert.bezahlt_von;
  if (istTextListe(wert.zahlungsarten)) f.zahlungsarten = [...wert.zahlungsarten];
  if (istTextListe(wert.haendler)) f.haendler = [...wert.haendler];
  if (istTextListe(wert.anlaesse)) f.anlaesse = [...wert.anlaesse];
  if (typeof wert.text === 'string') f.text = wert.text;
  if (wert.status === 'alle' || wert.status === 'offen' || wert.status === 'abgerechnet') f.status = wert.status;
  if (istCent(wert.betrag_von_cent)) f.betrag_von_cent = wert.betrag_von_cent;
  if (istCent(wert.betrag_bis_cent)) f.betrag_bis_cent = wert.betrag_bis_cent;
  if (istPerson(wert.erfasst_von)) f.erfasst_von = wert.erfasst_von;
  if (typeof wert.nur_mit_foto === 'boolean') f.nur_mit_foto = wert.nur_mit_foto;
  if (typeof wert.geloeschte_zeigen === 'boolean') f.geloeschte_zeigen = wert.geloeschte_zeigen;
  return f;
}

// ───────────────────────── Beschreibung ─────────────────────────

function beschreibeZeitraum(z: Zeitraum): string {
  if (z.von === z.bis) return zeigeDatum(z.von);
  const von = zeigeDatum(z.von);
  const bis = zeigeDatum(z.bis);
  return z.von.slice(0, 4) === z.bis.slice(0, 4) ? `${von.slice(0, 6)} bis ${bis}` : `${von} bis ${bis}`;
}

/** z. B. „Lebensmittel, Pluxee, 01.01. bis 17.12.2026“. Werte einer Liste stehen mit „oder“. */
export function beschreibeFilter(
  filter: Filter,
  kategorien: readonly Kategorie[],
  zahlungsarten: readonly Zahlungsart[],
  namen: Namen,
  heute: Datum,
): string {
  const nameVon = (liste: readonly { id: string; name: string }[], id: string) => liste.find((x) => x.id === id)?.name ?? id;
  const oder = (werte: readonly string[]) => werte.join(' oder ');
  const teile: string[] = [];

  if (filter.kategorien.length > 0) teile.push(oder(filter.kategorien.map((id) => nameVon(kategorien, id))));
  if (filter.zahlungsarten.length > 0) teile.push(oder(filter.zahlungsarten.map((id) => nameVon(zahlungsarten, id))));
  if (filter.bezahlt_von !== null) teile.push(`bezahlt von ${namen[filter.bezahlt_von]}`);
  if (filter.haendler.length > 0) teile.push(oder(filter.haendler.map((h) => (h.trim() === '' ? 'ohne Händler' : h))));
  if (filter.anlaesse.length > 0) teile.push(oder(filter.anlaesse.map((a) => (a.trim() === '' ? 'ohne Anlass' : a))));
  if (filter.text.trim() !== '') teile.push(`Text „${filter.text.trim()}“`);
  if (filter.status === 'offen') teile.push('nur offene');
  if (filter.status === 'abgerechnet') teile.push('nur abgerechnete');
  const { betrag_von_cent: von, betrag_bis_cent: bis } = filter;
  if (von !== null && bis !== null) teile.push(`${zeigeBetrag(von)} bis ${zeigeBetrag(bis)}`);
  else if (von !== null) teile.push(`ab ${zeigeBetrag(von)}`);
  else if (bis !== null) teile.push(`bis ${zeigeBetrag(bis)}`);
  if (filter.erfasst_von !== null) teile.push(`erfasst von ${namen[filter.erfasst_von]}`);
  if (filter.nur_mit_foto) teile.push('mit Foto');
  if (filter.geloeschte_zeigen) teile.push('mit gelöschten');
  if (teile.length === 0) teile.push('Alle Einträge');

  // Für „alles“ kennt die Beschreibung kein frühestes Datum, daher ein Wort statt eines Bereichs.
  const allesGewaehlt = filter.zeitraum.art === 'relativ' && filter.zeitraum.was === 'alles';
  teile.push(allesGewaehlt ? 'gesamter Zeitraum' : beschreibeZeitraum(loeseZeitraum(filter.zeitraum, heute)));
  return teile.join(', ');
}
