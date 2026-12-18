/**
 * `Rangbalken` (Teil 3, 3.7): waagrechte Balken, Name links, Betrag rechts, Balken darunter;
 * auf Wunsch mit Vergleichspfeil und Differenz zum Vergleichszeitraum.
 */
import { zeigeBetrag } from '@haushalt/shared/geld';
import { darfBewegen } from './bewegt';
import { prozent } from './format';
import { Symbol } from './Symbol';
import './diagramme-farbig.css';

export interface RangZeile {
  schluessel: string;
  name: string;
  betrag_cent: number;
  /** Differenz zum Vergleich; `null`/fehlt = kein Vergleich. */
  vergleich_cent?: number | null;
  /** Antippen, z. B. Einträge dieses Händlers zeigen. */
  onClick?: () => void;
  /** CSS-Farbe des Balkens, z. B. Farbe der Kategorie; fehlt = Tinte. */
  farbe?: string;
}

export interface RangbalkenProps {
  titel: string;
  zeilen: readonly RangZeile[];
}

function Vergleich({ cent }: { cent: number }) {
  if (cent === 0) {
    return (
      <span class="rang-vergleich" data-richtung="gleich">
        <Symbol name="gleich" groesse={16} />
        gleich viel
      </span>
    );
  }
  return (
    <span class="rang-vergleich" data-richtung={cent > 0 ? 'mehr' : 'weniger'}>
      <Symbol name={cent > 0 ? 'mehr' : 'weniger'} groesse={16} />
      {zeigeBetrag(Math.abs(cent))} {cent > 0 ? 'mehr' : 'weniger'}
    </span>
  );
}

export function Rangbalken({ titel, zeilen }: RangbalkenProps) {
  const max = Math.max(1, ...zeilen.map((z) => Math.abs(z.betrag_cent)));
  return (
    <ul class="rangbalken" aria-label={titel} data-aufbau={darfBewegen() ? 'ja' : 'nein'}>
      {zeilen.map((z, i) => {
        const inhalt = (
          <>
            <span class="rang-kopf">
              <span class="rang-name">
                {z.farbe ? (
                  <span class="rang-name-farbe">
                    <span class="farbpunkt" style={{ background: z.farbe }} aria-hidden="true" />
                    {z.name}
                  </span>
                ) : (
                  z.name
                )}
              </span>
              <span class="rang-betrag">{zeigeBetrag(z.betrag_cent)}</span>
            </span>
            <span class="rang-spur" aria-hidden="true">
              <span
                class="rang-balken"
                data-farbig={z.farbe ? 'ja' : undefined}
                style={{ '--anteil': prozent(Math.abs(z.betrag_cent), max), '--i': String(i), ...(z.farbe ? { '--balken-farbe': z.farbe } : {}) }}
              />
            </span>
            {z.vergleich_cent != null ? <Vergleich cent={z.vergleich_cent} /> : null}
          </>
        );
        return (
          <li key={z.schluessel} class="rang-zeile">
            {z.onClick ? (
              <button type="button" class="rang-flaeche" onClick={z.onClick}>
                {inhalt}
              </button>
            ) : (
              <div class="rang-flaeche">{inhalt}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
