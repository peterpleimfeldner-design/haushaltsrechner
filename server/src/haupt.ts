/**
 * Einstieg für Apps Script. esbuild bündelt diese Datei mit `kern/`, `gas/` und `shared/` zu `dist/Code.js`;
 * die Fußzeile des Bündels macht `doPost`, `doGet`, `einrichten` und `taeglich` zu globalen Funktionen.
 *
 * `doPost` wirft nie: Apps Script würde sonst eine HTML-Seite liefern (Befund B2).
 */
import { API_VERSION, type AntwortUmschlag, type ErreichbarAntwort } from '@haushalt/shared/api';
import { bauUmgebung, richteEin } from './gas/index';
import { fuehreErinnerungAus } from './kern/erinnerung';
import { verarbeiteAnfrage } from './kern/router';

/** Was Apps Script an `doPost` übergibt (Auszug). */
export interface PostEreignis {
  postData?: { contents?: string };
}

function alsJson(wert: unknown): GoogleAppsScript.Content.TextOutput {
  return ContentService.createTextOutput(JSON.stringify(wert)).setMimeType(ContentService.MimeType.JSON);
}

function serverFehler(): AntwortUmschlag {
  return { ok: false, fehler: { code: 'SERVER', text: 'Auf dem Server ist ein Fehler aufgetreten. Bitte später noch einmal versuchen.' } };
}

export function doPost(e: PostEreignis): GoogleAppsScript.Content.TextOutput {
  let antwort: AntwortUmschlag;
  try {
    antwort = verarbeiteAnfrage(bauUmgebung(), e?.postData?.contents ?? '');
  } catch (fehler) {
    console.error('doPost', fehler);
    antwort = serverFehler();
  }
  return alsJson(antwort);
}

export function doGet(): GoogleAppsScript.Content.TextOutput {
  const antwort: ErreichbarAntwort = { ok: true, api_version: API_VERSION };
  return alsJson(antwort);
}

/** Peter startet sie einmal im Editor (Schritt P3); wiederholbar. */
export function einrichten(): void {
  richteEin();
}

/** Täglicher Zeitauslöser: Erinnerung zum Monatsrückblick. Wirft nie. */
export function taeglich(): void {
  try {
    fuehreErinnerungAus(bauUmgebung());
  } catch (fehler) {
    console.error('taeglich', fehler);
  }
}
