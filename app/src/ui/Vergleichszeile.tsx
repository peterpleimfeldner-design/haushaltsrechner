/**
 * `Vergleichszeile` (Teil 3, 3.7 und 3.8): Pfeilsymbol + Satz, z. B.
 * „212,05 € mehr als im Quartal davor (+5,7 %)“. Zustände: mehr, weniger, gleich, kein Vergleich.
 */
import { zeigeBetrag } from '@haushalt/shared/geld';
import { Symbol } from './Symbol';

export interface VergleichszeileProps {
  /** Dieser Zeitraum minus Vergleich; `null` = kein Vergleich möglich. */
  veraenderung_cent: number | null;
  /** `null`, wenn der Vergleich keine Ausgaben hatte. */
  veraenderung_promille: number | null;
  /** z. B. „im Quartal davor“, „im selben Zeitraum 2025“. */
  bezug: string;
}

/** „+5,7 %“ / „−2,0 %“ aus Promille. */
export function prozentText(promille: number): string {
  const zeichen = promille < 0 ? '−' : '+';
  return `${zeichen}${(Math.abs(promille) / 10).toFixed(1).replace('.', ',')} %`;
}

export function vergleichsSatz({ veraenderung_cent: d, veraenderung_promille: p, bezug }: VergleichszeileProps): string {
  if (d === null) return 'Für diesen Zeitraum gibt es noch keine Einträge zum Vergleichen.';
  if (d === 0) return `Gleich viel wie ${bezug}`;
  const satz = `${zeigeBetrag(Math.abs(d))} ${d > 0 ? 'mehr' : 'weniger'} als ${bezug}`;
  return p === null ? satz : `${satz} (${prozentText(p)})`;
}

export function Vergleichszeile(props: VergleichszeileProps) {
  const d = props.veraenderung_cent;
  const richtung = d === null ? 'kein' : d > 0 ? 'mehr' : d < 0 ? 'weniger' : 'gleich';
  return (
    <p class="vergleich" data-richtung={richtung}>
      {richtung === 'kein' ? null : <Symbol name={richtung} groesse={18} />}
      {vergleichsSatz(props)}
    </p>
  );
}
