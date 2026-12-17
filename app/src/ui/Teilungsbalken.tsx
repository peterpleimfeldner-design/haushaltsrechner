/**
 * `Teilungsbalken` (Teil 3, 3.2 und 3.7): links der Anteil von A, rechts der von B, Länge im
 * Verhältnis der Teilung, 2 px Lücke in der Farbe des Untergrunds. Größen `gross` (16 px, Beträge
 * darunter) und `zeile` (4 px). 1:0 und 0:1 zeigen eine Farbe ganz.
 * M2: Erscheint der Balken neu (`aufbauen`), wächst er von der Trennstelle aus; ändert sich die
 * Teilung, gleitet die Trennstelle. Ohne Bewegung sofort der Endzustand.
 */
import { zeigeBetrag } from '@haushalt/shared/geld';
import type { Namen } from '@haushalt/shared/typen';
import { darfBewegen } from './bewegt';
import { prozent, teilungText } from './format';

export interface TeilungsbalkenProps {
  /** Anteile in Cent (Gutschrift negativ); die Breite folgt dem Betrag ohne Vorzeichen. */
  a_cent: number;
  b_cent: number;
  namen: Namen;
  groesse: 'gross' | 'zeile';
  /** Neu erschienen: Aufbau M2. In langen Listen nicht setzen. */
  aufbauen?: boolean;
  /**
   * Noch kein Betrag getippt: `a_cent`/`b_cent` sind dann nur das Verhältnis (z. B. 1 : 1).
   * Unter dem Balken stehen Prozent statt erfundener Cent-Beträge.
   */
  nurVerhaeltnis?: boolean;
}

export function Teilungsbalken({ a_cent, b_cent, namen, groesse, aufbauen = false, nurVerhaeltnis = false }: TeilungsbalkenProps) {
  const a = Math.abs(a_cent);
  const b = Math.abs(b_cent);
  const summe = a + b;
  const anteilA = summe === 0 ? '50%' : prozent(a, summe);
  const zeigeA = a > 0 || summe === 0;
  const zeigeB = b > 0 || summe === 0;
  const bewegt = darfBewegen();
  const prozentA = summe === 0 ? 50 : Math.round((a / summe) * 100);
  const textA = nurVerhaeltnis ? `${prozentA}\u00a0%` : zeigeBetrag(a_cent);
  const textB = nurVerhaeltnis ? `${100 - prozentA}\u00a0%` : zeigeBetrag(b_cent);
  const beschreibung = nurVerhaeltnis ? `${namen.A} ${textA}, ${namen.B} ${textB}` : teilungText(namen, a_cent, b_cent);
  return (
    <div class="teilung" data-groesse={groesse}>
      <div
        class="teilungsbalken"
        role="img"
        aria-label={beschreibung}
        data-groesse={groesse}
        data-luecke={zeigeA && zeigeB ? 'ja' : 'nein'}
        data-aufbau={aufbauen && bewegt ? 'ja' : 'nein'}
        data-animiert={bewegt ? 'ja' : 'nein'}
        style={{ '--trenn': anteilA }}
      >
        {zeigeA ? <span class="teil-a" style={{ '--anteil': anteilA }} /> : null}
        {zeigeB ? <span class="teil-b" /> : null}
      </div>
      {groesse === 'gross' ? (
        <div class="teilung-betraege" aria-hidden="true">
          <span class="betrag-a">
            {namen.A} {textA}
          </span>
          <span class="betrag-b">
            {namen.B} {textB}
          </span>
        </div>
      ) : null}
    </div>
  );
}
