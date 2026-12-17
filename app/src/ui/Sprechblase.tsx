/**
 * `Sprechblase` (Teil 3, 3.7): kleine Fläche mit Zeiger auf ein Element, Titel, ein bis zwei Sätze,
 * bis zu zwei Knöpfe; für Tour und Tipps. Lage oben oder unten am Ziel, je nach Platz.
 */
import { useId } from 'preact/hooks';
import { Knopf } from './Knopf';

export interface Rechteck {
  x: number;
  y: number;
  breite: number;
  hoehe: number;
}

export interface SprechblaseProps {
  titel: string;
  text: string;
  /** Höchstens zwei; der erste ist der Hauptknopf. */
  knoepfe: readonly { text: string; onClick: () => void }[];
  /** `auto` wählt nach dem Platz unter dem Ziel. */
  lage?: 'oben' | 'unten' | 'auto';
  /** Ziel in Bildschirm-Koordinaten (aus `getBoundingClientRect`). Ohne Ziel steht die Blase frei. */
  ziel?: Rechteck;
  onSchliessen?: () => void;
}

/** Platz, den eine Blase unter dem Ziel braucht. */
const PLATZ = 180;
const ABSTAND = 12;

export function waehleLage(ziel: Rechteck | undefined, hoeheFenster: number): 'oben' | 'unten' {
  if (!ziel) return 'unten';
  return hoeheFenster - (ziel.y + ziel.hoehe) >= PLATZ ? 'unten' : 'oben';
}

export function Sprechblase({ titel, text, knoepfe, lage = 'auto', ziel, onSchliessen }: SprechblaseProps) {
  const titelId = useId();
  const textId = useId();
  const hoehe = typeof window === 'undefined' ? 800 : window.innerHeight;
  const wirklich = lage === 'auto' ? waehleLage(ziel, hoehe) : lage;
  const stil: Record<string, string> = {};
  if (ziel) {
    stil['--zeiger-x'] = `${Math.round(ziel.x + ziel.breite / 2)}px`;
    if (wirklich === 'unten') stil.top = `${Math.round(ziel.y + ziel.hoehe + ABSTAND)}px`;
    // Großes Ziel ohne Platz darüber (z. B. eine ganze Liste): Blase unten im Bild, über dem Ziel liegend.
    else if (ziel.y < PLATZ) stil.bottom = `${ABSTAND * 8}px`;
    else stil.bottom = `${Math.round(hoehe - ziel.y + ABSTAND)}px`;
  }
  return (
    <div
      class="sprechblase"
      role="dialog"
      aria-labelledby={titelId}
      aria-describedby={textId}
      data-lage={ziel && wirklich === 'oben' && ziel.y < PLATZ ? 'innen' : wirklich}
      data-frei={ziel ? undefined : 'ja'}
      style={stil}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && onSchliessen) {
          e.preventDefault();
          onSchliessen();
        }
      }}
    >
      <span class="sprechblase-zeiger" aria-hidden="true" />
      <h2 class="sprechblase-titel" id={titelId}>
        {titel}
      </h2>
      <p class="sprechblase-text" id={textId}>
        {text}
      </p>
      {knoepfe.length > 0 ? (
        <div class="sprechblase-knoepfe">
          {knoepfe.slice(0, 2).map((k, i) => (
            <Knopf key={k.text} art={i === 0 ? 'haupt' : 'text'} onClick={k.onClick}>
              {k.text}
            </Knopf>
          ))}
        </div>
      ) : null}
    </div>
  );
}
