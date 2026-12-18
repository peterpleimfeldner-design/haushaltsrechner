/**
 * Seiten sicher nachladen. Nach einer neuen Fassung kann ein Bündelteil der alten Fassung fehlen
 * (der Service Worker hat die Hülle getauscht, der Server hat die alten Dateien nicht mehr).
 * Dann bleibt die App nicht stehen: ein zweiter Versuch, sonst einmal die neue Fassung laden,
 * und wenn auch das nicht hilft, eine Seite mit „Neu laden“.
 */
import type { Komponente } from './router';

const SCHLUESSEL = 'hr.neu_geladen_am';
/** Innerhalb dieser Zeit nach einem Neuladen nicht noch einmal neu laden (keine Schleife). */
const SPERRE_MS = 60_000;

export interface LadeOptionen {
  /** Lädt die neue Fassung und die Seite neu (Standard: `ladeNeueVersion` aus `pwa`). */
  neuLaden?: () => void | Promise<void>;
  jetzt?: () => number;
  speicher?: Pick<Storage, 'getItem' | 'setItem'> | null;
}

function sitzungsSpeicher(): Pick<Storage, 'getItem' | 'setItem'> | null {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage;
  } catch {
    return null;
  }
}

/** Darf jetzt neu geladen werden? Merkt sich den Zeitpunkt, damit es keine Schleife gibt. */
export function darfNeuLaden(opt: LadeOptionen = {}): boolean {
  const speicher = opt.speicher === undefined ? sitzungsSpeicher() : opt.speicher;
  const jetzt = (opt.jetzt ?? Date.now)();
  if (!speicher) return false;
  const gemerkt = speicher.getItem(SCHLUESSEL);
  const zuletzt = gemerkt === null ? NaN : Number(gemerkt);
  if (Number.isFinite(zuletzt) && jetzt - zuletzt < SPERRE_MS) return false;
  speicher.setItem(SCHLUESSEL, String(jetzt));
  return true;
}

async function standardNeuLaden(): Promise<void> {
  const { ladeNeueVersion } = await import('./pwa/registrierung');
  await ladeNeueVersion();
}

/** Seite, wenn auch nach dem Neuladen nichts ging. */
export function LadeFehler() {
  return (
    <section class="seite">
      <h1>Diese Seite ließ sich nicht laden</h1>
      <p>Vermutlich gibt es gerade eine neue Version der App. Lade die App neu.</p>
      <p>
        <button type="button" class="knopf" data-art="haupt" onClick={() => location.reload()}>
          Neu laden
        </button>
      </p>
      <p>
        <a href="#/">Zur Startseite</a>
      </p>
    </section>
  );
}

/** Wie `route.seite()`, aber ohne Hängenbleiben. */
export async function ladeSeiteSicher(laden: () => Promise<Komponente>, opt: LadeOptionen = {}): Promise<Komponente> {
  try {
    return await laden();
  } catch {
    // zweiter Versuch (kurzer Netzaussetzer)
  }
  try {
    return await laden();
  } catch {
    if (darfNeuLaden(opt)) {
      await (opt.neuLaden ?? standardNeuLaden)();
    }
    return LadeFehler;
  }
}

/**
 * Fängt fehlgeschlagene Nachladungen außerhalb der Seiten ab (Bausteine von Zusatzfunktionen, Excel).
 * Vite meldet sie als `vite:preloadError`; dann einmal die neue Fassung laden.
 */
export function fangeLadefehlerAb(fenster: Window = window, opt: LadeOptionen = {}): void {
  fenster.addEventListener('vite:preloadError', (ereignis) => {
    if (!darfNeuLaden(opt)) return;
    ereignis.preventDefault();
    void (opt.neuLaden ?? standardNeuLaden)();
  });
}
