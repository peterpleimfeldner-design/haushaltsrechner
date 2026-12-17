/**
 * Service Worker anmelden, Hinweis „Neue Version“, Manifest einbinden, Netz des Geräts beobachten
 * (Teil 1, 1.10 `pwa/`; Teil 3 „Überall gleich“). Welle 3, Agent 3E. Eingebunden wird alles in Welle 4
 * über `startePwa()` in `haupt.tsx`.
 *
 * Alle Adressen sind relativ zur Seite (`./sw.js`, Bereich `./`), damit es unter `/haushaltsrechner/`
 * auf GitHub Pages genauso klappt wie lokal.
 */
import { signal } from '@preact/signals';

/** Wahr, sobald der Service Worker eine neue Fassung vollständig bereitgelegt hat. */
export const neueVersionBereit = signal(false);

/** Netz laut Gerät (`navigator.onLine`, Ereignisse `online` und `offline`). */
export const geraetOnline = signal(typeof navigator === 'undefined' ? true : navigator.onLine !== false);

export const SW_DATEI = 'sw.js';
export const MANIFEST_DATEI = 'manifest.webmanifest';

type Nachricht = { art?: string; ok?: boolean };

export interface RegistrierOptionen {
  /** Standard: nur im gebauten Zustand (nicht unter `vite dev`). */
  aktiv?: boolean;
  /** Basis für `sw.js` und den Bereich; Standard `document.baseURI`. */
  basis?: string;
  /** Für Tests. */
  navigator?: Navigator;
  dokument?: Document;
}

let registrierung: ServiceWorkerRegistration | null = null;
let container: ServiceWorkerContainer | null = null;

function beiNachricht(e: MessageEvent<Nachricht>): void {
  if (e.data?.art === 'version_bereit') neueVersionBereit.value = true;
}

/** Bittet den Service Worker, nach einer neuen Fassung zu suchen. */
export function pruefeNeueVersion(): void {
  const sw = registrierung?.active ?? container?.controller ?? null;
  sw?.postMessage({ art: 'pruefe' });
}

/**
 * Meldet den Service Worker an. Liefert `null`, wenn der Browser keinen kennt, im Entwicklungsmodus
 * oder wenn die Anmeldung scheitert (die App läuft dann ohne Offline-Start weiter).
 */
export async function registriereServiceWorker(opt: RegistrierOptionen = {}): Promise<ServiceWorkerRegistration | null> {
  const aktiv = opt.aktiv ?? import.meta.env.PROD;
  const nav = opt.navigator ?? (typeof navigator === 'undefined' ? undefined : navigator);
  const dok = opt.dokument ?? (typeof document === 'undefined' ? undefined : document);
  if (!aktiv || !nav || !('serviceWorker' in nav) || !nav.serviceWorker) return null;
  const basis = opt.basis ?? dok?.baseURI ?? '';
  try {
    container = nav.serviceWorker;
    container.addEventListener('message', beiNachricht as EventListener);
    registrierung = await container.register(new URL(SW_DATEI, basis).href, { scope: new URL('./', basis).href });
    pruefeNeueVersion();
    dok?.addEventListener('visibilitychange', () => {
      if (dok.visibilityState === 'visible') pruefeNeueVersion();
    });
    return registrierung;
  } catch {
    return null;
  }
}

/**
 * Band „Neue Version. Jetzt laden“: übernimmt die bereitliegende Fassung und lädt die Seite neu.
 * Nur auf ausdrücklichen Wunsch aufrufen (nie, solange ein Blatt offen ist).
 */
export async function ladeNeueVersion(opt: { neuLaden?: () => void; wartezeit_ms?: number } = {}): Promise<void> {
  const neuLaden = opt.neuLaden ?? (() => location.reload());
  const sw = container?.controller ?? registrierung?.active ?? null;
  if (sw && typeof MessageChannel !== 'undefined') {
    await new Promise<void>((fertig) => {
      const kanal = new MessageChannel();
      const uhr = setTimeout(fertig, opt.wartezeit_ms ?? 3000);
      kanal.port1.onmessage = () => {
        clearTimeout(uhr);
        fertig();
      };
      sw.postMessage({ art: 'aktiviere' }, [kanal.port2]);
    });
  }
  neueVersionBereit.value = false;
  neuLaden();
}

/**
 * Hängt `<link rel="manifest">` und das Symbol für iOS an, falls `index.html` sie nicht schon hat.
 * (Die Links gehören eigentlich in `index.html`; die ist Vertrag der Koordination.)
 */
export function bindeManifestEin(dok: Document = document): void {
  if (!dok.head.querySelector('link[rel="manifest"]')) {
    const link = dok.createElement('link');
    link.rel = 'manifest';
    link.href = MANIFEST_DATEI;
    dok.head.append(link);
  }
  if (!dok.head.querySelector('link[rel="apple-touch-icon"]')) {
    const link = dok.createElement('link');
    link.rel = 'apple-touch-icon';
    link.href = 'icons/apple-touch-180.png';
    dok.head.append(link);
  }
  if (!dok.head.querySelector('link[rel="icon"]')) {
    const link = dok.createElement('link');
    link.rel = 'icon';
    link.type = 'image/svg+xml';
    link.href = 'favicon.svg';
    dok.head.append(link);
  }
}

let netzBeobachtet = false;

/** Folgt `online` und `offline` des Geräts. Mehrfacher Aufruf schadet nicht. */
export function beobachteNetz(fenster: Window = window): void {
  geraetOnline.value = fenster.navigator.onLine !== false;
  if (netzBeobachtet) return;
  netzBeobachtet = true;
  fenster.addEventListener('online', () => {
    geraetOnline.value = true;
  });
  fenster.addEventListener('offline', () => {
    geraetOnline.value = false;
  });
}

/** Alles zusammen für `haupt.tsx` (Welle 4): Manifest, Netz, Service Worker. */
export function startePwa(opt: RegistrierOptionen = {}): Promise<ServiceWorkerRegistration | null> {
  if (typeof document !== 'undefined') bindeManifestEin(opt.dokument ?? document);
  if (typeof window !== 'undefined') beobachteNetz();
  return registriereServiceWorker(opt);
}

/** Nur für Tests. */
export function setzePwaZurueck(): void {
  registrierung = null;
  container = null;
  netzBeobachtet = false;
  neueVersionBereit.value = false;
  geraetOnline.value = true;
}
