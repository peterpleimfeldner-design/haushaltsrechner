/** Prüfung von Eingaben (Teil 2, 2.11). Welle 1, Agent 1A. Leere Liste = gültig. */
import type { FeldFehler } from './api';
import { istGueltigesDatum, plusTage } from './datum';
import type {
  Datum,
  EintragEingabe,
  GespeicherterFilterEingabe,
  Kategorie,
  KategorieEingabe,
  VorlageEingabe,
  Zahlungsart,
  ZahlungsartEingabe,
} from './typen';
import { KATEGORIE_SONSTIGES, ZAHLUNGSART_KONTO } from './typen';

export type { FeldFehler } from './api';

export interface PruefOptionen {
  /** `true` beim Neuanlegen: inaktive Kategorien und abgeschaltete Zahlungsarten sind dann nicht erlaubt. */
  neu: boolean;
}

// ───────────────────────── Grenzen (Teil 1 und Teil 2, 2.11) ─────────────────────────

const HOECHSTBETRAG = 9_999_999;
const HOECHSTTEIL = 10_000;
const FRUEHESTES_DATUM = '2000-01-01';
const LAENGE_HAENDLER = 80;
const LAENGE_NOTIZ = 200;
const LAENGE_ANLASS = 40;
const LAENGE_NAME_STAMM = 30;
const LAENGE_NAME_FILTER = 40;
const LAENGE_DEFINITION = 2000;
const INTERVALLE: readonly number[] = [1, 2, 3, 6, 12];
const RELATIVE_ZEITRAEUME: readonly string[] = [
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

/** Zeichen zählen wie ein Mensch (Umlaute und Zeichen außerhalb der Grundebene als eines). */
const laenge = (text: string): number => Array.from(text).length;
const hatZeilenumbruch = (text: string): boolean => /[\r\n\u2028\u2029]/.test(text);
const istText = (x: unknown): x is string => typeof x === 'string';

/** Einzeiliger Text bis `hoechstens` Zeichen (Händler, Anlass). */
function einzeilig(text: unknown, hoechstens: number): boolean {
  return istText(text) && laenge(text) <= hoechstens && !hatZeilenumbruch(text);
}

/** Gemeinsame Felder von Eintrag und Vorlage: Betrag, Kategorie, Zahler, Teilung, Zahlungsart, Händler, Notiz. */
interface Gemeinsam {
  betrag_cent: number;
  kategorie_id: string;
  bezahlt_von: string;
  teil_art: string;
  teil_a: number;
  teil_b: number;
  zahlungsart_id?: string | undefined;
  haendler: string;
  notiz: string;
}

function pruefeGemeinsam(
  e: Gemeinsam,
  kategorien: readonly Kategorie[],
  zahlungsarten: readonly Zahlungsart[],
  neu: boolean,
  nurPositiv: boolean,
  fehler: FeldFehler[],
): void {
  // Betrag
  const betragGanz = Number.isInteger(e.betrag_cent) && e.betrag_cent !== 0 && (!nurPositiv || e.betrag_cent > 0);
  if (!betragGanz) fehler.push({ feld: 'betrag_cent', grund: 'kein_betrag' });
  else if (Math.abs(e.betrag_cent) > HOECHSTBETRAG) fehler.push({ feld: 'betrag_cent', grund: 'zu_gross' });
  const betragGueltig = betragGanz && Math.abs(e.betrag_cent) <= HOECHSTBETRAG;

  // Kategorie: inaktive nur bei bestehenden Einträgen
  const kategorie = kategorien.find((k) => k.id === e.kategorie_id);
  if (!kategorie || (neu && !kategorie.aktiv)) fehler.push({ feld: 'kategorie_id', grund: 'unbekannt' });

  // Wer hat bezahlt
  if (e.bezahlt_von !== 'A' && e.bezahlt_von !== 'B') fehler.push({ feld: 'bezahlt_von', grund: 'ungueltig' });

  // Teilung
  if (e.teil_art === 'V') {
    const teil = (t: number) => Number.isInteger(t) && t >= 0 && t <= HOECHSTTEIL;
    if (!teil(e.teil_a) || !teil(e.teil_b) || e.teil_a + e.teil_b < 1) fehler.push({ feld: 'teilung', grund: 'teilung' });
  } else if (e.teil_art === 'B') {
    const teil = (t: number) => Number.isInteger(t) && t >= 0;
    // Ohne gültigen Betrag lässt sich die Summe nicht prüfen; der Fehler steht dann schon beim Betrag.
    if (!teil(e.teil_a) || !teil(e.teil_b) || (betragGueltig && e.teil_a + e.teil_b !== Math.abs(e.betrag_cent))) {
      fehler.push({ feld: 'teilung', grund: 'teilung_summe' });
    }
  } else {
    fehler.push({ feld: 'teil_art', grund: 'ungueltig' });
  }

  // Zahlungsart: leer oder fehlend = konto; abgeschaltete nur bei bestehenden Einträgen
  const zahlungsartId = e.zahlungsart_id === undefined || e.zahlungsart_id === '' ? ZAHLUNGSART_KONTO : e.zahlungsart_id;
  const zahlungsart = zahlungsarten.find((z) => z.id === zahlungsartId);
  const kontoFehltInListe = zahlungsartId === ZAHLUNGSART_KONTO && !zahlungsart;
  if (!kontoFehltInListe && (!zahlungsart || (neu && !zahlungsart.aktiv))) {
    fehler.push({ feld: 'zahlungsart_id', grund: 'unbekannt' });
  }

  // Texte
  if (!einzeilig(e.haendler, LAENGE_HAENDLER)) fehler.push({ feld: 'haendler', grund: 'zu_lang' });
  if (!istText(e.notiz) || laenge(e.notiz) > LAENGE_NOTIZ) fehler.push({ feld: 'notiz', grund: 'zu_lang' });
}

/**
 * Prüft einen Eintrag (Teil 2, 2.11). `opt.neu = true` beim Neuanlegen; ohne Angabe gilt der
 * Eintrag als bestehend (inaktive Kategorie und abgeschaltete Zahlungsart erlaubt).
 */
export function pruefeEintrag(
  eintrag: EintragEingabe,
  kategorien: readonly Kategorie[],
  zahlungsarten: readonly Zahlungsart[],
  heute: Datum,
  opt?: PruefOptionen,
): FeldFehler[] {
  const fehler: FeldFehler[] = [];
  if (!istText(eintrag.datum) || !istGueltigesDatum(eintrag.datum)) fehler.push({ feld: 'datum', grund: 'kein_datum' });
  else if (eintrag.datum > plusTage(heute, 1)) fehler.push({ feld: 'datum', grund: 'zukunft' });
  else if (eintrag.datum < FRUEHESTES_DATUM) fehler.push({ feld: 'datum', grund: 'zu_alt' });

  pruefeGemeinsam(eintrag, kategorien, zahlungsarten, opt?.neu ?? false, false, fehler);

  if (!einzeilig(eintrag.anlass, LAENGE_ANLASS)) fehler.push({ feld: 'anlass', grund: 'zu_lang' });
  return fehler;
}

/** Prüft eine Vorlage für wiederkehrende Ausgaben; Zahlungsart wie bei `pruefeEintrag` (bestehend). */
export function pruefeVorlage(
  vorlage: VorlageEingabe,
  kategorien: readonly Kategorie[],
  zahlungsarten: readonly Zahlungsart[],
): FeldFehler[] {
  const fehler: FeldFehler[] = [];
  pruefeGemeinsam(vorlage, kategorien, zahlungsarten, false, true, fehler);
  if (!INTERVALLE.includes(vorlage.intervall_monate)) fehler.push({ feld: 'intervall_monate', grund: 'ungueltig' });
  const tag = vorlage.tag_im_monat;
  if (!Number.isInteger(tag) || tag < 1 || tag > 31) fehler.push({ feld: 'tag_im_monat', grund: 'ungueltig' });
  const startGueltig = istText(vorlage.start_datum) && istGueltigesDatum(vorlage.start_datum);
  if (!startGueltig) fehler.push({ feld: 'start_datum', grund: 'kein_datum' });
  if (vorlage.ende_datum !== '') {
    if (!istText(vorlage.ende_datum) || !istGueltigesDatum(vorlage.ende_datum)) {
      fehler.push({ feld: 'ende_datum', grund: 'kein_datum' });
    } else if (startGueltig && vorlage.ende_datum < vorlage.start_datum) {
      fehler.push({ feld: 'ende_datum', grund: 'vor_start' });
    }
  }
  return fehler;
}

/** Gemeinsame Regeln für Kategorien und Zahlungsarten: Name 1–30 Zeichen, eindeutig unter den aktiven. */
function pruefeStammeintrag(
  eintrag: { id: string; name: string; aktiv: boolean },
  alle: readonly { id: string; name: string; aktiv: boolean }[],
  bleibtAktiv: string,
): FeldFehler[] {
  const fehler: FeldFehler[] = [];
  const name = istText(eintrag.name) ? eintrag.name.trim() : '';
  if (name === '') fehler.push({ feld: 'name', grund: 'leer' });
  else if (laenge(name) > LAENGE_NAME_STAMM) fehler.push({ feld: 'name', grund: 'zu_lang' });
  else if (eintrag.aktiv) {
    const schluessel = name.toLocaleLowerCase('de');
    const doppelt = alle.some(
      (x) => x.id !== eintrag.id && x.aktiv && istText(x.name) && x.name.trim().toLocaleLowerCase('de') === schluessel,
    );
    if (doppelt) fehler.push({ feld: 'name', grund: 'doppelt' });
  }
  if (eintrag.id === bleibtAktiv && !eintrag.aktiv) fehler.push({ feld: 'aktiv', grund: `${bleibtAktiv}_bleibt_aktiv` });
  return fehler;
}

/** Kategorie: Name 1–30 Zeichen, eindeutig unter den aktiven (ohne Groß/Klein); `sonstiges` bleibt aktiv. */
export function pruefeKategorie(kategorie: KategorieEingabe, alle: readonly KategorieEingabe[]): FeldFehler[] {
  return pruefeStammeintrag(kategorie, alle, KATEGORIE_SONSTIGES);
}

/** Zahlungsart: Name 1–30 Zeichen, eindeutig unter den aktiven (ohne Groß/Klein); `konto` bleibt aktiv. */
export function pruefeZahlungsart(zahlungsart: ZahlungsartEingabe, alle: readonly ZahlungsartEingabe[]): FeldFehler[] {
  return pruefeStammeintrag(zahlungsart, alle, ZAHLUNGSART_KONTO);
}

/**
 * Wahr, wenn `wert` eine lesbare `ZeitraumWahl` ist (Teil 2, 2.10.1).
 * Eigene Prüfung, weil `pruefeFilter` aus `filter.ts` (Agent 1H) in Welle 1 noch nicht bereitsteht.
 */
function istLesbarerZeitraum(wert: unknown): boolean {
  if (typeof wert !== 'object' || wert === null || Array.isArray(wert)) return false;
  const z = wert as Record<string, unknown>;
  const jahr = (x: unknown) => Number.isInteger(x) && (x as number) >= 1900 && (x as number) <= 9999;
  switch (z['art']) {
    case 'monat':
      return jahr(z['jahr']) && Number.isInteger(z['monat']) && (z['monat'] as number) >= 1 && (z['monat'] as number) <= 12;
    case 'quartal':
      return jahr(z['jahr']) && [1, 2, 3, 4].includes(z['quartal'] as number);
    case 'jahr':
      return jahr(z['jahr']);
    case 'bereich':
      return (
        istText(z['von']) && istText(z['bis']) && istGueltigesDatum(z['von']) && istGueltigesDatum(z['bis']) && z['von'] <= z['bis']
      );
    case 'relativ':
      return istText(z['was']) && RELATIVE_ZEITRAEUME.includes(z['was']);
    default:
      return false;
  }
}

/** Gespeicherter Filter: Name 1–40 Zeichen; `definition` ist JSON-Objekt, höchstens 2000 Zeichen, mit lesbarem Zeitraum. */
export function pruefeGespeichertenFilter(filter: GespeicherterFilterEingabe): FeldFehler[] {
  const fehler: FeldFehler[] = [];
  const name = istText(filter.name) ? filter.name.trim() : '';
  if (name === '') fehler.push({ feld: 'name', grund: 'leer' });
  else if (laenge(filter.name) > LAENGE_NAME_FILTER) fehler.push({ feld: 'name', grund: 'zu_lang' });

  const definition = filter.definition;
  if (!istText(definition) || definition.length > LAENGE_DEFINITION) {
    fehler.push({ feld: 'definition', grund: istText(definition) ? 'zu_lang' : 'kein_json' });
    return fehler;
  }
  let wert: unknown;
  try {
    wert = JSON.parse(definition);
  } catch {
    fehler.push({ feld: 'definition', grund: 'kein_json' });
    return fehler;
  }
  if (typeof wert !== 'object' || wert === null || Array.isArray(wert)) {
    fehler.push({ feld: 'definition', grund: 'kein_json' });
  } else if (!istLesbarerZeitraum((wert as Record<string, unknown>)['zeitraum'])) {
    fehler.push({ feld: 'definition', grund: 'zeitraum' });
  }
  return fehler;
}
