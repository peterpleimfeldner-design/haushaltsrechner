/**
 * Zeilen ↔ Objekte, Formelschutz, Normalisierung beim Lesen, `rev`-Zähler und Startwerte (Teil 1, 1.1 und 1.2).
 * Welle 1, Agent 1E. Reine Logik über die Schnittstelle `Tabellen`; kennt keine Apps-Script-Globals.
 *
 * Arbeitsteilung beim Formelschutz: Der Adapter in `gas/` schützt jeden Text direkt vor `setValues`
 * (mit `schuetzeZeile`), `liesBlatt` entfernt den Schutz beim Lesen wieder. Aktionen schreiben ihre
 * Zeilen deshalb ungeschützt über `Umgebung.tabellen`.
 */
import { heuteWien } from '@haushalt/shared/datum';
import type { Eintrag, Filter } from '@haushalt/shared/typen';
import {
  EINSTELLUNGEN_STANDARD,
  PERSONEN,
  START_KATEGORIEN,
  START_ZAHLUNGSARTEN,
  ZAHLUNGSART_KONTO,
} from '@haushalt/shared/typen';
import { AktionsFehler, META, SPALTEN, type BlattName, type Tabellen, type Zeile, type Zellwert } from './umgebung';

// ───────────────────────── Art der Spalten ─────────────────────────

export type SpaltenArt = 'text' | 'zahl' | 'wahr';

const ZAHL_SPALTEN = new Set([
  'teil_a', 'teil_b', 'version', 'rev', 'reihenfolge', 'anzahl', 'intervall_monate', 'tag_im_monat',
  'prompt_tokens', 'antwort_tokens', 'gesamt_tokens', 'dauer_ms',
]);
const WAHR_SPALTEN = new Set(['kein_duplikat', 'geloescht', 'aktiv', 'vorschlagen', 'abgeschlossen', 'team']);
const ZEITPUNKT_SPALTEN = new Set(['erfasst_am', 'geaendert_am', 'abgeschlossen_am', 'zeit']);

/** Ganzzahl (`*_cent` und Zähler), Wahrheitswert oder Text. Alle Textspalten bekommen im Sheet das Format `@`. */
export function spaltenArt(spalte: string): SpaltenArt {
  if (spalte.endsWith('_cent') || ZAHL_SPALTEN.has(spalte)) return 'zahl';
  if (WAHR_SPALTEN.has(spalte)) return 'wahr';
  return 'text';
}

// ───────────────────────── Formelschutz ─────────────────────────

/** Zeichen, mit denen Sheets einen Text als Formel oder Zahl deuten würde, dazu der Apostroph selbst. */
const GEFAEHRLICH = /^[=+\-@']/;

/** Text mit `=`, `+`, `-`, `@` (oder `'`) am Anfang bekommt ein `'` vorangestellt. */
export function schuetzeText(text: string): string {
  return GEFAEHRLICH.test(text) ? `'${text}` : text;
}

/** Wendet `schuetzeText` auf alle Textwerte einer Zeile an. */
export function schuetzeZeile(zeile: Zeile): Zeile {
  const neu: Zeile = {};
  for (const [k, v] of Object.entries(zeile)) neu[k] = typeof v === 'string' ? schuetzeText(v) : v;
  return neu;
}

/** Entfernt einen Formelschutz, falls Sheets ihn nicht schon selbst entfernt hat. */
function entferneSchutz(text: string): string {
  return text.length > 1 && text[0] === "'" && GEFAEHRLICH.test(text.slice(1)) ? text.slice(1) : text;
}

// ───────────────────────── Lesen ─────────────────────────

function zeitpunktText(d: Date): string {
  return d.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/**
 * Normalisiert einen rohen Zellwert nach der Art der Spalte: Formelschutz weg, `Date` als Text
 * (Kalendertag in Wien, Zeitpunkt in UTC, Monat), Ganzzahlen geprüft, Wahrheitswerte als `boolean`.
 * Eine leere `zahlungsart_id` wird `konto` (alter Stand, s29). Wirft bei Kommazahlen in Zahlspalten.
 */
export function leseZelle(wert: Zellwert, spalte: string): Zellwert {
  const art = spaltenArt(spalte);
  if (art === 'zahl') {
    if (wert === null || wert === '') return 0;
    const zahl = typeof wert === 'number' ? wert : Number(String(wert).trim());
    const gerundet = Math.round(zahl);
    if (!Number.isFinite(zahl) || Math.abs(zahl - gerundet) > 1e-6) {
      throw new Error(`Spalte ${spalte}: ${JSON.stringify(wert)} ist keine ganze Zahl`);
    }
    return gerundet;
  }
  if (art === 'wahr') {
    if (wert === true || wert === false) return wert;
    const text = String(wert ?? '').trim().toUpperCase();
    if (text === 'TRUE') return true;
    if (text === 'FALSE' || text === '') return false;
    throw new Error(`Spalte ${spalte}: ${JSON.stringify(wert)} ist kein Wahrheitswert`);
  }
  let text: string;
  if (wert instanceof Date) {
    if (ZEITPUNKT_SPALTEN.has(spalte)) text = zeitpunktText(wert);
    else if (spalte === 'ab_monat') text = heuteWien(wert).slice(0, 7);
    else text = heuteWien(wert);
  } else if (wert === null) {
    text = '';
  } else {
    text = typeof wert === 'string' ? entferneSchutz(wert) : String(wert);
  }
  if (spalte === 'zahlungsart_id' && text === '') return ZAHLUNGSART_KONTO;
  return text;
}

/** Liest ein Blatt mit Normalisierung. Ein Fehler nennt Blatt, Zeile (ab 1, ohne Kopfzeile) und Spalte. */
export function liesBlatt(tabellen: Tabellen, blatt: BlattName): Zeile[] {
  return tabellen.lies(blatt).map((roh, i) => {
    const zeile: Zeile = {};
    for (const [spalte, wert] of Object.entries(roh)) {
      try {
        zeile[spalte] = leseZelle(wert, spalte);
      } catch (f) {
        throw new AktionsFehler('SERVER', `Blatt ${blatt}, Zeile ${i + 1}: ${(f as Error).message}.`);
      }
    }
    return zeile;
  });
}

// ───────────────────────── rev ─────────────────────────

function metaZeile(tabellen: Tabellen, schluessel: string): { nr: number; wert: string } | null {
  const zeilen = liesBlatt(tabellen, 'Meta');
  const i = zeilen.findIndex((z) => z.schluessel === schluessel);
  return i < 0 ? null : { nr: i + 1, wert: String(zeilen[i]!.wert) };
}

/** Aktueller Wert von `Meta.rev` (0, wenn es ihn noch nicht gibt). */
export function aktuelleRev(tabellen: Tabellen): number {
  const z = metaZeile(tabellen, META.rev);
  const rev = z ? Number(z.wert || 0) : 0;
  if (!Number.isInteger(rev) || rev < 0) throw new AktionsFehler('SERVER', `Meta.rev ist ungültig: ${z?.wert}`);
  return rev;
}

/** Erhöht `Meta.rev` um 1 und liefert den neuen Wert. Nur unter der Sperre aufrufen, einmal je Schreibaktion. */
export function naechsteRev(tabellen: Tabellen): number {
  const neu = aktuelleRev(tabellen) + 1;
  const z = metaZeile(tabellen, META.rev);
  if (z) tabellen.schreibe('Meta', z.nr, { schluessel: META.rev, wert: neu });
  else tabellen.haengeAn('Meta', [{ schluessel: META.rev, wert: neu }]);
  return neu;
}

// ───────────────────────── Einträge ─────────────────────────

/** Normalisierte Zeile (aus `liesBlatt`) → Eintrag mit `letzte_op_id`. */
export function zeileZuEintrag(zeile: Zeile): Eintrag & { letzte_op_id: string } {
  const objekt: Record<string, unknown> = {};
  for (const spalte of SPALTEN['Einträge']) objekt[spalte] = leseZelle(zeile[spalte] ?? null, spalte);
  return objekt as unknown as Eintrag & { letzte_op_id: string };
}

/** Eintrag → Zeile mit genau den Spalten des Blatts `Einträge` (ungeschützt, siehe Kopf der Datei). */
export function eintragZuZeile(eintrag: Eintrag & { letzte_op_id: string }): Zeile {
  const quelle = eintrag as unknown as Record<string, Zellwert | undefined>;
  const zeile: Zeile = {};
  for (const spalte of SPALTEN['Einträge']) zeile[spalte] = quelle[spalte] ?? null;
  return zeile;
}

// ───────────────────────── Startwerte ─────────────────────────

function filter(teil: Partial<Filter>): string {
  const leer: Filter = {
    zeitraum: { art: 'relativ', was: 'dieses_jahr' }, kategorien: [], bezahlt_von: null, zahlungsarten: [],
    haendler: [], anlaesse: [], text: '', status: 'alle', betrag_von_cent: null, betrag_bis_cent: null,
    erfasst_von: null, nur_mit_foto: false, geloeschte_zeigen: false,
  };
  return JSON.stringify({ ...leer, ...teil });
}

/** Startfilter (Teil 1, 1.2, Blatt `Filter`). */
export const START_FILTER: readonly { id: string; name: string; definition: string; ansicht: string }[] = [
  { id: 'f-monat', name: 'Dieser Monat', definition: filter({ zeitraum: { art: 'relativ', was: 'dieser_monat' } }), ansicht: 'ueberblick' },
  { id: 'f-lebensmittel-jahr', name: 'Lebensmittel dieses Jahr', definition: filter({ kategorien: ['lebensmittel'] }), ansicht: 'verlauf' },
  { id: 'f-pluxee-jahr', name: 'Mit Pluxee bezahlt, dieses Jahr', definition: filter({ zahlungsarten: ['pluxee'] }), ansicht: 'liste' },
];

/**
 * Legt fehlende Startzeilen an (wiederholbar, überschreibt nichts): Kategorien, Zahlungsarten, Startfilter,
 * zwei Prüfstand-Zeilen, Einstellungen mit Standardwerten und die Meta-Zeilen. Neue Zeilen teilen sich eine `rev`.
 */
export function ergaenzeStartwerte(tabellen: Tabellen, jetzt_text: string): void {
  const fehlend = (blatt: BlattName, schluessel: string, werte: readonly string[]): string[] => {
    const da = new Set(liesBlatt(tabellen, blatt).map((z) => String(z[schluessel])));
    return werte.filter((w) => !da.has(w));
  };
  const kat = fehlend('Kategorien', 'id', START_KATEGORIEN.map((k) => k.id));
  const zah = fehlend('Zahlungsarten', 'id', START_ZAHLUNGSARTEN.map((z) => z.id));
  const fil = fehlend('Filter', 'id', START_FILTER.map((f) => f.id));
  const pru = fehlend('Prüfstand', 'person', PERSONEN);
  const ein = fehlend('Einstellungen', 'schluessel', Object.keys(EINSTELLUNGEN_STANDARD));

  if (kat.length + zah.length + fil.length + pru.length + ein.length > 0) {
    const rev = naechsteRev(tabellen);
    const liste = (
      blatt: 'Kategorien' | 'Zahlungsarten',
      start: readonly { id: string; name: string; symbol: string }[],
      ids: string[],
    ): void => {
      const zeilen = start
        .map((s, i) => ({ ...s, reihenfolge: i + 1, aktiv: true, geaendert_am: jetzt_text, rev }))
        .filter((s) => ids.includes(s.id));
      if (zeilen.length > 0) tabellen.haengeAn(blatt, zeilen);
    };
    liste('Kategorien', START_KATEGORIEN, kat);
    liste('Zahlungsarten', START_ZAHLUNGSARTEN, zah);
    const filterZeilen = START_FILTER.map((f, i) => ({
      ...f, reihenfolge: i + 1, geloescht: false, geaendert_von: 'A', geaendert_am: jetzt_text, rev, letzte_op_id: '',
    })).filter((f) => fil.includes(f.id));
    if (filterZeilen.length > 0) tabellen.haengeAn('Filter', filterZeilen);
    if (pru.length > 0) {
      tabellen.haengeAn('Prüfstand', pru.map((p) => ({ person: p, geprueft_bis: '', geaendert_von: '', geaendert_am: '', rev })));
    }
    if (ein.length > 0) {
      const std = EINSTELLUNGEN_STANDARD as Record<string, string>;
      tabellen.haengeAn('Einstellungen', ein.map((s) => ({ schluessel: s, wert: std[s]!, geaendert_von: 'A', geaendert_am: jetzt_text, rev })));
    }
  }
  const meta = fehlend('Meta', 'schluessel', [META.schema_version, META.rev, META.wiederkehrend_lauf]);
  const metaWerte: Record<string, string> = { [META.schema_version]: '1', [META.rev]: '0', [META.wiederkehrend_lauf]: '' };
  if (meta.length > 0) tabellen.haengeAn('Meta', meta.map((s) => ({ schluessel: s, wert: metaWerte[s]! })));
}
