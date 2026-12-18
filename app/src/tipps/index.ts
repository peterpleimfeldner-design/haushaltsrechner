/**
 * Tipps beim ersten Benutzen (Teil 3, 3.12). Welle 3, Agent 3G.
 * Bildschirme melden Ereignisse und entscheiden nicht selbst, ob ein Tipp erscheint.
 *
 * Regeln: jeder Tipp einmal (`einstellungen.tipps.gesehen`), höchstens einer gleichzeitig, höchstens zwei je
 * Besuch eines Bildschirms, nie während der Tour und nie im Vorführmodus, keiner bei „Tipps ausschalten“.
 * Ein Tipp verschwindet beim nächsten Tipp irgendwohin oder nach 8 Sekunden. Die Sprechblase zeigt `TippEbene`.
 */
import { signal } from '@preact/signals';
import { aendereEinstellungen, leseEinstellungen } from '../einstellungen/index';
import { aktuellerPfad } from '../router';
import { laeuft as tourLaeuft } from '../tour/index';
import { eintraege, quellenArt } from '../zustand/index';
import { TIPPS, type Tipp } from './liste';

export type TippEreignis =
  | 'erfassen_offen'
  | 'kategorie_gewaehlt'
  | 'schnellvorlagen_sichtbar'
  | 'vorschlag_gefuellt'
  | 'foto_getippt'
  | 'loeschen_getippt'
  | 'eintraege_offen'
  | 'pruefen_offen'
  | 'nachgetragen'
  | 'abrechnung_offen'
  | 'filter_aktiv'
  | 'auswertung_offen'
  | 'offline_band';

export { TIPPS, type Tipp } from './liste';

/** So lange steht ein Tipp höchstens. */
export const TIPP_DAUER_MS = 8000;
/** Höchstens so viele Tipps je Besuch eines Bildschirms. */
export const TIPPS_JE_BESUCH = 2;

/** Der gerade sichtbare Tipp. */
export const aktiverTipp = signal<Tipp | null>(null);

let loeschenFolge = 0;
let gezeigtImBesuch = 0;
let besuchAbmelden: (() => void) | null = null;
let uhr: ReturnType<typeof setTimeout> | null = null;

function beobachteBesuch(): void {
  if (besuchAbmelden) return;
  let erster = true;
  besuchAbmelden = aktuellerPfad.subscribe(() => {
    if (erster) {
      erster = false;
      return;
    }
    gezeigtImBesuch = 0;
    // Ein Tipp gehört zum Bildschirm, auf dem er erschien (sonst stand er nach dem Speichern über der Liste).
    if (aktiverTipp.peek()) schliesseTipp();
  });
}

function beiTipp(): void {
  schliesseTipp();
}

/** Blendet den sichtbaren Tipp aus. */
export function schliesseTipp(): void {
  if (uhr) clearTimeout(uhr);
  uhr = null;
  if (typeof document !== 'undefined') document.removeEventListener('pointerdown', beiTipp, true);
  aktiverTipp.value = null;
}

function zeige(t: Tipp): void {
  gezeigtImBesuch++;
  aendereEinstellungen((e) => ({ ...e, tipps: { ...e.tipps, gesehen: [...e.tipps.gesehen, t.id] } }));
  aktiverTipp.value = t;
  uhr = setTimeout(schliesseTipp, TIPP_DAUER_MS);
  // Erst nach dem laufenden Tipp lauschen, damit genau dieser Tipp den Tipp nicht gleich wieder schließt.
  setTimeout(() => {
    if (aktiverTipp.value === t) document.addEventListener('pointerdown', beiTipp, true);
  }, 0);
}

/** Ein Bildschirm meldet ein Ereignis. Ob ein Tipp erscheint, entscheidet diese Funktion. Wirft nie. */
export function melde(ereignis: TippEreignis): void {
  try {
    beobachteBesuch();
    loeschenFolge = ereignis === 'loeschen_getippt' ? loeschenFolge + 1 : 0;
    const t = TIPPS.find((x) => x.ereignis === ereignis);
    if (!t) return;
    if (tourLaeuft.value || quellenArt.value === 'vorfuehrung') return;
    if (aktiverTipp.value || gezeigtImBesuch >= TIPPS_JE_BESUCH) return;
    const e = leseEinstellungen();
    if (e.tipps.aus || e.tipps.gesehen.includes(t.id)) return;
    if (t.bedingung && !t.bedingung({ loeschenFolge, anzahlEintraege: eintraege.value.filter((x) => !x.geloescht).length })) return;
    zeige(t);
  } catch {
    // Ein Tipp darf nie einen Bildschirm stören.
  }
}

/** „Tipps wieder zeigen“: alle Tipps gelten als ungesehen. */
export function zeigeTippsWieder(): void {
  aendereEinstellungen((e) => ({ ...e, tipps: { ...e.tipps, gesehen: [] } }));
}

/** „Tipps ausschalten“ (`true`) oder wieder einschalten. */
export function schalteTippsAus(aus: boolean): void {
  aendereEinstellungen((e) => ({ ...e, tipps: { ...e.tipps, aus } }));
  if (aus) schliesseTipp();
}

/** Für Tests: Zähler zurücksetzen. */
export function setzeTippsZurueck(): void {
  schliesseTipp();
  loeschenFolge = 0;
  gezeigtImBesuch = 0;
}
