/**
 * `Hinweis` (Teil 3, 3.7): Leiste am unteren Rand über der Navigation, 5 s, mit einer Aktion
 * („Rückgängig“). Arten gut, Hinweis, Fehler, je mit Symbol und Satz. Steht in einer
 * `aria-live="polite"`-Zone (Teil 3, 3.6).
 */
import { useEffect, useRef } from 'preact/hooks';
import { Symbol } from './Symbol';

export const HINWEIS_DAUER_MS = 5000;

export type HinweisArt = 'gut' | 'hinweis' | 'fehler';

export interface HinweisProps {
  art: HinweisArt;
  text: string;
  aktion?: { text: string; onClick: () => void };
  /** Nach Ablauf der Zeit (die Seite blendet den Hinweis dann aus). */
  onEnde: () => void;
  dauer_ms?: number;
}

const SYMBOL: Record<HinweisArt, string> = { gut: 'haekchen', hinweis: 'info', fehler: 'fehler' };

export function Hinweis({ art, text, aktion, onEnde, dauer_ms = HINWEIS_DAUER_MS }: HinweisProps) {
  const ende = useRef(onEnde);
  ende.current = onEnde;
  useEffect(() => {
    const uhr = setTimeout(() => ende.current(), dauer_ms);
    return () => clearTimeout(uhr);
  }, [text, dauer_ms]);

  return (
    <div class="hinweis" role="status" aria-live="polite" data-art={art}>
      <Symbol name={SYMBOL[art]} groesse={20} />
      <span class="hinweis-text">{text}</span>
      {aktion ? (
        <button type="button" class="hinweis-aktion" onClick={aktion.onClick}>
          {aktion.text}
        </button>
      ) : null}
    </div>
  );
}
