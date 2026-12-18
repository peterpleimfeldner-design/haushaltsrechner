/**
 * Kleiner Hash-Router (Befund B18: GitHub Pages kennt keine Umleitung für Unterseiten).
 * Die Routentabelle ist Vertrag: Nach Welle 0 ändert sie nur die Koordination.
 * Seiten werden per `import()` geladen; Zusatzfunktionen bringen ihre Routen über `erweiterungen/` mit.
 */
import { signal } from '@preact/signals';
import type { ComponentType } from 'preact';
import type { Einstellungen } from '@haushalt/shared/typen';
import type { Erweiterung } from './erweiterungen/index';

/** Was jede Seite bekommt. */
export interface SeitenProps {
  /** Werte der Platzhalter im Pfad, z. B. `{ id: '…' }` bei `/eintrag/:id`. */
  params: Record<string, string>;
}

export type Komponente<P = SeitenProps> = ComponentType<P>;

/** Punkte der Navigation unten (Teil 3, 3.7 `Navigation`). */
export type NavPunkt = 'start' | 'eintraege' | 'plus' | 'pruefen' | 'auswertung';

export interface Route {
  /** z. B. `/eintrag/:id`. Platzhalter beginnen mit `:` und stehen für genau einen Abschnitt. */
  pfad: string;
  /** Lädt die Seite erst bei Bedarf (eigener Bündelteil). */
  seite: () => Promise<Komponente>;
  /** Welcher Navigationspunkt auf dieser Seite hervorgehoben ist. */
  navigation?: NavPunkt;
  /** Seite ist ein Blatt von unten (Erfassen, Eintrag); die Zurück-Taste schließt es. */
  blatt?: boolean;
  /** Erreichbar ohne Anmeldung. */
  ohneAnmeldung?: boolean;
  /** Nur im Entwicklungsmodus (Galerie). */
  nurEntwicklung?: boolean;
}

const lade = (laden: () => Promise<{ default: Komponente }>) => () => laden().then((m) => m.default);

/** Routen des Grundumfangs (Teil 3, 3.10). */
export const GRUND_ROUTEN: readonly Route[] = [
  { pfad: '/', seite: lade(() => import('./seiten/start/index')), navigation: 'start' },
  { pfad: '/anmelden', seite: lade(() => import('./seiten/anmelden/index')), ohneAnmeldung: true },
  { pfad: '/eintraege', seite: lade(() => import('./seiten/eintraege/index')), navigation: 'eintraege' },
  { pfad: '/erfassen', seite: lade(() => import('./seiten/erfassen/index')), navigation: 'plus', blatt: true },
  { pfad: '/eintrag/:id', seite: lade(() => import('./seiten/eintrag/index')), navigation: 'eintraege', blatt: true },
  { pfad: '/pruefen', seite: lade(() => import('./seiten/pruefen/index')), navigation: 'pruefen' },
  { pfad: '/abrechnung', seite: lade(() => import('./seiten/abrechnung/index')), navigation: 'start' },
  { pfad: '/abrechnung/:id', seite: lade(() => import('./seiten/abrechnung/index')), navigation: 'start' },
  { pfad: '/auswertung', seite: lade(() => import('./seiten/auswertung/index')), navigation: 'auswertung' },
  { pfad: '/export', seite: lade(() => import('./seiten/export/index')) },
  { pfad: '/mehr', seite: lade(() => import('./seiten/mehr/index')) },
  { pfad: '/mehr/:unterseite', seite: lade(() => import('./seiten/mehr/index')) },
  { pfad: '/hilfe', seite: lade(() => import('./seiten/hilfe/index')), ohneAnmeldung: true },
  { pfad: '/hilfe/:thema', seite: lade(() => import('./seiten/hilfe/index')), ohneAnmeldung: true },
  { pfad: '/galerie', seite: lade(() => import('./seiten/galerie/index')), ohneAnmeldung: true, nurEntwicklung: true },
];

/** Pfad aus `location.hash`: ohne `#`, ohne Abfrage, ohne Schrägstrich am Ende, immer mit führendem `/`. */
export function pfadAusHash(hash: string): string {
  let pfad = hash.startsWith('#') ? hash.slice(1) : hash;
  const frage = pfad.indexOf('?');
  if (frage >= 0) pfad = pfad.slice(0, frage);
  if (!pfad.startsWith('/')) pfad = `/${pfad}`;
  if (pfad.length > 1 && pfad.endsWith('/')) pfad = pfad.slice(0, -1);
  return pfad;
}

export interface RoutenTreffer {
  route: Route;
  params: Record<string, string>;
}

/** Erste Route, die genau passt. */
export function passe(pfad: string, routen: readonly Route[]): RoutenTreffer | null {
  const teile = pfad.split('/').filter(Boolean);
  for (const route of routen) {
    const muster = route.pfad.split('/').filter(Boolean);
    if (muster.length !== teile.length) continue;
    const params: Record<string, string> = {};
    let passt = true;
    for (let i = 0; i < muster.length; i++) {
      const m = muster[i]!;
      const t = teile[i]!;
      if (m.startsWith(':')) {
        try {
          params[m.slice(1)] = decodeURIComponent(t);
        } catch {
          passt = false;
          break;
        }
      } else if (m !== t) {
        passt = false;
        break;
      }
    }
    if (passt) return { route, params };
  }
  return null;
}

/** Hash für einen Pfad mit Platzhaltern, z. B. `hashFuer('/eintrag/:id', { id })`. */
export function hashFuer(pfad: string, params: Record<string, string> = {}): string {
  const teile = pfad.split('/').map((teil) => {
    if (!teil.startsWith(':')) return teil;
    const wert = params[teil.slice(1)];
    if (wert === undefined) throw new Error(`hashFuer: Parameter ${teil} fehlt für ${pfad}`);
    return encodeURIComponent(wert);
  });
  return `#${teile.join('/') || '/'}`;
}

/** Grundrouten plus Routen der aktiven Erweiterungen; die Galerie nur im Entwicklungsmodus. */
export function alleRouten(
  liste: readonly Erweiterung[],
  einstellungen: Einstellungen | Record<string, string>,
  opt: { entwicklung: boolean },
): Route[] {
  const grund = GRUND_ROUTEN.filter((r) => opt.entwicklung || !r.nurEntwicklung);
  const zusatz = liste.filter((e) => e.aktiv(einstellungen)).flatMap((e) => e.routen ?? []);
  return [...grund, ...zusatz.map((r) => ({ pfad: r.pfad, seite: r.seite }))];
}

// ───────────────────────── Laufzeit ─────────────────────────

/** Aktueller Pfad; folgt `hashchange`, sobald `starteRouter()` lief. */
export const aktuellerPfad = signal<string>(typeof location === 'undefined' ? '/' : pfadAusHash(location.hash));

let gestartet = false;

/** Merker im Verlaufseintrag: `hr` = Pfad, für den die App ihn gesehen hat, `von` = Pfad des Eintrags direkt davor. */
interface VerlaufsMerker {
  hr?: string;
  von?: string;
}

/**
 * Markiert einen neuen Verlaufseintrag. Neue Einträge (Link, `location.hash = …`) kommen ohne Zustand;
 * beim Zurück- oder Vorgehen ist der Merker schon da und bleibt unverändert.
 */
function markiere(von: string | null): void {
  try {
    const s = history.state as (VerlaufsMerker & Record<string, unknown>) | null;
    const hier = pfadAusHash(location.hash);
    if (s && typeof s === 'object' && s.hr === hier) return;
    const { von: _alt, ...rest } = (s ?? {}) as Record<string, unknown>;
    history.replaceState({ ...rest, hr: hier, ...(von !== null ? { von } : {}) }, '');
  } catch {
    // ohne Verlauf (Testumgebung) nichts zu merken
  }
}

/**
 * Pfad des Verlaufseintrags direkt vor diesem, wenn die App ihn kennt. Damit kann ein Blatt beim Schließen
 * mit einem Schritt zurück auf die Seite darunter gehen, statt den eigenen Eintrag durch dieselbe Seite zu
 * ersetzen (Befund 18.12.2026: danach brauchte die Zurück-Taste einen Tipp mehr).
 */
export function pfadDavor(): string | undefined {
  const s = history.state as VerlaufsMerker | null;
  return s && typeof s === 'object' && s.hr === pfadAusHash(location.hash) ? s.von : undefined;
}

/**
 * Zählt, wie oft eine Seite neu geöffnet werden soll, deren Adresse schon gilt (Tipp auf „+“, während die Adresse
 * noch auf „#/erfassen“ steht). Die Hülle baut die Blatt-Seite dann neu auf; ohne das geschah nichts.
 */
export const neuOeffnen = signal(0);

/** Hört auf `hashchange`. Mehrfacher Aufruf schadet nicht. */
export function starteRouter(): void {
  aktuellerPfad.value = pfadAusHash(location.hash);
  markiere(null);
  if (gestartet) return;
  gestartet = true;
  window.addEventListener('hashchange', () => {
    markiere(aktuellerPfad.peek());
    aktuellerPfad.value = pfadAusHash(location.hash);
  });
}

/** Wechselt die Seite. `ersetzen`: kein neuer Verlaufseintrag. */
export function geheZu(pfad: string, params: Record<string, string> = {}, opt: { ersetzen?: boolean } = {}): void {
  const hash = hashFuer(pfad, params);
  if (opt.ersetzen) {
    // Der Eintrag davor bleibt derselbe; der Merker zieht mit auf den neuen Pfad.
    const s = history.state as (VerlaufsMerker & Record<string, unknown>) | null;
    const merker = s && typeof s === 'object' && typeof s.hr === 'string' ? { ...s, hr: pfadAusHash(hash) } : s;
    history.replaceState(merker, '', hash);
    aktuellerPfad.value = pfadAusHash(hash);
  } else {
    location.hash = hash;
  }
}
