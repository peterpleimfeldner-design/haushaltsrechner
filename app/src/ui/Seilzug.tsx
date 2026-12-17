/**
 * `Seilzug` (Teil 3, 3.7 und B1): Live-Anzeige des Stands. Balken links in der Farbe von A, rechts
 * in der von B, feine Marke in der Mitte. Der Knoten sitzt bei 50 % + Auslenkung / 20 und wandert
 * zu der Seite, die zahlen muss; die Farbe der Person, die vorne liegt, wird länger.
 * Für Vorleseprogramme steht der Satz daneben, der Seilzug selbst ist stumm.
 * M7: Der Knoten gleitet in 320 ms ohne Nachschwingen; ohne Bewegung sofort am Ziel.
 */
import type { Namen } from '@haushalt/shared/typen';
import { darfBewegen } from './bewegt';

export interface SeilzugProps {
  /** −1000 … 1000; > 0: A liegt vorne (A bekommt Geld). Aus `standAnzeige` (Teil 2, 2.3). */
  auslenkung_promille: number;
  namen: Namen;
}

function zustand(a: number): string {
  if (a === 0) return 'quitt';
  const seite = a > 0 ? 'a-vorne' : 'b-vorne';
  return Math.abs(a) >= 1000 ? `${seite}-voll` : seite;
}

export function Seilzug({ auslenkung_promille, namen }: SeilzugProps) {
  const a = Math.max(-1000, Math.min(1000, Math.round(auslenkung_promille)));
  const stelle = `${Math.round((50 + a / 20) * 10) / 10}%`;
  return (
    <div class="seilzug" aria-hidden="true" data-zustand={zustand(a)} data-animiert={darfBewegen() ? 'ja' : 'nein'} style={{ '--stelle': stelle }}>
      <div class="seilzug-namen">
        <span class="seilzug-name-a">{namen.A}</span>
        <span class="seilzug-name-b">{namen.B}</span>
      </div>
      <div class="seilzug-bahn">
        <span class="seilzug-a" />
        <span class="seilzug-b" />
        <span class="seilzug-marke" />
        <span class="seilzug-knoten" style={{ '--stelle': stelle }} />
      </div>
    </div>
  );
}
