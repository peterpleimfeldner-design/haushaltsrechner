/**
 * Bühne der Tour (Teil 3, 3.11): Die Tour bedient die echten Bildschirme so, wie ein Mensch es täte.
 * Sie findet Ziele über `data-tour`, tippt auf Knöpfe, schreibt in Felder und legt Dateien in ein Dateifeld.
 * Die Bildschirme kennen die Tour dadurch nicht. Jede Funktion wirft nie und wartet höchstens `ankerWarteMs`.
 *
 * Erwartungen an die Bildschirme (Zusammenbau, Welle 4):
 * - Knöpfe tragen ihren sichtbaren Text oder `aria-label` („1“, „Komma“, „Speichern“, „Nicht speichern“).
 * - Im Ziel `haendler` liegt ein `<input>`; die Vorschläge stehen in `.vorschlagsliste`.
 * - Im Ziel `foto` liegt ein `<input type="file">` (oder es ist auf dem Bildschirm das einzige).
 * - Das Ziel `betrag` (Prüfen) enthält ein `<input>` oder es gibt dort einen `Ziffernblock`.
 */
import { geheZu, aktuellerPfad } from '../router';
import type { AnkerName } from './anker';

export const einstellungenBuehne = {
  /** So lange wartet die Tour auf ein Ziel, bevor sie die Sprechblase in die Mitte stellt. */
  ankerWarteMs: 2000,
  /** Abstand der Prüfungen beim Warten. */
  takt_ms: 25,
};

/** Wahr, solange die Bühne selbst tippt (die Klicksperre der Tour lässt diese Klicks durch). */
let eigenerKlick = 0;
export function istEigenerKlick(): boolean {
  return eigenerKlick > 0;
}

export function warte(ms: number): Promise<void> {
  return new Promise((fertig) => setTimeout(fertig, ms));
}

export function finde(anker: AnkerName): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  return document.querySelector<HTMLElement>(`[data-tour="${anker}"]`);
}

/** Wartet, bis das Ziel im Dokument steht. `null`, wenn es nach der Wartezeit fehlt. */
export async function warteAuf(anker: AnkerName, ms = einstellungenBuehne.ankerWarteMs): Promise<HTMLElement | null> {
  const ende = Date.now() + ms;
  for (;;) {
    const el = finde(anker);
    if (el) return el;
    if (Date.now() >= ende) return null;
    await warte(einstellungenBuehne.takt_ms);
  }
}

/** Wartet, bis `pruefe()` wahr ist; liefert, ob es geklappt hat. */
export async function warteBis(pruefe: () => boolean, ms = einstellungenBuehne.ankerWarteMs): Promise<boolean> {
  const ende = Date.now() + ms;
  for (;;) {
    if (pruefe()) return true;
    if (Date.now() >= ende) return false;
    await warte(einstellungenBuehne.takt_ms);
  }
}

function nameVon(el: Element): string {
  return (el.getAttribute('aria-label') ?? el.textContent ?? '').replace(/\s+/g, ' ').trim();
}

const KNOPF = 'button, [role="button"], a[href], [role="radio"], [role="switch"], [role="option"]';

/** Knopf in `wurzel`, dessen Name genau `name` ist (sonst der erste, der `name` enthält). */
export function findeKnopf(wurzel: ParentNode, name: string): HTMLElement | null {
  const alle = [...wurzel.querySelectorAll<HTMLElement>(KNOPF)];
  if (wurzel instanceof HTMLElement && wurzel.matches(KNOPF)) alle.unshift(wurzel);
  return alle.find((k) => nameVon(k) === name) ?? alle.find((k) => nameVon(k).includes(name)) ?? null;
}

/** Klickt so, wie ein Finger es täte; die Klicksperre der Tour lässt den Klick durch. */
export function klicke(el: HTMLElement): void {
  eigenerKlick++;
  try {
    el.click();
  } finally {
    eigenerKlick--;
  }
}

/** Tippt auf das Ziel oder, mit `name`, auf den Knopf dieses Namens im Ziel. Liefert, ob es geklappt hat. */
export async function tippe(anker: AnkerName, name?: string): Promise<boolean> {
  const ziel = await warteAuf(anker);
  if (!ziel) return false;
  const knopf = name ? findeKnopf(ziel, name) : ziel.matches(KNOPF) ? ziel : (ziel.querySelector<HTMLElement>(KNOPF) ?? ziel);
  if (!knopf) return false;
  klicke(knopf);
  await warte(0);
  return true;
}

/** Tippt auf einen Knopf irgendwo im Dokument (z. B. einen Vorschlag unter dem Feld). */
export function tippeIrgendwo(name: string, innerhalb = 'body'): boolean {
  const wurzel = document.querySelector(innerhalb);
  const knopf = wurzel ? findeKnopf(wurzel, name) : null;
  if (!knopf) return false;
  klicke(knopf);
  return true;
}

function setzeWert(feld: HTMLInputElement, wert: string): void {
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(feld) as object, 'value')?.set;
  if (setter) setter.call(feld, wert);
  else feld.value = wert;
  feld.dispatchEvent(new Event('input', { bubbles: true }));
}

/** Schreibt Zeichen für Zeichen in das Feld im Ziel (damit Vorschläge erscheinen). */
export async function gibEin(anker: AnkerName, text: string): Promise<boolean> {
  const ziel = await warteAuf(anker);
  const feld = ziel ? (ziel.matches('input, textarea') ? (ziel as HTMLInputElement) : ziel.querySelector<HTMLInputElement>('input:not([type="file"]), textarea')) : null;
  if (!feld) return false;
  feld.focus();
  setzeWert(feld, '');
  for (let i = 1; i <= text.length; i++) {
    setzeWert(feld, text.slice(0, i));
    await warte(0);
  }
  feld.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}

/** Wert des Feldes im Ziel (leer, wenn es keines gibt). */
export function feldWert(anker: AnkerName): string {
  const ziel = finde(anker);
  const feld = ziel ? (ziel.matches('input, textarea') ? (ziel as HTMLInputElement) : ziel.querySelector<HTMLInputElement>('input:not([type="file"]), textarea')) : null;
  return feld?.value ?? '';
}

const TASTE: Record<string, string> = { ',': 'Komma' };

/**
 * Tippt einen Betrag wie „18,60“: über das Feld im Ziel, sonst über die Tasten eines Ziffernblocks im Ziel,
 * sonst über den ersten Ziffernblock auf dem Bildschirm.
 */
export async function tippeBetrag(anker: AnkerName, betrag: string): Promise<boolean> {
  const ziel = await warteAuf(anker);
  if (!ziel) return false;
  const feld = ziel.matches('input') ? (ziel as HTMLInputElement) : ziel.querySelector<HTMLInputElement>('input:not([type="file"])');
  if (feld) return gibEin(anker, betrag);
  const block = ziel.querySelector('.ziffernblock') ?? (ziel.matches('.ziffernblock, .ziffernblock-block') ? ziel : null) ?? document.querySelector('.ziffernblock') ?? ziel;
  for (const zeichen of betrag) {
    const knopf = findeKnopf(block, TASTE[zeichen] ?? zeichen);
    if (!knopf) return false;
    klicke(knopf);
    await warte(0);
  }
  return true;
}

/** Legt eine Datei in das Dateifeld im Ziel (oder das einzige auf dem Bildschirm) und meldet `change`. */
export async function legeDateiEin(anker: AnkerName, datei: File): Promise<boolean> {
  const ziel = await warteAuf(anker);
  const feld =
    (ziel?.matches('input[type="file"]') ? (ziel as HTMLInputElement) : ziel?.querySelector<HTMLInputElement>('input[type="file"]')) ??
    document.querySelector<HTMLInputElement>('input[type="file"]');
  if (!feld) return false;
  let gesetzt = false;
  try {
    if (typeof DataTransfer !== 'undefined') {
      const dt = new DataTransfer();
      dt.items.add(datei);
      feld.files = dt.files;
      gesetzt = feld.files?.[0] === datei || (feld.files?.length ?? 0) > 0;
    }
  } catch {
    gesetzt = false;
  }
  if (!gesetzt) {
    const liste = Object.assign([datei], { item: (i: number) => (i === 0 ? datei : null) });
    Object.defineProperty(feld, 'files', { configurable: true, get: () => liste });
  }
  feld.dispatchEvent(new Event('change', { bubbles: true }));
  feld.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
}

/** Wechselt den Bildschirm ohne neuen Verlaufseintrag. */
export function wechsle(pfad: string): void {
  if (aktuellerPfad.value === pfad) return;
  geheZu(pfad, {}, { ersetzen: true });
}

/** Schließt und öffnet einen Bildschirm neu (z. B. ein leeres Erfassen-Blatt). */
export async function oeffneNeu(pfad: string): Promise<void> {
  if (aktuellerPfad.value === pfad) {
    geheZu('/', {}, { ersetzen: true });
    await warte(einstellungenBuehne.takt_ms);
  }
  geheZu(pfad, {}, { ersetzen: true });
}
