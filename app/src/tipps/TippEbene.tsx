/**
 * Sprechblase für den sichtbaren Tipp (Teil 3, 3.12). Sie sperrt nichts und hat keinen Knopf:
 * Der nächste Tipp irgendwohin oder 8 Sekunden lassen sie verschwinden.
 * Die Hülle zeigt `<TippEbene />` einmal über allen Bildschirmen (Zusammenbau, Welle 4).
 */
import { Sprechblase, type Rechteck } from '../ui/Sprechblase';
import { finde } from '../tour/buehne';
import { aktiverTipp, schliesseTipp } from './index';
import './tipps.css';

export function TippEbene() {
  const t = aktiverTipp.value;
  if (!t) return null;
  const el = t.anker ? finde(t.anker) : null;
  let ziel: Rechteck | undefined;
  if (el) {
    const r = el.getBoundingClientRect();
    ziel = { x: r.left, y: r.top, breite: r.width, hoehe: r.height };
  }
  return (
    <div class={ziel ? 'tipp-ebene' : 'tipp-ebene tipp-ebene-frei'} data-tipp={t.id}>
      <Sprechblase titel="Tipp" text={t.text} knoepfe={[]} ziel={ziel} onSchliessen={schliesseTipp} />
    </div>
  );
}
