/**
 * Umschlag lesen, Sitzung prüfen, Aktion aufrufen, Fehler in JSON wandeln (Teil 1, 1.4). Welle 1, Agent 1F.
 * Wirft nie: Jede Ausnahme wird zu `{ ok: false, fehler: { code: 'SERVER' } }`.
 *
 * Reihenfolge: JSON lesen → `v` prüfen → Aktion bekannt? → Sitzung prüfen (außer bei `anmelden`)
 * → `daten` ist ein Objekt → Aktion aufrufen. Sperre und `op_id` behandeln die Aktionen selbst.
 */
import { API_VERSION, OHNE_SITZUNG, type Aktion, type AntwortUmschlag, type FehlerDetails, type Fehlercode } from '@haushalt/shared/api';
import { heuteWien } from '@haushalt/shared/datum';
import type { Person } from '@haushalt/shared/typen';
import { AKTIONS_TABELLE, istAktion, type AktionsFunktion } from './aktionen/index';
import { pruefeSitzung } from './sitzung';
import { AktionsFehler, type AktionsKontext, type Umgebung } from './umgebung';

/** Tabelle Aktion → Funktion. Tests können eine eigene Tabelle mit Rumpf-Aktionen übergeben. */
export type AktionsTabelle = { readonly [A in Aktion]: AktionsFunktion<A> };

const SERVER_TEXT = 'Auf dem Server ist ein Fehler aufgetreten. Bitte später noch einmal versuchen.';

function fehler(code: Fehlercode, text: string, details?: FehlerDetails): AntwortUmschlag {
  return details === undefined ? { ok: false, fehler: { code, text } } : { ok: false, fehler: { code, text, details } };
}

function istObjekt(wert: unknown): wert is Record<string, unknown> {
  return typeof wert === 'object' && wert !== null && !Array.isArray(wert);
}

/** Zeitpunkt als ISO-Text in UTC ohne Millisekunden, z. B. `2026-12-17T09:12:33Z`. */
export function zeitpunktText(zeit: Date): string {
  return zeit.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function verarbeite(umgebung: Umgebung, rohtext: string, tabelle: AktionsTabelle): AntwortUmschlag {
  let umschlag: unknown;
  try {
    umschlag = JSON.parse(rohtext);
  } catch {
    return fehler('UNGUELTIG', 'Die Anfrage ist kein gültiges JSON.');
  }
  if (!istObjekt(umschlag)) return fehler('UNGUELTIG', 'Die Anfrage ist kein JSON-Objekt.');

  if (umschlag.v !== API_VERSION) {
    return fehler('API_VERSION', 'Diese Version der App wird nicht mehr unterstützt. Bitte die neue Version laden.');
  }

  const aktion = umschlag.aktion;
  if (!istAktion(aktion)) return fehler('UNGUELTIG', 'Unbekannte Aktion.');

  let person: Person | null = null;
  let sitzungNeu: string | null = null;
  if (!OHNE_SITZUNG.includes(aktion)) {
    const sitzung = umschlag.sitzung;
    if (typeof sitzung !== 'string' || sitzung === '') return fehler('NICHT_ANGEMELDET', 'Bitte anmelden.');
    const geprueft = pruefeSitzung(umgebung, sitzung);
    person = geprueft.person;
    sitzungNeu = geprueft.erneuert;
  }

  const daten = umschlag.daten;
  if (!istObjekt(daten)) return fehler('UNGUELTIG', 'Das Feld „daten“ fehlt oder ist kein Objekt.');

  const jetzt = umgebung.uhr.jetzt();
  const kontext: AktionsKontext = { umgebung, aktion, person, jetzt, jetzt_text: zeitpunktText(jetzt), heute: heuteWien(jetzt) };
  const funktion = tabelle[aktion] as AktionsFunktion<Aktion>;
  const ergebnis = funktion(kontext, daten as never);

  return sitzungNeu === null
    ? { ok: true, daten: ergebnis, server_zeit: kontext.jetzt_text }
    : { ok: true, daten: ergebnis, server_zeit: kontext.jetzt_text, sitzung_neu: sitzungNeu };
}

/** Verarbeitet den Rumpf einer POST-Anfrage (Text mit JSON). Wirft nie. */
export function verarbeiteAnfrage(umgebung: Umgebung, rohtext: string, tabelle: AktionsTabelle = AKTIONS_TABELLE): AntwortUmschlag {
  try {
    return verarbeite(umgebung, rohtext, tabelle);
  } catch (ausnahme) {
    if (ausnahme instanceof AktionsFehler) return fehler(ausnahme.code, ausnahme.message, ausnahme.details);
    try {
      console.error('verarbeiteAnfrage', ausnahme);
    } catch {
      // Auch das Protokoll darf den Router nicht zum Werfen bringen.
    }
    return fehler('SERVER', SERVER_TEXT);
  }
}
