/**
 * Hülle der App (Teil 3, 3.7 `Navigation`, 3.10; Zusammenbau Welle 4).
 *
 * - Oben die Bänder (`pwa/Baender`), darunter die Seite, unten die Navigation.
 * - Blatt-Routen (`blatt: true`, z. B. Erfassen, Eintrag) liegen über der zuletzt gezeigten Hauptseite;
 *   ohne vorherige Seite (Kurzbefehl, Link) liegt die Startseite darunter.
 * - Ohne Anmeldung führt jede Seite außer Anmelden und Hilfe zum Anmelde-Bildschirm. In der Vorführung
 *   (Tour, „Erst einmal ansehen“) ist alles erreichbar, auch ohne Anmeldung.
 * - Je einmal über allem: Tour (`TourEbene`), Tipps (`TippEbene`), Hilfe-Blatt (`HilfeBlatt`), Hinweis nach
 *   Aktionen (`Rueckmeldung`) und nach der ersten Anmeldung das Blatt „Willkommen“.
 * - Wechsel zwischen Hauptseiten blenden kurz über (M4, `bewegung/uebergang`).
 *
 * Die Hülle kennt keine Zusatzfunktion beim Namen.
 */
import { useComputed, useSignal, useSignalEffect } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { uebergang } from './bewegung/index';
import type { Erweiterung } from './erweiterungen/index';
import { konfig } from './konfig';
import { Baender } from './pwa/Baender';
import { aktuellerPfad, alleRouten, geheZu, neuOeffnen, passe, starteRouter, type Komponente, type Route } from './router';
import { ladeSeiteSicher } from './seitenladen';
import { HilfeBlatt } from './seiten/hilfe/blatt';
import { TippEbene } from './tipps/TippEbene';
import { freieVorfuehrung, laeuft as tourLaeuft } from './tour/index';
import { TourEbene } from './tour/TourEbene';
import { Willkommen } from './tour/Willkommen';
import { merkeHauptseite } from './ui/herkunft';
import { Navigation } from './ui/Navigation';
import { Rueckmeldung } from './ui/rueckmeldung';
import { gemeinsameEinstellungen, geladen, quellenArt } from './zustand/index';
import { zugriff } from './zustand/start';

function NichtGefunden() {
  return (
    <section class="seite">
      <h1>Diese Seite gibt es nicht</h1>
      <p>
        <a href="#/">Zur Startseite</a>
      </p>
    </section>
  );
}

export interface HuelleProps {
  erweiterungen: readonly Erweiterung[];
}

interface Gezeigt {
  pfad: string;
  Seite: Komponente;
  params: Record<string, string>;
  route: Route | null;
}

/** Wahr, wenn ohne Anmeldung nur Anmelden und Hilfe erreichbar sind. */
export function brauchtAnmeldung(route: Route | null): boolean {
  if (quellenArt.value === 'vorfuehrung') return false;
  if (zugriff.value !== 'abgemeldet' && zugriff.value !== 'kein_zugriff' && zugriff.value !== 'gedrosselt') return false;
  return !route?.ohneAnmeldung;
}

/** Navigation unten: nicht auf Anmelden und nicht, solange niemand angemeldet ist (außer in der Vorführung). */
export function zeigtNavigation(pfad: string): boolean {
  if (pfad === '/anmelden') return false;
  if (quellenArt.value === 'vorfuehrung') return true;
  return zugriff.value === 'angemeldet' || zugriff.value === 'unbekannt';
}

export function Huelle({ erweiterungen }: HuelleProps) {
  useEffect(() => starteRouter(), []);

  const routen = useComputed(() =>
    alleRouten(erweiterungen, gemeinsameEinstellungen.value as unknown as Record<string, string>, { entwicklung: konfig.entwicklung }),
  );
  const treffer = useComputed(() => passe(aktuellerPfad.value, routen.value));
  /** Zuletzt gezeigte Hauptseite (kein Blatt). */
  const haupt = useSignal<Gezeigt | null>(null);
  /** Gezeigte Blatt-Seite über der Hauptseite. */
  const blatt = useSignal<Gezeigt | null>(null);

  // Ohne Anmeldung zum Anmelde-Bildschirm.
  useSignalEffect(() => {
    const t = treffer.value;
    if (brauchtAnmeldung(t?.route ?? null)) geheZu('/anmelden', {}, { ersetzen: true });
  });

  useSignalEffect(() => {
    const t = treffer.value;
    const pfad = aktuellerPfad.value;
    if (!t) {
      blatt.value = null;
      haupt.value = { pfad, Seite: NichtGefunden, params: {}, route: null };
      return;
    }
    let aktuell = true;
    const istBlatt = !!t.route.blatt;
    void ladeSeiteSicher(t.route.seite).then(async (Seite) => {
      if (!aktuell) return;
      const neu: Gezeigt = { pfad, Seite, params: t.params, route: t.route };
      if (istBlatt) {
        // Darunter bleibt die letzte Hauptseite stehen; fehlt sie, die Startseite.
        if (!haupt.peek()) {
          const start = passe('/', routen.peek());
          if (start) {
            const S = await ladeSeiteSicher(start.route.seite);
            if (!aktuell) return;
            if (!haupt.peek()) haupt.value = { pfad: '/', Seite: S, params: {}, route: start.route };
          }
        }
        blatt.value = neu;
        return;
      }
      const vorher = haupt.peek();
      const wechsel = () => {
        // Die Überblendung ruft verzögert auf. Ist inzwischen eine andere Seite gewählt, nichts mehr tun;
        // sonst überschriebe die alte Seite die neue (Stabilitätstest 18.12.2026: Adresse „Start“, Seite „Einträge“).
        if (!aktuell) return;
        blatt.value = null;
        haupt.value = neu;
        merkeHauptseite(neu.pfad);
        // Neue Hauptseite beginnt oben (nicht beim Schließen eines Blatts über derselben Seite).
        if (vorher?.pfad !== neu.pfad && typeof window.scrollTo === 'function') {
          try {
            window.scrollTo(0, 0);
          } catch {
            // Testumgebung ohne Scrollen
          }
        }
      };
      // Überblenden nur zwischen verschiedenen Hauptseiten (M4), nicht beim ersten Zeichnen.
      if (vorher && vorher.route !== neu.route && !blatt.peek()) void uebergang(wechsel);
      else wechsel();
    });
    return () => {
      aktuell = false;
    };
  });

  const pfad = aktuellerPfad.value;
  const t = treffer.value;
  const H = haupt.value;
  const B = blatt.value;
  const hervorgehoben = t?.route.navigation;
  const nav = zeigtNavigation(pfad);
  const vorfuehrBand = tourLaeuft.value || freieVorfuehrung.value;
  const huelle = useRef<HTMLDivElement>(null);

  // Das Vorführ-Band der Tour steht fest oben; der Inhalt rückt um seine echte Höhe nach unten.
  useEffect(() => {
    const wurzel = huelle.current;
    if (!wurzel) return;
    if (!vorfuehrBand) {
      wurzel.style.removeProperty('--band-hoehe');
      return;
    }
    const band = wurzel.querySelector<HTMLElement>('.tour-band');
    if (!band || typeof ResizeObserver === 'undefined') return;
    const miss = () => wurzel.style.setProperty('--band-hoehe', `${Math.ceil(band.getBoundingClientRect().height)}px`);
    miss();
    const beobachter = new ResizeObserver(miss);
    beobachter.observe(band);
    return () => beobachter.disconnect();
  }, [vorfuehrBand]);

  const willkommen = pfad === '/' && zugriff.value === 'angemeldet' && quellenArt.value === 'echt' && geladen.value;

  return (
    <div ref={huelle} class="huelle" data-navigation={nav ? 'ja' : 'nein'} data-vorfuehrung={vorfuehrBand ? 'ja' : 'nein'}>
      <Baender ohneVorfuehrung={vorfuehrBand} />
      <main class="huelle-inhalt" id="inhalt">
        {H ? <H.Seite key={H.pfad} params={H.params} /> : null}
        {B && B.pfad === pfad ? <B.Seite key={`${B.pfad}#${neuOeffnen.value}`} params={B.params} /> : null}
      </main>
      {nav ? <Navigation aktiv={hervorgehoben} /> : null}
      <Rueckmeldung />
      {willkommen ? <Willkommen /> : null}
      <HilfeBlatt />
      <TippEbene />
      <TourEbene />
    </div>
  );
}
