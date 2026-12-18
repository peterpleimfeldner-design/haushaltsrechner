/**
 * Geführte Tour (Teil 3, 3.11). Welle 3, Agent 3G. Bildschirme nutzen nur `starte` und `ANKER`.
 *
 * `starte()` schaltet auf die Vorführ-Quelle um (`zustand/quelle.ts`); ab da sperren API-Client, Datenbank und
 * Warteschlange jeden Zugriff. `beende()` verwirft die Vorführung, lädt die eigenen Daten, setzt den Merker
 * „Tour gesehen“ und kehrt zum Ausgangsbildschirm zurück (ohne Anmeldung: zum Anmelde-Bildschirm).
 * Die Oberfläche dazu liefert `TourEbene` (`tour/TourEbene.tsx`), das Blatt „Willkommen“ `tour/Willkommen.tsx`.
 */
import { computed, signal } from '@preact/signals';
import { leseEinstellungen, aendereEinstellungen, TOUR_VERSION, type Einstellungen } from '../einstellungen/index';
import { aktuellerPfad, geheZu } from '../router';
import { aktiveQuelle, namen, person, quellenArt } from '../zustand/index';
import { beendeVorfuehrung, starteVorfuehrung } from '../zustand/quelle';
import { finde, istEigenerKlick, oeffneNeu, warteAuf, wechsle } from './buehne';
import { SCHRITTE, schrittIndex, type Schritt, type TourKontext } from './schritte';

export { ANKER } from './anker';
export { SCHRITTE, type Schritt } from './schritte';

/** Wahr, solange die Tour läuft. */
export const laeuft = signal(false);
/** Vorführung ohne Tour („Mit Beispieldaten ausprobieren“). */
export const freieVorfuehrung = signal(false);
/** Nummer des aktuellen Schritts, ab 0. */
export const schrittNr = signal(0);
/** Wahr, wenn der Schritt vorbereitet ist und die Sprechblase stehen darf. */
export const bereit = signal(false);
/** Ziel des aktuellen Schritts; `null` = Sprechblase in der Mitte. */
export const ziel = signal<HTMLElement | null>(null);
/** Frage „Tour beenden?“ (Zurück im ersten Schritt). */
export const fragtBeenden = signal(false);

export const aktuellerSchritt = computed<Schritt>(() => SCHRITTE[schrittNr.value] ?? SCHRITTE[0]!);

const kontext: TourKontext = { namen: { A: 'A', B: 'B' }, person: 'A', merker: new Set() };
let startOrt = '/';
let ohneAnmeldung = false;
let wechselNr = 0;
let laufenderWechsel: Promise<void> = Promise.resolve();
let interagiert = false;
let abbau: (() => void) | null = null;
/**
 * Was die Vorführung am Gerät verstellen kann, ohne dass es gemeint ist: Ansicht und Filter der Auswertung
 * (Schritt 14 setzt „Lebensmittel dieses Jahr“) und die Merker der Zusatzfunktionen (weggetippte Karten).
 * Beim Beenden kommt der Stand von vorher zurück. Das Aussehen bleibt, wie in der Tour gewählt.
 */
let vorher: Pick<Einstellungen, 'auswertung' | 'zusatz'> | null = null;

/** Text des aktuellen Schritts mit den Namen der Vorführung. */
export function schrittText(s: Schritt = aktuellerSchritt.value): string {
  return s.text(kontext);
}

/** Wartet, bis der laufende Schrittwechsel fertig ist (für Tests und den Zusammenbau). */
export async function tourBereit(): Promise<void> {
  let vorher: Promise<void> | null = null;
  while (vorher !== laufenderWechsel) {
    vorher = laufenderWechsel;
    await vorher;
  }
}

function merkeGesehen(): void {
  aendereEinstellungen((e) => ({ ...e, tour: { gesehen_version: TOUR_VERSION, am: new Date().toISOString() } }));
}

/** Soll das Blatt „Willkommen“ erscheinen? (Merker leer oder kleiner als `TOUR_VERSION`.) */
export function sollWillkommenZeigen(): boolean {
  if (laeuft.value || quellenArt.value === 'vorfuehrung') return false;
  const v = leseEinstellungen().tour.gesehen_version;
  return v === null || v < TOUR_VERSION;
}

/** „Später“ im Blatt „Willkommen“: Merker setzen, das Blatt kommt nicht von selbst wieder. */
export function spaeter(): void {
  merkeGesehen();
}

async function bereiteVor(nr: number, meine: number): Promise<void> {
  const s = SCHRITTE[nr]!;
  try {
    if (s.neuOeffnen) await oeffneNeu(s.route);
    else wechsle(s.route);
    if (s.anker) await warteAuf(s.anker);
    if (meine !== wechselNr) return;
    if (s.vorbereiten) await s.vorbereiten(kontext);
  } catch {
    // Die Tour bleibt nie hängen: Was nicht klappt, wird übersprungen.
  }
  if (meine !== wechselNr) return;
  ziel.value = s.anker ? finde(s.anker) : null;
  bereit.value = true;
}

function gehe(nr: number): Promise<void> {
  const meine = ++wechselNr;
  bereit.value = false;
  fragtBeenden.value = false;
  interagiert = false;
  ziel.value = null;
  schrittNr.value = Math.max(0, Math.min(SCHRITTE.length - 1, nr));
  laufenderWechsel = bereiteVor(schrittNr.value, meine);
  return laufenderWechsel;
}

/** „Weiter“: führt den Handgriff aus, wenn man ihn nicht selbst gemacht hat, und geht zum nächsten Schritt. */
export async function weiter(): Promise<void> {
  if (!laeuft.value) return;
  await tourBereit();
  const nr = schrittNr.value;
  const s = SCHRITTE[nr]!;
  if (nr === SCHRITTE.length - 1) return beende();
  if (!interagiert && s.ausfuehren) {
    bereit.value = false;
    try {
      await s.ausfuehren(kontext);
    } catch {
      // weiter ohne den Handgriff
    }
  }
  if (laeuft.value && schrittNr.value === nr) await gehe(nr + 1);
}

/** Einen Schritt zurück; im ersten Schritt fragt die Tour „Tour beenden?“. */
export async function zurueck(): Promise<void> {
  if (!laeuft.value) return;
  if (fragtBeenden.value) {
    fragtBeenden.value = false;
    return;
  }
  if (schrittNr.value === 0) {
    fragtBeenden.value = true;
    return;
  }
  await gehe(schrittNr.value - 1);
}

/** Antwort auf „Tour beenden?“: weitermachen. */
export function nichtBeenden(): void {
  fragtBeenden.value = false;
}

function imZiel(el: Element, s: Schritt): boolean {
  const z = s.anker ? finde(s.anker) : null;
  if (z && z.contains(el)) return true;
  return (s.erlaubt ?? []).some((sel) => !!el.closest(sel));
}

/** Klicksperre: Außerhalb des Ziels sind Tipps wirkungslos, damit man sich nicht verirrt. */
function beiKlick(e: MouseEvent): void {
  if (!laeuft.value || istEigenerKlick()) return;
  const el = e.target instanceof Element ? e.target : null;
  if (!el || el.closest('.tour-ebene')) return;
  const s = aktuellerSchritt.value;
  if (!bereit.value || !imZiel(el, s)) {
    e.preventDefault();
    e.stopImmediatePropagation();
    return;
  }
  interagiert = true;
  const nr = schrittNr.value;
  if (s.faengtKlick) {
    e.preventDefault();
    e.stopImmediatePropagation();
    bereit.value = false;
    laufenderWechsel = (async () => {
      try {
        await s.ausfuehren?.(kontext);
      } catch {
        // weiter
      }
      if (laeuft.value && schrittNr.value === nr) await gehe(nr + 1);
    })();
    return;
  }
  if (s.handgriff === 'tippen') {
    // Der Bildschirm verarbeitet den Tipp zuerst, danach geht die Tour weiter.
    setTimeout(() => {
      if (laeuft.value && schrittNr.value === nr) void gehe(nr + 1);
    }, 0);
  }
}

/** Zurück-Taste von Android: ein eigener Verlaufseintrag fängt sie ab (gleicher Pfad = Zurück gedrückt). */
let letzterHash = '';
function sichereVerlauf(): void {
  letzterHash = location.hash;
  history.pushState({ ...((history.state as object | null) ?? {}), tour: true }, '');
}
function beiZurueckTaste(e: PopStateEvent): void {
  if (!laeuft.value) return;
  const state = e.state as { tour?: boolean } | null;
  if (location.hash === letzterHash && !state?.tour) {
    void zurueck();
    sichereVerlauf();
  } else {
    letzterHash = location.hash;
  }
}

function baueAuf(): void {
  abbau?.();
  document.addEventListener('click', beiKlick, true);
  window.addEventListener('popstate', beiZurueckTaste);
  sichereVerlauf();
  abbau = () => {
    document.removeEventListener('click', beiKlick, true);
    window.removeEventListener('popstate', beiZurueckTaste);
    abbau = null;
  };
}

async function betrete(): Promise<void> {
  if (quellenArt.value !== 'vorfuehrung') {
    startOrt = aktuellerPfad.value;
    ohneAnmeldung = aktiveQuelle() === null;
    const e = leseEinstellungen();
    vorher = { auswertung: e.auswertung, zusatz: e.zusatz };
    await starteVorfuehrung();
  }
  kontext.namen = { ...namen.value };
  kontext.person = person.value;
}

/** Startet die Tour im Vorführmodus, wahlweise bei einem bestimmten Schritt (`id` aus `schritte.ts`). */
export async function starte(ab_schritt?: string): Promise<void> {
  await betrete();
  freieVorfuehrung.value = false;
  kontext.merker.clear();
  if (!laeuft.value) {
    laeuft.value = true;
    baueAuf();
  }
  const nr = ab_schritt ? schrittIndex(ab_schritt) : 0;
  await gehe(nr < 0 ? 0 : nr);
}

/** „Mit Beispieldaten ausprobieren“: Vorführmodus ohne Tour. „Beenden“ (`beende`) führt zurück. */
export async function probiereAus(): Promise<void> {
  if (laeuft.value) return;
  await betrete();
  freieVorfuehrung.value = true;
  wechsle('/');
}

/**
 * Ende der Tour mit „Weiter umsehen“: Die Tour hört auf, die Beispieldaten bleiben (freie Vorführung).
 * „Beenden“ im Band (`beende`) führt später zu den eigenen Daten zurück.
 */
export async function bleibeBeiBeispieldaten(): Promise<void> {
  if (!laeuft.value) return;
  wechselNr++;
  laeuft.value = false;
  bereit.value = false;
  fragtBeenden.value = false;
  ziel.value = null;
  abbau?.();
  laufenderWechsel = Promise.resolve();
  merkeGesehen();
  freieVorfuehrung.value = true;
  wechsle('/');
}

/** Beendet die Tour und die Vorführung; die eigenen Daten kommen zurück. Das gewählte Aussehen bleibt. */
export async function beende(): Promise<void> {
  const warTour = laeuft.value;
  if (!warTour && quellenArt.value !== 'vorfuehrung') return;
  wechselNr++;
  laeuft.value = false;
  freieVorfuehrung.value = false;
  bereit.value = false;
  fragtBeenden.value = false;
  ziel.value = null;
  abbau?.();
  laufenderWechsel = Promise.resolve();
  if (warTour) merkeGesehen();
  await beendeVorfuehrung();
  if (vorher) {
    const alt = vorher;
    vorher = null;
    aendereEinstellungen((e) => ({ ...e, auswertung: alt.auswertung, zusatz: alt.zusatz }));
  }
  geheZu(ohneAnmeldung ? '/anmelden' : startOrt, {}, { ersetzen: true });
}
