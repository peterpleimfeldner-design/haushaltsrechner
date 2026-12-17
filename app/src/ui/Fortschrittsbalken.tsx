/**
 * `Fortschrittsbalken` (Teil 3, 3.7): Balken bis zu einer Zielmarke, einfarbig oder mit zwei
 * Beiträgen in den Personenfarben (Team-Ziele). Zustände leer, teilweise, erreicht.
 */
import { zeigeBetrag } from '@haushalt/shared/geld';
import type { Namen } from '@haushalt/shared/typen';
import { prozent, vorlesbar } from './format';
import { Symbol } from './Symbol';

export interface FortschrittsbalkenProps {
  wert: number;
  ziel: number;
  beschriftung: string;
  /** Zwei Beiträge (Summe = `wert`); dann zweifarbig. */
  beitraege?: { a: number; b: number };
  namen?: Namen;
  /** Anzeige eines Werts; Standard: Betrag in Euro. */
  zeige?: (n: number) => string;
}

export function Fortschrittsbalken({ wert, ziel, beschriftung, beitraege, namen, zeige = zeigeBetrag }: FortschrittsbalkenProps) {
  const zustand = wert <= 0 ? 'leer' : wert >= ziel ? 'erreicht' : 'teilweise';
  let text = `${zeige(wert)} von ${zeige(ziel)}`;
  if (beitraege && namen) text += `; ${namen.A} ${zeige(beitraege.a)}, ${namen.B} ${zeige(beitraege.b)}`;
  const basis = Math.max(ziel, wert, 1);
  return (
    <div class="fortschritt-block">
      <div class="fortschritt-kopf" aria-hidden="true">
        <span>{beschriftung}</span>
        <span class="fortschritt-zahl">
          {zustand === 'erreicht' ? <Symbol name="haekchen" groesse={16} /> : null}
          {zeige(wert)} von {zeige(ziel)}
        </span>
      </div>
      <div
        class="fortschritt"
        role="progressbar"
        aria-label={beschriftung}
        aria-valuemin={0}
        aria-valuemax={ziel}
        aria-valuenow={Math.min(wert, ziel)}
        aria-valuetext={vorlesbar(text)}
        data-zustand={zustand}
        style={{ '--ziel': prozent(ziel, basis) }}
      >
        {beitraege ? (
          <>
            {beitraege.a > 0 ? <span class="fortschritt-a" style={{ '--anteil': prozent(beitraege.a, basis) }} /> : null}
            {beitraege.b > 0 ? <span class="fortschritt-b" style={{ '--anteil': prozent(beitraege.b, basis) }} /> : null}
          </>
        ) : wert > 0 ? (
          <span class="fortschritt-wert" style={{ '--anteil': prozent(wert, basis) }} />
        ) : null}
        <span class="fortschritt-ziel" />
      </div>
    </div>
  );
}
