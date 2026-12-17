/**
 * Sprechblase für den sichtbaren Tipp (Teil 3, 3.12). Sie sperrt nichts und hat keinen Knopf:
 * Der nächste Tipp irgendwohin oder 8 Sekunden lassen sie verschwinden.
 * Die Hülle zeigt `<TippEbene />` einmal über allen Bildschirmen (Zusammenbau, Welle 4).
 * Rollt die Seite oder das Blatt, wandert die Blase mit ihrem Ziel mit.
 */
import { useEffect, useState } from 'preact/hooks';
import { Sprechblase, type Rechteck } from '../ui/Sprechblase';
import { finde } from '../tour/buehne';
import { aktiverTipp, schliesseTipp } from './index';
import './tipps.css';

/** Zeichnet neu, sobald irgendwo gerollt oder die Fenstergröße geändert wird (ein Mal je Bild). */
function useMitfuehren(aktiv: boolean): void {
  const [, setzeTakt] = useState(0);
  useEffect(() => {
    if (!aktiv) return;
    let bild = 0;
    const neu = () => {
      if (bild) return;
      bild = requestAnimationFrame(() => {
        bild = 0;
        setzeTakt((n) => n + 1);
      });
    };
    // `capture`: auch das Rollen im Blatt (eigener Rollbereich) kommt hier an.
    document.addEventListener('scroll', neu, { capture: true, passive: true });
    window.addEventListener('resize', neu);
    return () => {
      document.removeEventListener('scroll', neu, { capture: true });
      window.removeEventListener('resize', neu);
      if (bild) cancelAnimationFrame(bild);
    };
  }, [aktiv]);
}

/**
 * Liegt etwas über dem oberen Rand des Ziels (z. B. der Ziffernblock unten im Blatt über der Teilung)?
 * Dann wartet die Blase, bis man das Ziel ins Bild rollt; sonst zeigt sie auf etwas Unsichtbares und
 * verdeckt dabei den Ziffernblock.
 */
export function verdeckt(el: HTMLElement, r: DOMRect): boolean {
  if (typeof document.elementFromPoint !== 'function' || r.width === 0 || r.height === 0) return false;
  const x = Math.min(Math.max(r.left + r.width / 2, 0), window.innerWidth - 1);
  const y = Math.min(Math.max(r.top, 0) + Math.min(8, r.height / 2), window.innerHeight - 1);
  const oben = document.elementFromPoint(x, y);
  if (!oben) return false;
  return !el.contains(oben) && !oben.closest('.tipp-ebene');
}

export function TippEbene() {
  const t = aktiverTipp.value;
  useMitfuehren(!!t?.anker);
  if (!t) return null;
  const el = t.anker ? finde(t.anker) : null;
  let ziel: Rechteck | undefined;
  if (el) {
    const r = el.getBoundingClientRect();
    // Ziel aus dem Bild gerollt: Blase wartet unsichtbar, bis es zurückkommt (oder die Zeit abläuft).
    if (r.bottom < 0 || r.top > window.innerHeight || verdeckt(el, r)) return null;
    ziel = { x: r.left, y: r.top, breite: r.width, hoehe: r.height };
  }
  return (
    <div class={ziel ? 'tipp-ebene' : 'tipp-ebene tipp-ebene-frei'} data-tipp={t.id}>
      <Sprechblase titel="Tipp" text={t.text} knoepfe={[]} ziel={ziel} lage={t.lage ?? 'auto'} onSchliessen={schliesseTipp} />
    </div>
  );
}
