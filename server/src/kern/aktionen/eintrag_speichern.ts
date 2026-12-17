/**
 * Aktion `eintrag_speichern` (Teil 1, 1.6): anlegen und ändern. Welle 2, Agent 2A.
 *
 * Die Datei enthält auch die Helfer für Einträge, die `eintrag_loeschen`, `eintrag_korrigieren`,
 * `wiederkehrend_speichern`, `sync` und der Buchungslauf gemeinsam nutzen.
 */
import type { Anfrage, Antwort, FeldFehler } from '@haushalt/shared/api';
import { berechneAnteile } from '@haushalt/shared/aufteilung';
import { findeDuplikate } from '@haushalt/shared/duplikat';
import type { Eintrag, EintragEingabe, Kategorie, Person, Quelle, Zahlungsart } from '@haushalt/shared/typen';
import { AENDERBAR_NACH_ABRECHNUNG, ZAHLUNGSART_KONTO } from '@haushalt/shared/typen';
import { pruefeEintrag } from '@haushalt/shared/validierung';
import { eintragZuZeile, liesBlatt, naechsteRev, zeileZuEintrag } from '../tabellenzugriff';
import { AktionsFehler, SPALTEN, type AktionsKontext, type BlattName, type Tabellen, type Zeile } from '../umgebung';

// ───────────────────────── Gemeinsame Helfer ─────────────────────────

/** Eintrag mit dem internen Feld `letzte_op_id` (nur im Server). */
export type GespeicherterEintrag = Eintrag & { letzte_op_id: string };

/** Ein Eintrag mit seiner Zeilennummer im Blatt (ab 1, ohne Kopfzeile). */
export interface EintragMitNr {
  nr: number;
  eintrag: GespeicherterEintrag;
}

const QUELLEN: readonly Quelle[] = ['hand', 'foto', 'nachtrag', 'wiederkehrend', 'korrektur'];

/** Angemeldete Person aus dem Kontext; der Router garantiert sie für alle Aktionen außer `anmelden`. */
export function personAus(kontext: AktionsKontext): Person {
  if (kontext.person === null) throw new AktionsFehler('NICHT_ANGEMELDET', 'Bitte anmelden.');
  return kontext.person;
}

export function ungueltig(felder: FeldFehler[], text = 'Die Eingabe ist nicht gültig.'): AktionsFehler {
  return new AktionsFehler('UNGUELTIG', text, { felder });
}

export function istObjekt(wert: unknown): wert is Record<string, unknown> {
  return typeof wert === 'object' && wert !== null && !Array.isArray(wert);
}

/** Prüft, dass `op_id` ein nicht leerer Text ist. */
export function pruefeOpId(daten: unknown): string {
  const op = istObjekt(daten) ? daten['op_id'] : undefined;
  if (typeof op !== 'string' || op === '') throw ungueltig([{ feld: 'op_id', grund: 'fehlt' }]);
  return op;
}

/** Zeile mit genau den Spalten des Blatts ohne `letzte_op_id` (so liefert der Server Zeilen aus). */
export function ohneOpId<T>(objekt: T & { letzte_op_id?: unknown }): T {
  const { letzte_op_id: _weg, ...rest } = objekt;
  return rest as T;
}

/** Alle Einträge mit Zeilennummer. */
export function liesEintraege(tabellen: Tabellen): EintragMitNr[] {
  return liesBlatt(tabellen, 'Einträge').map((z, i) => ({ nr: i + 1, eintrag: zeileZuEintrag(z) }));
}

export function liesStamm(tabellen: Tabellen): { kategorien: Kategorie[]; zahlungsarten: Zahlungsart[] } {
  return {
    kategorien: liesZeilenAls<Kategorie>(tabellen, 'Kategorien'),
    zahlungsarten: liesZeilenAls<Zahlungsart>(tabellen, 'Zahlungsarten'),
  };
}

/** Liest ein Blatt als Objekte mit genau den Spalten aus `SPALTEN` (fehlende Zellen normalisiert). */
export function liesZeilenAls<T>(tabellen: Tabellen, blatt: BlattName): T[] {
  return liesBlatt(tabellen, blatt).map((z) => mitSpalten(blatt, z) as T);
}

function mitSpalten(blatt: BlattName, zeile: Zeile): Zeile {
  const objekt: Zeile = {};
  for (const spalte of SPALTEN[blatt]) objekt[spalte] = zeile[spalte] ?? null;
  return objekt;
}

/** Eintrag ohne internes Feld, so wie ihn die Antworten liefern. */
export function fuerAntwort(e: GespeicherterEintrag): Eintrag {
  return ohneOpId<Eintrag>(e);
}

/** Fehlende oder leere Zahlungsart wird `konto`. */
export function mitZahlungsart(e: EintragEingabe): EintragEingabe & { zahlungsart_id: string } {
  const z = e.zahlungsart_id;
  return { ...e, zahlungsart_id: typeof z === 'string' && z !== '' ? z : ZAHLUNGSART_KONTO };
}

/**
 * Prüft die Eingabe eines Eintrags vollständig: Form (Objekt, ID, Quelle) und Regeln aus `pruefeEintrag`.
 * Wirft `UNGUELTIG` mit `details.felder`.
 */
export function pruefeEingabe(
  roh: unknown,
  stamm: { kategorien: Kategorie[]; zahlungsarten: Zahlungsart[] },
  heute: string,
  neu: boolean,
  feldVorsatz = '',
): EintragEingabe & { zahlungsart_id: string } {
  if (!istObjekt(roh)) throw ungueltig([{ feld: feldVorsatz || 'eintrag', grund: 'fehlt' }]);
  const e = mitZahlungsart(roh as unknown as EintragEingabe);
  const felder: FeldFehler[] = [];
  if (typeof e.id !== 'string' || e.id.trim() === '') felder.push({ feld: 'id', grund: 'fehlt' });
  if (!QUELLEN.includes(e.quelle)) felder.push({ feld: 'quelle', grund: 'ungueltig' });
  if (typeof e.kein_duplikat !== 'boolean') felder.push({ feld: 'kein_duplikat', grund: 'ungueltig' });
  if (typeof e.beleg_datei_id !== 'string') felder.push({ feld: 'beleg_datei_id', grund: 'ungueltig' });
  try {
    felder.push(...pruefeEintrag(e, stamm.kategorien, stamm.zahlungsarten, heute, { neu }));
  } catch {
    felder.push({ feld: feldVorsatz || 'eintrag', grund: 'ungueltig' });
  }
  if (felder.length > 0) {
    throw ungueltig(feldVorsatz ? felder.map((f) => ({ ...f, feld: `${feldVorsatz}.${f.feld}` })) : felder);
  }
  return e;
}

/** Nur die Felder, die der Client schicken darf (keine Anteile, keine Protokollfelder). */
export function eingabeFelder(e: EintragEingabe & { zahlungsart_id: string }) {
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
    zahlungsart_id: e.zahlungsart_id,
    anlass: e.anlass,
    notiz: e.notiz,
    beleg_datei_id: e.beleg_datei_id,
    quelle: e.quelle,
    kein_duplikat: e.kein_duplikat,
  };
}

/** Anteile rechnet immer der Server. */
export function mitAnteilen<T extends Pick<Eintrag, 'betrag_cent' | 'bezahlt_von' | 'teil_art' | 'teil_a' | 'teil_b'>>(
  e: T,
): T & { anteil_a_cent: number; anteil_b_cent: number } {
  const { a, b } = berechneAnteile(e.betrag_cent, e.bezahlt_von, e.teil_art, e.teil_a, e.teil_b);
  return { ...e, anteil_a_cent: a, anteil_b_cent: b };
}

/** Neuer Eintrag (Version 1) aus geprüfter Eingabe. */
export function neuerEintrag(
  e: EintragEingabe & { zahlungsart_id: string },
  person: Person,
  jetzt_text: string,
  rev: number,
  op_id: string,
  zusatz: Partial<Pick<Eintrag, 'wiederkehrend_id' | 'korrektur_zu'>> = {},
): GespeicherterEintrag {
  return {
    ...mitAnteilen(eingabeFelder(e)),
    wiederkehrend_id: zusatz.wiederkehrend_id ?? '',
    korrektur_zu: zusatz.korrektur_zu ?? '',
    abrechnung_id: '',
    geloescht: false,
    erfasst_von: person,
    erfasst_am: jetzt_text,
    geaendert_von: person,
    geaendert_am: jetzt_text,
    version: 1,
    rev,
    letzte_op_id: op_id,
  };
}

export function schreibeEintrag(tabellen: Tabellen, nr: number | null, e: GespeicherterEintrag): void {
  if (nr === null) tabellen.haengeAn('Einträge', [eintragZuZeile(e)]);
  else tabellen.schreibe('Einträge', nr, eintragZuZeile(e));
}

export function konflikt(aktuell: GespeicherterEintrag | unknown, text = 'Der Eintrag wurde inzwischen geändert.'): AktionsFehler {
  const stand = istObjekt(aktuell) && 'letzte_op_id' in aktuell ? ohneOpId(aktuell) : aktuell;
  return new AktionsFehler('KONFLIKT', text, { aktuell: stand });
}

function duplikateFuer(e: Eintrag, alle: EintragMitNr[]): string[] {
  return findeDuplikate(e, alle.map((x) => x.eintrag).filter((x) => x.id !== e.id)).map((d) => d.id);
}

// ───────────────────────── Aktion ─────────────────────────

/** Felder, die sich an einem abgerechneten Eintrag nicht ändern dürfen. */
const GESPERRTE_FELDER = (
  ['datum', 'betrag_cent', 'bezahlt_von', 'teil_art', 'teil_a', 'teil_b', 'beleg_datei_id', 'quelle', 'kein_duplikat'] as const
).filter((f) => !(AENDERBAR_NACH_ABRECHNUNG as readonly string[]).includes(f));

/** Aktion `eintrag_speichern` (Teil 1, 1.6). */
export function eintragSpeichern(kontext: AktionsKontext, daten: Anfrage['eintrag_speichern']): Antwort['eintrag_speichern'] {
  const person = personAus(kontext);
  const op_id = pruefeOpId(daten);
  const basis = daten.basis_version;
  if (basis !== null && !(Number.isInteger(basis) && basis >= 1)) throw ungueltig([{ feld: 'basis_version', grund: 'ungueltig' }]);
  if (!istObjekt(daten.eintrag)) throw ungueltig([{ feld: 'eintrag', grund: 'fehlt' }]);
  const { tabellen } = kontext.umgebung;

  return kontext.umgebung.sperre.mit(() => {
    const alle = liesEintraege(tabellen);
    const id = daten.eintrag.id;
    const vorhanden = alle.find((x) => x.eintrag.id === id) ?? null;

    if (vorhanden && vorhanden.eintrag.letzte_op_id === op_id) {
      // Wiederholung: nichts schreiben, gespeicherten Stand liefern.
      const e = fuerAntwort(vorhanden.eintrag);
      return { eintrag: e, moegliche_duplikate: duplikateFuer(e, alle), rev: e.rev };
    }

    const stamm = liesStamm(tabellen);
    if (!vorhanden) {
      const e = pruefeEingabe(daten.eintrag, stamm, kontext.heute, true);
      const rev = naechsteRev(tabellen);
      const neu = neuerEintrag(e, person, kontext.jetzt_text, rev, op_id);
      schreibeEintrag(tabellen, null, neu);
      const antwort = fuerAntwort(neu);
      return { eintrag: antwort, moegliche_duplikate: duplikateFuer(antwort, alle), rev };
    }

    const alt = vorhanden.eintrag;
    if (basis === null) throw konflikt(alt, 'Diesen Eintrag gibt es schon.');
    const e = pruefeEingabe(daten.eintrag, stamm, kontext.heute, false);
    const felder = eingabeFelder(e);

    if (alt.abrechnung_id !== '') {
      const geaendert = GESPERRTE_FELDER.filter((f) => felder[f] !== alt[f]);
      if (geaendert.length > 0) {
        throw new AktionsFehler('GESPERRT', 'Der Eintrag ist abgerechnet. Betrag, Datum und Teilung lassen sich nur mit einer Korrektur ändern.', {
          felder: geaendert.map((f) => ({ feld: f, grund: 'abgerechnet' })),
        });
      }
    }
    if (basis !== alt.version) throw konflikt(alt);

    const rev = naechsteRev(tabellen);
    const neu: GespeicherterEintrag = {
      ...alt,
      ...mitAnteilen(felder),
      geaendert_von: person,
      geaendert_am: kontext.jetzt_text,
      version: alt.version + 1,
      rev,
      letzte_op_id: op_id,
    };
    schreibeEintrag(tabellen, vorhanden.nr, neu);
    const antwort = fuerAntwort(neu);
    return { eintrag: antwort, moegliche_duplikate: duplikateFuer(antwort, alle), rev };
  });
}
