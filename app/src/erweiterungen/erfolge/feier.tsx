/**
 * Kleine Feier beim Abschließen (M6, Teil 3, 3.5) und die Zeile zur Serie auf der Seite „Abgeschlossen“.
 * Die zwei Hälften des Teilungsbalkens schieben sich zur Mitte, runden sich zur Münze des App-Zeichens, darin
 * zeichnet sich das Häkchen. Einmal, 700 ms, kein Ton. Bei „Bewegung reduzieren“ oder `prefers-reduced-motion`
 * entfällt die Feier; die Zeile zur Serie bleibt. Welle 5, Agent 5D.
 */
import { serie } from '@haushalt/shared/zusatz/erfolge';
import { useEffect, useState } from 'preact/hooks';
import { bewegungErlaubt } from '../../bewegung/index';
import { abrechnungen, eintraege } from '../../zustand/index';
import { heute, pruefeFehlende } from './logik';
import { serieSatz } from './texte';
import './erfolge.css';

export function SerieKreise({ laenge, alle = false }: { laenge: number; alle?: boolean }) {
  const anzahl = alle ? 12 : Math.min(laenge, 12);
  return (
    <span class="erfolge-serie-kreise" aria-hidden="true">
      {Array.from({ length: anzahl }, (_, i) => (
        <span key={i} class="erfolge-serie-kreis" data-voll={i < laenge ? 'ja' : 'nein'} />
      ))}
    </span>
  );
}

function Muenze() {
  return (
    <svg class="erfolge-feier" viewBox="0 0 120 120" width="120" height="120" aria-hidden="true" focusable="false">
      <rect class="erfolge-feier-balken erfolge-feier-balken-a" x="2" y="54" width="54" height="12" rx="6" />
      <rect class="erfolge-feier-balken erfolge-feier-balken-b" x="64" y="54" width="54" height="12" rx="6" />
      <g class="erfolge-feier-muenze">
        <path class="erfolge-feier-haelfte-a" d="M57 10 A50 50 0 0 0 57 110 Z" />
        <path class="erfolge-feier-haelfte-b" d="M63 10 A50 50 0 0 1 63 110 Z" />
      </g>
      <polyline class="erfolge-feier-haken" points="36,62 53,78 86,44" />
    </svg>
  );
}

export function Feier(_props: { abrechnung_id: string }) {
  const [bewegt] = useState(bewegungErlaubt);
  useEffect(() => {
    // Ein Abschluss kann ein Team-Ziel erfüllen (z. B. „Erste Abrechnung“).
    void pruefeFehlende();
  }, []);
  const s = serie(abrechnungen.value, eintraege.value, heute());
  return (
    <div class="erfolge-nach-abschluss">
      {bewegt ? <Muenze /> : null}
      {s.laenge > 0 ? (
        <p class="erfolge-serie-zeile">
          <SerieKreise laenge={s.laenge} />
          <span>{serieSatz(s.laenge)}</span>
        </p>
      ) : null}
    </div>
  );
}
