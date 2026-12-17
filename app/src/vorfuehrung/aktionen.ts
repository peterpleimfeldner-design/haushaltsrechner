/**
 * Schreibaktionen der Vorführung im Arbeitsspeicher (Teil 1, 1.6, 1.10 und 1.12). Welle 2, Agent 2G.
 *
 * Jede Aktion arbeitet wie die Aktion im Server: gleiche Prüfungen (`pruefeEintrag` u. a.), gleiche Rechnung
 * (`berechneAnteile`, `findeDuplikate`, `berechneAbrechnung`), gleiche Fehlercodes und Details, gleiche
 * Wiederholbarkeit über `op_id`. Fehler werden als `VorfuehrFehler` geworfen und in `quelle.ts` zum `Ergebnis`.
 */
import { berechneAbrechnung } from '@haushalt/shared/abrechnung';
import type { Anfrage, Antwort, FehlerDetails, Fehlercode, FeldFehler } from '@haushalt/shared/api';
import { berechneAnteile } from '@haushalt/shared/aufteilung';
import type { Bestand } from '@haushalt/shared/bestand';
import { istGueltigesDatum } from '@haushalt/shared/datum';
import { findeDuplikate } from '@haushalt/shared/duplikat';
import {
  AENDERBAR_NACH_ABRECHNUNG,
  BUDGET_GESAMT,
  EINSTELLUNGEN_WERTE,
  ZAHLUNGSART_KONTO,
  type Datum,
  type Eintrag,
  type EintragEingabe,
  type EinstellungSchluessel,
  type Person,
} from '@haushalt/shared/typen';
import { pruefeEintrag, pruefeGespeichertenFilter, pruefeKategorie, pruefeZahlungsart } from '@haushalt/shared/validierung';
import { normalisiere } from '@haushalt/shared/vorschlaege';

export class VorfuehrFehler extends Error {
  constructor(
    readonly code: Fehlercode,
    text: string,
    readonly details?: FehlerDetails,
  ) {
    super(text);
    this.name = 'VorfuehrFehler';
  }
}

/** Was eine Aktion zum Arbeiten bekommt. */
export interface Kontext {
  bestand: Bestand;
  person: Person;
  heute: Datum;
  jetzt_text: string;
  /** Erhöht den Zähler und liefert die neue `rev` (einmal je Schreibaktion). */
  naechsteRev(): number;
}

const ungueltig = (felder: FeldFehler[], text = 'Die Eingabe ist nicht gültig.') => new VorfuehrFehler('UNGUELTIG', text, { felder });
const istObjekt = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

function verlange(bedingung: boolean, feld: string, grund = 'ungueltig'): void {
  if (!bedingung) throw ungueltig([{ feld, grund }]);
}

// ───────────────────────── Einträge ─────────────────────────

/** Eingabe → vollständiger Eintrag; Anteile rechnet immer die gemeinsame Logik. */
function baueEintrag(e: EintragEingabe, alt: Eintrag | undefined, k: Kontext, rev: number): Eintrag {
  const anteile = berechneAnteile(e.betrag_cent, e.bezahlt_von, e.teil_art, e.teil_a, e.teil_b);
  return {
    id: e.id,
    datum: e.datum,
    betrag_cent: e.betrag_cent,
    haendler: e.haendler,
    kategorie_id: e.kategorie_id,
    bezahlt_von: e.bezahlt_von,
    teil_art: e.teil_art,
    teil_a: e.teil_a,
    teil_b: e.teil_b,
    zahlungsart_id: e.zahlungsart_id === undefined || e.zahlungsart_id === '' ? ZAHLUNGSART_KONTO : e.zahlungsart_id,
    anlass: e.anlass,
    notiz: e.notiz,
    beleg_datei_id: e.beleg_datei_id,
    quelle: e.quelle,
    kein_duplikat: e.kein_duplikat,
    anteil_a_cent: anteile.a,
    anteil_b_cent: anteile.b,
    wiederkehrend_id: alt?.wiederkehrend_id ?? '',
    korrektur_zu: alt?.korrektur_zu ?? '',
    abrechnung_id: alt?.abrechnung_id ?? '',
    geloescht: alt?.geloescht ?? false,
    erfasst_von: alt?.erfasst_von ?? k.person,
    erfasst_am: alt?.erfasst_am ?? k.jetzt_text,
    geaendert_von: k.person,
    geaendert_am: k.jetzt_text,
    version: alt ? alt.version + 1 : 1,
    rev,
  };
}

function pruefeEingabe(e: unknown, k: Kontext, neu: boolean): EintragEingabe {
  verlange(istObjekt(e), 'eintrag');
  const eingabe = e as unknown as EintragEingabe;
  const fehler = pruefeEintrag(eingabe, k.bestand.kategorien, k.bestand.zahlungsarten, k.heute, { neu });
  if (fehler.length > 0) throw ungueltig(fehler);
  return eingabe;
}

/** Felder, die sich an einem abgerechneten Eintrag nicht ändern dürfen (Reihenfolge wie im Server). */
const GESPERRTE_FELDER = (
  ['datum', 'betrag_cent', 'bezahlt_von', 'teil_art', 'teil_a', 'teil_b', 'beleg_datei_id', 'quelle', 'kein_duplikat'] as const
).filter((f) => !(AENDERBAR_NACH_ABRECHNUNG as readonly string[]).includes(f));

export function eintragSpeichern(k: Kontext, d: Anfrage['eintrag_speichern']): Antwort['eintrag_speichern'] {
  verlange(istObjekt(d.eintrag), 'eintrag');
  const liste = k.bestand.eintraege;
  const index = liste.findIndex((x) => x.id === d.eintrag.id);
  const alt = index < 0 ? undefined : liste[index]!;
  const e = pruefeEingabe(d.eintrag, k, alt === undefined);

  if (alt !== undefined) {
    if (d.basis_version === null) throw new VorfuehrFehler('KONFLIKT', 'Diesen Eintrag gibt es schon.', { aktuell: alt });
    if (alt.abrechnung_id !== '') {
      const neu = baueEintrag(e, alt, k, alt.rev);
      const geaendert = GESPERRTE_FELDER.filter((f) => neu[f] !== alt[f]);
      if (geaendert.length > 0) {
        throw new VorfuehrFehler('GESPERRT', 'Der Eintrag ist abgerechnet. Betrag, Datum und Teilung lassen sich nur mit einer Korrektur ändern.', {
          felder: geaendert.map((f) => ({ feld: f, grund: 'abgerechnet' })),
        });
      }
    }
    if (d.basis_version !== alt.version) throw new VorfuehrFehler('KONFLIKT', 'Der Eintrag wurde inzwischen geändert.', { aktuell: alt });
  }

  const rev = k.naechsteRev();
  const eintrag = baueEintrag(e, alt, k, rev);
  if (alt === undefined) liste.push(eintrag);
  else liste[index] = eintrag;
  const duplikate = findeDuplikate(eintrag, liste).map((x) => x.id);
  return { eintrag, moegliche_duplikate: duplikate, rev };
}

function findeEintrag(k: Kontext, id: unknown): number {
  const index = k.bestand.eintraege.findIndex((x) => x.id === id);
  if (index < 0) throw new VorfuehrFehler('NICHT_GEFUNDEN', 'Diesen Eintrag gibt es nicht.');
  return index;
}

export function eintragLoeschen(k: Kontext, d: Anfrage['eintrag_loeschen']): Antwort['eintrag_loeschen'] {
  verlange(typeof d.geloescht === 'boolean', 'geloescht');
  const index = findeEintrag(k, d.id);
  const alt = k.bestand.eintraege[index]!;
  if (alt.abrechnung_id !== '') throw new VorfuehrFehler('GESPERRT', 'Der Eintrag ist abgerechnet.');
  if (d.basis_version !== alt.version) throw new VorfuehrFehler('KONFLIKT', 'Der Eintrag wurde inzwischen geändert.', { aktuell: alt });
  const rev = k.naechsteRev();
  const eintrag: Eintrag = { ...alt, geloescht: d.geloescht, geaendert_von: k.person, geaendert_am: k.jetzt_text, version: alt.version + 1, rev };
  k.bestand.eintraege[index] = eintrag;
  return { eintrag, rev };
}

export function eintragKorrigieren(k: Kontext, d: Anfrage['eintrag_korrigieren']): Antwort['eintrag_korrigieren'] {
  verlange(typeof d.storno_id === 'string' && d.storno_id !== '', 'storno_id');
  const original = k.bestand.eintraege[findeEintrag(k, d.original_id)]!;
  if (original.abrechnung_id === '') throw ungueltig([{ feld: 'original_id', grund: 'nicht_abgerechnet' }], 'Der Eintrag ist offen und lässt sich normal bearbeiten.');
  const schonStorniert = k.bestand.eintraege.some((x) => x.korrektur_zu === original.id && !x.geloescht && x.betrag_cent === -original.betrag_cent);
  if (schonStorniert) throw ungueltig([{ feld: 'original_id', grund: 'schon_storniert' }], 'Dieser Eintrag ist schon storniert.');
  if (k.bestand.eintraege.some((x) => x.id === d.storno_id)) throw ungueltig([{ feld: 'storno_id', grund: 'vergeben' }]);
  const neuEingabe = d.neu === null ? null : pruefeEingabe(d.neu, k, true);
  if (neuEingabe && k.bestand.eintraege.some((x) => x.id === neuEingabe.id)) throw ungueltig([{ feld: 'neu.id', grund: 'vergeben' }]);

  const rev = k.naechsteRev();
  const anteile = berechneAnteile(-original.betrag_cent, original.bezahlt_von, original.teil_art, original.teil_a, original.teil_b);
  const storno: Eintrag = {
    ...original,
    id: d.storno_id,
    datum: k.heute,
    betrag_cent: -original.betrag_cent,
    anteil_a_cent: anteile.a,
    anteil_b_cent: anteile.b,
    quelle: 'korrektur',
    korrektur_zu: original.id,
    wiederkehrend_id: '',
    kein_duplikat: true,
    abrechnung_id: '',
    geloescht: false,
    erfasst_von: k.person,
    erfasst_am: k.jetzt_text,
    geaendert_von: k.person,
    geaendert_am: k.jetzt_text,
    version: 1,
    rev,
  };
  k.bestand.eintraege.push(storno);
  let neu: Eintrag | null = null;
  if (neuEingabe) {
    neu = { ...baueEintrag({ ...neuEingabe, quelle: 'korrektur', kein_duplikat: true }, undefined, k, rev), korrektur_zu: original.id };
    k.bestand.eintraege.push(neu);
  }
  return { storno, neu, rev };
}

// ───────────────────────── Stammdaten ─────────────────────────

function speichereListe<T extends { id: string; name: string; symbol: string; reihenfolge: number; aktiv: boolean }>(
  liste: (T & { geaendert_am: string; rev: number })[],
  neue: unknown,
  pruefe: (x: T, alle: readonly T[]) => FeldFehler[],
  k: Kontext,
): void {
  verlange(Array.isArray(neue) && neue.length > 0 && neue.every(istObjekt), 'liste');
  const eingaben = neue as T[];
  const zusammen: T[] = liste.map((x) => ({ ...x }));
  for (const e of eingaben) {
    const i = zusammen.findIndex((x) => x.id === e.id);
    if (i < 0) zusammen.push({ ...e });
    else zusammen[i] = { ...zusammen[i]!, ...e };
  }
  for (const e of eingaben) {
    verlange(typeof e.id === 'string' && e.id !== '', 'id');
    verlange(typeof e.symbol === 'string', 'symbol');
    verlange(Number.isInteger(e.reihenfolge), 'reihenfolge');
    verlange(typeof e.aktiv === 'boolean', 'aktiv');
    const fehler = pruefe(zusammen.find((x) => x.id === e.id)!, zusammen);
    if (fehler.length > 0) throw ungueltig(fehler);
  }
  const rev = k.naechsteRev();
  for (const e of eingaben) {
    const zeile = { id: e.id, name: e.name.trim(), symbol: e.symbol, reihenfolge: e.reihenfolge, aktiv: e.aktiv, geaendert_am: k.jetzt_text, rev };
    const i = liste.findIndex((x) => x.id === e.id);
    if (i < 0) liste.push(zeile as T & { geaendert_am: string; rev: number });
    else liste[i] = { ...liste[i]!, ...zeile };
  }
}

export function kategorienSpeichern(k: Kontext, d: Anfrage['kategorien_speichern']): Antwort['kategorien_speichern'] {
  speichereListe(k.bestand.kategorien, d.kategorien, pruefeKategorie, k);
  return { kategorien: k.bestand.kategorien, rev: k.bestand.kategorien.reduce((m, x) => Math.max(m, x.rev), 0) };
}

export function zahlungsartenSpeichern(k: Kontext, d: Anfrage['zahlungsarten_speichern']): Antwort['zahlungsarten_speichern'] {
  speichereListe(k.bestand.zahlungsarten, d.zahlungsarten, pruefeZahlungsart, k);
  return { zahlungsarten: k.bestand.zahlungsarten, rev: k.bestand.zahlungsarten.reduce((m, x) => Math.max(m, x.rev), 0) };
}

export function filterSpeichern(k: Kontext, d: Anfrage['filter_speichern']): Antwort['filter_speichern'] {
  verlange(istObjekt(d.filter), 'filter');
  const f = d.filter;
  verlange(typeof f.id === 'string' && f.id !== '', 'id');
  verlange(typeof f.ansicht === 'string', 'ansicht');
  verlange(Number.isInteger(f.reihenfolge), 'reihenfolge');
  verlange(typeof f.geloescht === 'boolean', 'geloescht');
  const fehler = pruefeGespeichertenFilter(f);
  if (fehler.length > 0) throw ungueltig(fehler);
  const rev = k.naechsteRev();
  const filter = {
    id: f.id,
    name: f.name.trim(),
    definition: f.definition,
    ansicht: f.ansicht,
    reihenfolge: f.reihenfolge,
    geloescht: f.geloescht,
    geaendert_von: k.person,
    geaendert_am: k.jetzt_text,
    rev,
  };
  const i = k.bestand.filter.findIndex((x) => x.id === f.id);
  if (i < 0) k.bestand.filter.push(filter);
  else k.bestand.filter[i] = filter;
  return { filter, rev };
}

export function kontoGeprueftSetzen(k: Kontext, d: Anfrage['konto_geprueft_setzen']): Antwort['konto_geprueft_setzen'] {
  verlange(d.person === 'A' || d.person === 'B', 'person');
  verlange(d.geprueft_bis === '' || (typeof d.geprueft_bis === 'string' && istGueltigesDatum(d.geprueft_bis)), 'geprueft_bis', 'kein_datum');
  const rev = k.naechsteRev();
  const zeile = { person: d.person, geprueft_bis: d.geprueft_bis, geaendert_von: k.person, geaendert_am: k.jetzt_text, rev };
  const i = k.bestand.pruefstand.findIndex((p) => p.person === d.person);
  if (i < 0) k.bestand.pruefstand.push(zeile);
  else k.bestand.pruefstand[i] = zeile;
  return { pruefstand: k.bestand.pruefstand, rev };
}

// ───────────────────────── Abrechnung ─────────────────────────

export function abrechnungAbschliessen(k: Kontext, d: Anfrage['abrechnung_abschliessen']): Antwort['abrechnung_abschliessen'] {
  verlange(typeof d.id === 'string' && d.id !== '', 'id');
  const felder: FeldFehler[] = [];
  if (typeof d.bis_datum !== 'string' || !istGueltigesDatum(d.bis_datum)) felder.push({ feld: 'bis_datum', grund: 'datum' });
  const erwartet = istObjekt(d.erwartet) ? d.erwartet : null;
  for (const zahl of ['anzahl', 'summe_cent', 'saldo_cent'] as const) {
    if (!erwartet || !Number.isInteger(erwartet[zahl])) felder.push({ feld: `erwartet.${zahl}`, grund: 'zahl' });
  }
  if (felder.length > 0) throw ungueltig(felder, 'Die Angaben zur Abrechnung sind ungültig.');
  if (k.bestand.abrechnungen.some((a) => a.id === d.id)) throw ungueltig([{ feld: 'id', grund: 'vorhanden' }], 'Diese Abrechnung gibt es schon.');
  const z = berechneAbrechnung(k.bestand.eintraege, d.bis_datum);
  const e = d.erwartet;
  if (e.anzahl !== z.anzahl || e.summe_cent !== z.summe_cent || e.saldo_cent !== z.saldo_cent) {
    throw new VorfuehrFehler('ABWEICHUNG', 'Die Zahlen haben sich inzwischen geändert. Bitte neu laden und die Vorschau prüfen.', {
      anzahl: z.anzahl,
      summe_cent: z.summe_cent,
      saldo_cent: z.saldo_cent,
    });
  }
  if (z.anzahl === 0) throw ungueltig([{ feld: 'bis_datum', grund: 'leer' }], 'Es gibt nichts abzurechnen.');
  const rev = k.naechsteRev();
  const abrechnung = {
    id: d.id,
    von_datum: z.von_datum ?? d.bis_datum,
    bis_datum: d.bis_datum,
    anzahl: z.anzahl,
    summe_cent: z.summe_cent,
    bezahlt_a_cent: z.bezahlt_a_cent,
    bezahlt_b_cent: z.bezahlt_b_cent,
    anteil_a_cent: z.anteil_a_cent,
    anteil_b_cent: z.anteil_b_cent,
    saldo_cent: z.saldo_cent,
    abgeschlossen_von: k.person,
    abgeschlossen_am: k.jetzt_text,
    ausgeglichen_am: '' as const,
    status: 'abgeschlossen' as const,
    rev,
  };
  k.bestand.abrechnungen.push(abrechnung);
  const ids = new Set(z.ids);
  k.bestand.eintraege = k.bestand.eintraege.map((x) => (ids.has(x.id) ? { ...x, abrechnung_id: d.id, rev } : x));
  return { abrechnung, rev };
}

function findeAbrechnung(k: Kontext, id: unknown): number {
  const i = k.bestand.abrechnungen.findIndex((a) => a.id === id);
  if (i < 0) throw new VorfuehrFehler('NICHT_GEFUNDEN', 'Diese Abrechnung gibt es nicht.');
  return i;
}

export function abrechnungAusgeglichen(k: Kontext, d: Anfrage['abrechnung_ausgeglichen']): Antwort['abrechnung_ausgeglichen'] {
  const i = findeAbrechnung(k, d.id);
  verlange(d.ausgeglichen_am === '' || (typeof d.ausgeglichen_am === 'string' && istGueltigesDatum(d.ausgeglichen_am)), 'ausgeglichen_am', 'kein_datum');
  const rev = k.naechsteRev();
  const abrechnung = { ...k.bestand.abrechnungen[i]!, ausgeglichen_am: d.ausgeglichen_am, rev };
  k.bestand.abrechnungen[i] = abrechnung;
  return { abrechnung, rev };
}

export function abrechnungZuruecknehmen(k: Kontext, d: Anfrage['abrechnung_zuruecknehmen']): Antwort['abrechnung_zuruecknehmen'] {
  const i = findeAbrechnung(k, d.id);
  const alt = k.bestand.abrechnungen[i]!;
  const juengste = k.bestand.abrechnungen
    .filter((a) => a.status === 'abgeschlossen')
    .reduce<typeof alt | null>((j, a) => (j === null || a.abgeschlossen_am > j.abgeschlossen_am ? a : j), null);
  if (alt.status !== 'abgeschlossen' || juengste?.id !== alt.id) throw ungueltig([{ feld: 'id', grund: 'nicht_juengste' }], 'Nur die jüngste Abrechnung lässt sich zurücknehmen.');
  if (alt.ausgeglichen_am !== '') throw ungueltig([{ feld: 'id', grund: 'ausgeglichen' }], 'Die Abrechnung ist schon ausgeglichen.');
  const rev = k.naechsteRev();
  const abrechnung = { ...alt, status: 'zurueckgenommen' as const, rev };
  k.bestand.abrechnungen[i] = abrechnung;
  k.bestand.eintraege = k.bestand.eintraege.map((x) => (x.abrechnung_id === alt.id ? { ...x, abrechnung_id: '', rev } : x));
  return { abrechnung, rev };
}

// ───────────────────────── Einstellungen und Zusatzfunktionen ─────────────────────────

export function einstellungenSpeichern(k: Kontext, d: Anfrage['einstellungen_speichern']): Antwort['einstellungen_speichern'] {
  verlange(istObjekt(d.werte) && Object.keys(d.werte).length > 0, 'werte');
  const erlaubt = EINSTELLUNGEN_WERTE as Record<string, readonly string[]>;
  const fehler: FeldFehler[] = [];
  for (const [schluessel, wert] of Object.entries(d.werte)) {
    if (!Object.hasOwn(erlaubt, schluessel)) fehler.push({ feld: schluessel, grund: 'unbekannt' });
    else if (typeof wert !== 'string' || !erlaubt[schluessel]!.includes(wert)) fehler.push({ feld: schluessel, grund: 'ungueltig' });
  }
  if (fehler.length > 0) throw ungueltig(fehler);
  const rev = k.naechsteRev();
  for (const [schluessel, wert] of Object.entries(d.werte)) k.bestand.einstellungen[schluessel as EinstellungSchluessel] = wert as string;
  return { einstellungen: k.bestand.einstellungen, rev };
}

export function budgetSpeichern(k: Kontext, d: Anfrage['budget_speichern']): Antwort['budget_speichern'] {
  verlange(Array.isArray(d.budgets) && d.budgets.length > 0 && d.budgets.every(istObjekt), 'budgets');
  for (const b of d.budgets) {
    verlange(b.kategorie_id === BUDGET_GESAMT || k.bestand.kategorien.some((x) => x.id === b.kategorie_id), 'kategorie_id', 'unbekannt');
    verlange(typeof b.ab_monat === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(b.ab_monat), 'ab_monat');
    verlange(Number.isInteger(b.monat_cent) && b.monat_cent >= 0 && b.monat_cent <= 9_999_999, 'monat_cent');
  }
  const rev = k.naechsteRev();
  for (const b of d.budgets) {
    const zeile = { kategorie_id: b.kategorie_id, ab_monat: b.ab_monat, monat_cent: b.monat_cent, geaendert_von: k.person, geaendert_am: k.jetzt_text, rev };
    const i = k.bestand.budgets.findIndex((x) => x.kategorie_id === b.kategorie_id && x.ab_monat === b.ab_monat);
    if (i < 0) k.bestand.budgets.push(zeile);
    else k.bestand.budgets[i] = zeile;
  }
  return { budgets: k.bestand.budgets, rev };
}

export function anlassSpeichern(k: Kontext, d: Anfrage['anlass_speichern']): Antwort['anlass_speichern'] {
  verlange(istObjekt(d.anlass), 'anlass');
  const a = d.anlass;
  verlange(typeof a.id === 'string' && a.id !== '', 'id');
  const name = typeof a.name === 'string' ? a.name.trim() : '';
  verlange(name !== '', 'name', 'leer');
  verlange(Array.from(name).length <= 40 && !/[\r\n]/.test(name), 'name', 'zu_lang');
  const datumOk = (x: unknown) => x === '' || (typeof x === 'string' && istGueltigesDatum(x));
  verlange(datumOk(a.von_datum), 'von_datum', 'kein_datum');
  verlange(datumOk(a.bis_datum), 'bis_datum', 'kein_datum');
  verlange(a.von_datum === '' || a.bis_datum === '' || a.von_datum <= a.bis_datum, 'bis_datum', 'vor_start');
  verlange(typeof a.vorschlagen === 'boolean' && typeof a.abgeschlossen === 'boolean' && typeof a.geloescht === 'boolean', 'anlass');
  const doppelt = !a.geloescht && k.bestand.anlaesse.some((x) => x.id !== a.id && !x.geloescht && normalisiere(x.name) === normalisiere(name));
  verlange(!doppelt, 'name', 'doppelt');

  const rev = k.naechsteRev();
  const anlass = { ...a, name, geaendert_von: k.person, geaendert_am: k.jetzt_text, rev };
  const i = k.bestand.anlaesse.findIndex((x) => x.id === a.id);
  if (i < 0) k.bestand.anlaesse.push(anlass);
  else k.bestand.anlaesse[i] = anlass;

  let geaendert = 0;
  if (typeof d.alter_name === 'string' && d.alter_name !== '' && normalisiere(d.alter_name) !== normalisiere(name)) {
    const alt = normalisiere(d.alter_name);
    k.bestand.eintraege = k.bestand.eintraege.map((x) => {
      if (x.anlass === '' || normalisiere(x.anlass) !== alt) return x;
      geaendert++;
      return { ...x, anlass: name, version: x.version + 1, rev, geaendert_von: k.person, geaendert_am: k.jetzt_text };
    });
  }
  return { anlass, geaenderte_eintraege: geaendert, rev };
}
