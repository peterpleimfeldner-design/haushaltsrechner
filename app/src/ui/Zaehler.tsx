/**
 * `Zaehler` (Teil 3, 3.7, M3): Betrag, der vom alten zum neuen Wert läuft, nur wenn er sich geändert
 * hat. Gleich breite Ziffern. Vorleseprogramme bekommen sofort nur den Endwert (`aria-live`).
 * Zustände: ruhend, zählend; ohne Bewegung sofort der Endwert.
 */
import { zeigeBetrag } from '@haushalt/shared/geld';
import { useEffect, useRef, useState } from 'preact/hooks';
import { zaehle } from './bewegt';
import { klassen } from './format';

export interface ZaehlerProps {
  cent: number;
  /** Anzeige; Standard: Betrag mit Eurozeichen. */
  zeige?: (cent: number) => string;
  class?: string;
}

export function Zaehler({ cent, zeige = zeigeBetrag, class: klasse }: ZaehlerProps) {
  const [sichtbar, setzeSichtbar] = useState(cent);
  const [zaehlt, setzeZaehlt] = useState(false);
  const angezeigt = useRef(cent);

  useEffect(() => {
    // Von der gerade sichtbaren Zahl aus, auch wenn ein Zählen unterbrochen wurde.
    const von = angezeigt.current;
    if (von === cent) return;
    let laeuft = true;
    setzeZaehlt(true);
    const abbrechen = zaehle(von, cent, (wert) => {
      if (!laeuft) return;
      angezeigt.current = wert;
      setzeSichtbar(wert);
      if (wert === cent) setzeZaehlt(false);
    });
    return () => {
      laeuft = false;
      abbrechen();
    };
  }, [cent]);

  return (
    <span class={klassen('zaehler', klasse)} data-zustand={zaehlt ? 'zaehlend' : 'ruhend'}>
      <span class="zaehler-sichtbar" aria-hidden="true">
        {zeige(sichtbar)}
      </span>
      <span class="unsichtbar" aria-live="polite">
        {zeige(cent)}
      </span>
    </span>
  );
}
