/**
 * Brücke der Bausteine zu `bewegung/` (Teil 3, 3.5). Die Bausteine rufen nur diese Funktionen.
 *
 * `data-bewegung="aus"` am `<html>` gilt immer (BW6). Sonst entscheidet `bewegungErlaubt()` aus
 * `bewegung/`. Solange diese Funktion noch der Rumpf aus Welle 0 ist (`NichtUmgesetzt`), gilt
 * ein kleiner Ersatz: `prefers-reduced-motion` abfragen bzw. selbst hochzählen.
 */
import { NichtUmgesetzt } from '@haushalt/shared/nicht-umgesetzt';
import { bewegungErlaubt, zaehleHoch } from '../bewegung/index';

function attributAus(): boolean {
  return typeof document !== 'undefined' && document.documentElement.dataset.bewegung === 'aus';
}

function ersatzErlaubt(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Wahr, wenn Bausteine sich bewegen dürfen. */
export function darfBewegen(): boolean {
  if (attributAus()) return false;
  try {
    return bewegungErlaubt();
  } catch (fehler) {
    if (fehler instanceof NichtUmgesetzt) return ersatzErlaubt();
    throw fehler;
  }
}

/** Verlauf „am Ende langsamer“ (M3). */
function abbremsen(t: number): number {
  return 1 - (1 - t) ** 3;
}

function ersatzZaehlen(von: number, bis: number, schritt: (wert: number) => void, dauer_ms: number): () => void {
  const start = Date.now();
  let abgebrochen = false;
  let uhr: ReturnType<typeof setTimeout> | undefined;
  const tick = () => {
    if (abgebrochen) return;
    const t = Math.min(1, (Date.now() - start) / dauer_ms);
    schritt(t >= 1 ? bis : Math.round(von + (bis - von) * abbremsen(t)));
    if (t < 1) uhr = setTimeout(tick, 16);
  };
  uhr = setTimeout(tick, 16);
  return () => {
    abgebrochen = true;
    if (uhr !== undefined) clearTimeout(uhr);
  };
}

/**
 * Zählt von `von` nach `bis` (M3) und ruft `schritt` je Bild; der letzte Aufruf ist genau `bis`.
 * Ohne Bewegung sofort mit dem Endwert. Liefert eine Abbruchfunktion.
 */
export function zaehle(von: number, bis: number, schritt: (wert: number) => void, dauer_ms = 500): () => void {
  if (!darfBewegen() || von === bis) {
    schritt(bis);
    return () => {};
  }
  try {
    return zaehleHoch(von, bis, schritt, dauer_ms);
  } catch (fehler) {
    if (fehler instanceof NichtUmgesetzt) return ersatzZaehlen(von, bis, schritt, dauer_ms);
    throw fehler;
  }
}
