/**
 * Einzige Stelle für Bewegung und Haptik (Teil 3, 3.5). Kein Bildschirm ruft `startViewTransition`
 * oder `vibrate` direkt auf (Test BW5). So gibt es genau eine Stelle zum Abschalten und zum Testen.
 */
import { beobachteEinstellungen, leseEinstellungen } from '../einstellungen/index';

const ABFRAGE_WENIG_BEWEGUNG = '(prefers-reduced-motion: reduce)';

/** Dauer des Hochzählens (M3), gleich `--dauer-zaehlen`. */
export const DAUER_ZAEHLEN_MS = 500;

function medium(abfrage: string): MediaQueryList | null {
  return typeof matchMedia === 'function' ? matchMedia(abfrage) : null;
}

/** Falsch bei `prefers-reduced-motion` oder der Einstellung „Bewegung reduzieren“. */
export function bewegungErlaubt(): boolean {
  if (medium(ABFRAGE_WENIG_BEWEGUNG)?.matches) return false;
  return !leseEinstellungen().bewegung_reduzieren;
}

/** Wünscht das Handy selbst wenig Bewegung? (Für den Satz unter „Mehr → Darstellung“.) */
export function handyWillWenigBewegung(): boolean {
  return medium(ABFRAGE_WENIG_BEWEGUNG)?.matches === true;
}

/** Setzt `data-bewegung="an"` oder `"aus"` am `<html>`; die Dauer-Tokens hängen daran. */
export function wendeBewegungAn(): void {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-bewegung', bewegungErlaubt() ? 'an' : 'aus');
}

/**
 * Wendet die Bewegung an und folgt danach dem Handy und den Einstellungen.
 * Liefert eine Funktion zum Beenden.
 */
export function starteBewegung(): () => void {
  wendeBewegungAn();
  const mq = medium(ABFRAGE_WENIG_BEWEGUNG);
  const folge = (): void => wendeBewegungAn();
  mq?.addEventListener?.('change', folge);
  const stoppEinstellungen = beobachteEinstellungen(folge);
  return () => {
    mq?.removeEventListener?.('change', folge);
    stoppEinstellungen();
  };
}

const BILD_MS = 1000 / 60;

/** „Am Ende langsamer“: kubisches Ausklingen. */
function ausklingen(t: number): number {
  return 1 - (1 - t) ** 3;
}

/**
 * Läuft von `von` nach `bis` (M3) und ruft `schritt` je Bild mit ganzen Zahlen (Cent); der letzte
 * Aufruf ist genau `bis`. Ohne Bewegung oder bei gleichem Wert kommt sofort nur der Endwert.
 * `ansage` bekommt sofort und genau einmal den Endwert, für eine `aria-live`-Zone: Vorleseprogramme
 * hören nie die Zwischenwerte. Liefert eine Abbruchfunktion.
 */
export function zaehleHoch(
  von: number,
  bis: number,
  schritt: (wert: number) => void,
  dauer_ms: number = DAUER_ZAEHLEN_MS,
  ansage?: (endwert: number) => void,
): () => void {
  ansage?.(bis);
  if (von === bis || dauer_ms <= 0 || !bewegungErlaubt() || typeof requestAnimationFrame !== 'function') {
    schritt(bis);
    return () => undefined;
  }
  let start: number | null = null;
  let kennung: number | null = null;
  const bild = (jetzt: number): void => {
    // Das erste gezeichnete Bild zeigt schon einen Schritt (ein Bild ≈ 16 ms).
    if (start === null) start = jetzt - BILD_MS;
    const t = Math.min(1, (jetzt - start) / dauer_ms);
    if (t >= 1) {
      kennung = null;
      schritt(bis);
      return;
    }
    schritt(Math.round(von + (bis - von) * ausklingen(t)));
    kennung = requestAnimationFrame(bild);
  };
  kennung = requestAnimationFrame(bild);
  return () => {
    if (kennung !== null) cancelAnimationFrame(kennung);
    kennung = null;
  };
}

interface ViewTransitionArt {
  updateCallbackDone: Promise<void>;
  ready?: Promise<void>;
  finished?: Promise<void>;
  skipTransition?: () => void;
}

interface MitViewTransition {
  startViewTransition?: (aenderung: () => void) => ViewTransitionArt;
}

/**
 * Längste Wartezeit (ms) auf den Browser, bevor die Änderung ohne Überblenden geschieht. Der Browser hält die
 * Seite bis zum Rückruf eingefroren; auf langsamen Handys kam er im Test erst nach fast einer Sekunde.
 */
export const UEBERGANG_HOECHSTENS_MS = 300;

/**
 * Führt `aenderung` genau einmal aus (M4), mit View Transition, wenn vorhanden und erlaubt.
 * Das Versprechen erfüllt sich, sobald die Änderung geschehen ist, nicht erst nach dem Überblenden;
 * so verzögert der Übergang keine Eingabe.
 * Überspringt der Browser den Übergang (ein neuer beginnt), lehnen `ready` und `finished` ab; das ist
 * kein Fehler und wird hier abgefangen. Kommt der Rückruf nicht rechtzeitig, geschieht die Änderung ohne Übergang.
 */
export async function uebergang(aenderung: () => void): Promise<void> {
  let erledigt = false;
  const einmal = (): void => {
    if (erledigt) return;
    erledigt = true;
    aenderung();
  };
  const doc = typeof document === 'undefined' ? undefined : (document as unknown as MitViewTransition);
  if (!doc?.startViewTransition || !bewegungErlaubt()) {
    einmal();
    return;
  }
  let uhr: ReturnType<typeof setTimeout> | undefined;
  try {
    const vt = doc.startViewTransition.call(document, einmal);
    const still = () => undefined;
    vt.ready?.catch(still);
    vt.finished?.catch(still);
    const notfall = new Promise<void>((fertig) => {
      uhr = setTimeout(() => {
        if (!erledigt) {
          try {
            vt.skipTransition?.();
          } catch {
            // schon vorbei
          }
          einmal();
        }
        fertig();
      }, UEBERGANG_HOECHSTENS_MS);
    });
    await Promise.race([vt.updateCallbackDone, notfall]);
  } catch (fehler) {
    // Läuft schon ein Übergang oder lehnt der Browser ab: Änderung ohne Übergang.
    if (erledigt) throw fehler;
    einmal();
  } finally {
    if (uhr !== undefined) clearTimeout(uhr);
  }
}

const MUSTER: Record<'speichern' | 'abschliessen', number | number[]> = {
  speichern: 12,
  abschliessen: [12, 60, 12],
};

/** Kurzes Vibrieren (M5): `speichern` = 12 ms, `abschliessen` = [12, 60, 12]. Fehlt die Funktion, passiert nichts. */
export function haptik(art: 'speichern' | 'abschliessen'): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  if (!bewegungErlaubt()) return;
  try {
    navigator.vibrate(MUSTER[art]);
  } catch {
    // Manche Browser verweigern das Vibrieren ohne vorherige Berührung; das ist kein Fehler.
  }
}
