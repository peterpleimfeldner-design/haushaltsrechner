/** Kleine Hilfen für Erfassen und Eintrag: heutiger Tag, Bestand für Erweiterungen, Anzeige von Datum und Zeit. */
import { heuteWien, plusTage } from '@haushalt/shared/datum';
import type { Bestand } from '@haushalt/shared/bestand';
import type { Datum, Zeitpunkt } from '@haushalt/shared/typen';
import { geheZu, pfadAusHash, pfadDavor } from '../../router';
import { laeuft as tourLaeuft } from '../../tour/index';
import * as z from '../../zustand/index';

/** Kalendertag in Wien laut aktiver Quelle (Vorführung und Tests haben eine eigene Uhr). */
export function heute(): Datum {
  return z.aktiveQuelle()?.heute() ?? heuteWien(new Date());
}

/** Bestand aus den Signalen, so wie ihn die Erweiterungen bekommen. */
export function bestandAusZustand(): Bestand {
  return {
    eintraege: z.eintraege.value,
    kategorien: z.kategorien.value,
    zahlungsarten: z.zahlungsarten.value,
    filter: z.alleFilter.value,
    abrechnungen: z.abrechnungen.value,
    pruefstand: z.pruefstand.value,
    wiederkehrend: z.wiederkehrend.value,
    einstellungen: z.gemeinsameEinstellungen.value,
    budgets: z.budgets.value,
    anlaesse: z.anlaesse.value,
    abzeichen: z.abzeichen.value,
    wuensche: z.wuensche.value,
    namen: z.namen.value,
    person: z.person.value,
  };
}

const WOCHENTAG = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

function tagMonat(d: Datum): string {
  return `${d.slice(8, 10)}.${d.slice(5, 7)}.`;
}

/** „Heute, 17.12.“, „Gestern, 16.12.“, „Mo 14.12.“, bei anderem Jahr „Mo 14.12.2025“. */
export function zeigeTag(d: Datum, h: Datum): string {
  if (d === h) return `Heute, ${tagMonat(d)}`;
  if (d === plusTage(h, -1)) return `Gestern, ${tagMonat(d)}`;
  if (d === plusTage(h, -2)) return `Vorgestern, ${tagMonat(d)}`;
  const [j, m, t] = d.split('-').map(Number) as [number, number, number];
  const wt = WOCHENTAG[new Date(Date.UTC(j, m - 1, t)).getUTCDay()];
  return `${wt} ${tagMonat(d)}${d.slice(0, 4) === h.slice(0, 4) ? '' : d.slice(0, 4)}`;
}

const wienZeit = new Intl.DateTimeFormat('de-AT', {
  timeZone: 'Europe/Vienna',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

/** Tag und Uhrzeit in Wien: `{ tag: '16.12.', zeit: '18:04' }`. */
export function zeigeZeitpunkt(z: Zeitpunkt): { tag: string; zeit: string } | null {
  const d = new Date(z);
  if (Number.isNaN(d.getTime())) return null;
  const t: Record<string, string> = {};
  for (const teil of wienZeit.formatToParts(d)) t[teil.type] = teil.value;
  return { tag: `${t.day}.${t.month}.`, zeit: `${t.hour}:${t.minute}` };
}

function abfrage(): URLSearchParams {
  const h = typeof location === 'undefined' ? '' : location.hash;
  const frage = h.indexOf('?');
  return new URLSearchParams(frage < 0 ? '' : h.slice(frage + 1));
}

/**
 * Ziel nach dem Schließen: `?zurueck=/pruefen` oder `?zurueck=pruefen` (Übergabe „Nachtragen“ aus Prüfen) im Hash,
 * sonst `standard`. Nur Pfade innerhalb der App (kein `//`).
 */
export function zielAusHash(standard: string): string {
  const roh = abfrage().get('zurueck');
  if (!roh) return standard;
  const ziel = roh.startsWith('/') ? roh : `/${roh}`;
  return /^\/[a-z0-9/_-]*$/i.test(ziel) && !ziel.startsWith('//') ? ziel : standard;
}

/** Wahr, wenn das Blatt aus Prüfen kommt (`?von=pruefen` oder Nachtragen mit `zurueck=pruefen`): „Speichern und nächster“. */
export function vonPruefen(): boolean {
  const q = abfrage();
  return q.get('von') === 'pruefen' || zielAusHash('') === '/pruefen';
}

/** Kurzbefehl „Beleg fotografieren“ (`#/erfassen?foto=1`). */
export function fotoZuerst(): boolean {
  return abfrage().get('foto') === '1';
}

/**
 * Verlässt eine Blatt-Seite (Erfassen, Eintrag). Das `Blatt` hat beim Öffnen einen Verlaufseintrag angelegt und
 * nimmt ihn beim Schließen selbst zurück (`history.back()`). Danach ersetzt diese Funktion den Eintrag der
 * Blatt-Seite durch das Ziel, damit die Zurück-Taste nicht wieder ins Blatt führt. Liegt das Ziel direkt
 * davor im Verlauf (Blatt von dort geöffnet), geht sie stattdessen einen Schritt zurück; sonst stünde das Ziel
 * zweimal im Verlauf, und die Zurück-Taste bliebe einmal auf derselben Seite.
 * Aufruf, nachdem das Blatt auf `offen = false` gesetzt wurde.
 */
export function verlasseBlattSeite(ziel: string, eigen: string): void {
  sichereAbgang(ziel, eigen);
  const blattEintrag = (history.state as { blatt?: number } | null)?.blatt !== undefined;
  if (!blattEintrag) {
    // Zurück-Taste: Der Verlaufseintrag des Blatts ist schon weg.
    // Führt der Wechsel schon auf eine andere Seite (Link im Blatt, Adresse von außen), bleibt man dort.
    const jetzt = pfadAusHash(location.hash);
    if (jetzt !== eigen) return;
    geheZuZiel(ziel);
    return;
  }
  let erledigt = false;
  const von = pfadAusHash(location.hash);
  const weiter = () => {
    if (erledigt) return;
    erledigt = true;
    window.removeEventListener('popstate', weiter);
    clearTimeout(uhr);
    // Wer inzwischen schon woanders ist (Tipp auf die Navigation, Link), bleibt dort.
    if (pfadAusHash(location.hash) !== von) return;
    geheZuZiel(ziel);
  };
  window.addEventListener('popstate', weiter);
  const uhr = setTimeout(weiter, 600);
}

/** So lange (ms) nach dem Schließen darf die Adresse noch auf dem Blatt stehen. */
export const ABGANG_PRUEFEN_MS = 1000;

/**
 * Netz unter dem Verlauf: Steht die Adresse nach dem Schließen noch immer auf dem Blatt und ist kein Blatt offen,
 * ging beim Zusammenspiel von `history.back()` und schnellen Tipps etwas verloren. Dann direkt zum Ziel.
 * Sonst blieb die App auf „#/erfassen“ ohne Blatt stehen, und „+“ tat nichts mehr, weil die Adresse schon
 * stimmte (Rückmeldung 18.12.2026: „bin nicht mehr zurückgekommen, App neu gestartet“).
 */
function sichereAbgang(ziel: string, eigen: string): void {
  setTimeout(() => {
    if (pfadAusHash(location.hash) !== eigen) return;
    if (document.querySelector('.blatt-ebene')) return;
    geheZu(ziel, {}, { ersetzen: true });
  }, ABGANG_PRUEFEN_MS);
}

/** Zum Ziel: einen Schritt zurück, wenn es direkt davor liegt, sonst den Eintrag ersetzen. */
function geheZuZiel(ziel: string): void {
  // Während der Tour steuert sie den Verlauf selbst (sie hört auf die Zurück-Taste).
  if (!tourLaeuft.value && pfadDavor() === ziel) {
    history.back();
    return;
  }
  geheZu(ziel, {}, { ersetzen: true });
}
