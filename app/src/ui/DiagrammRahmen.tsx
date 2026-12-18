/**
 * Rahmen für Diagramme: Grafik oder gleichwertige Tabelle, Umschalter „Als Tabelle“ / „Als Grafik“
 * (Teil 3, 3.6: jedes Diagramm hat eine Tabelle als Ersatz).
 */
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';

export interface DiagrammRahmenProps {
  titel: string;
  grafik: ComponentChildren;
  tabelle: ComponentChildren;
  legende?: ComponentChildren;
  /** Von außen gesteuert (z. B. gespeicherte Wahl); sonst merkt sich der Rahmen selbst. */
  alsTabelle?: boolean;
  onAlsTabelle?: (an: boolean) => void;
}

export function DiagrammRahmen({ titel, grafik, tabelle, legende, alsTabelle, onAlsTabelle }: DiagrammRahmenProps) {
  const [eigen, setzeEigen] = useState(false);
  const tabelleAn = alsTabelle ?? eigen;
  const wechsel = () => {
    if (onAlsTabelle) onAlsTabelle(!tabelleAn);
    if (alsTabelle === undefined) setzeEigen(!tabelleAn);
  };
  return (
    <figure class="diagramm">
      <figcaption class="diagramm-kopf">
        <span class="diagramm-titel">{titel}</span>
        <button type="button" class="textknopf" onClick={wechsel}>
          {tabelleAn ? 'Als Grafik' : 'Als Tabelle'}
        </button>
      </figcaption>
      {tabelleAn ? (
        <div class="diagramm-tabelle">{tabelle}</div>
      ) : (
        <>
          {grafik}
          {legende}
        </>
      )}
    </figure>
  );
}

/** Legende als Liste. */
export function Legende({ eintraege }: { eintraege: readonly { art: string; name: string; farbe?: string }[] }) {
  if (eintraege.length === 0) return null;
  return (
    <ul class="legende" aria-label="Legende">
      {eintraege.map((e) => (
        <li key={e.art + e.name} class="legende-eintrag">
          <span
            class="legende-muster"
            data-art={e.art}
            data-farbig={e.farbe ? 'ja' : undefined}
            style={e.farbe ? { '--teil-farbe': e.farbe } : undefined}
            aria-hidden="true"
          />
          {e.name}
        </li>
      ))}
    </ul>
  );
}
