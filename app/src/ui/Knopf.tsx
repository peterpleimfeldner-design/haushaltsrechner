/**
 * `Knopf` (Teil 3, 3.7). Arten `haupt` (Füllung `--tinte`), `neben` (Rand), `text`, `gefahr`.
 * Zustände: normal, gedrückt (CSS `:active`), gesperrt, lädt (Kreis, Text bleibt), bestätigt (Häkchen, M1).
 */
import type { ComponentChildren } from 'preact';
import { darfBewegen } from './bewegt';
import { klassen } from './format';
import { Symbol, type SymbolName } from './Symbol';

export type KnopfArt = 'haupt' | 'neben' | 'text' | 'gefahr';
export type KnopfZustand = 'normal' | 'laedt' | 'bestaetigt';

export interface KnopfProps {
  art?: KnopfArt;
  zustand?: KnopfZustand;
  gesperrt?: boolean;
  /** So breit wie der Bildschirm minus Rand (Hauptknopf). */
  breit?: boolean;
  /** Symbol vor dem Text, oder allein (dann `beschriftung` Pflicht). */
  symbol?: SymbolName;
  /** Name für Vorleseprogramme, wenn der Knopf nur ein Symbol zeigt. */
  beschriftung?: string;
  typ?: 'button' | 'submit';
  onClick?: (e: MouseEvent) => void;
  children?: ComponentChildren;
  class?: string;
  'data-tour'?: string;
}

/** Häkchen als Linie, die sich von links nach rechts zeichnet (M1). */
function Haken() {
  return (
    <svg class="knopf-haken" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
      <path d="M5 12.5l4.5 4.5L19 7.5" pathLength={1} />
    </svg>
  );
}

export function Knopf({
  art = 'neben',
  zustand = 'normal',
  gesperrt = false,
  breit = false,
  symbol,
  beschriftung,
  typ = 'button',
  onClick,
  children,
  class: klasse,
  'data-tour': tour,
}: KnopfProps) {
  const beschaeftigt = zustand !== 'normal';
  const nurSymbol = symbol !== undefined && (children === undefined || children === null);
  return (
    <button
      type={typ}
      class={klassen('knopf', breit && 'knopf-breit', nurSymbol && 'knopf-symbol', klasse)}
      data-art={art}
      data-zustand={zustand}
      data-animiert={zustand === 'bestaetigt' ? (darfBewegen() ? 'ja' : 'nein') : undefined}
      data-tour={tour}
      disabled={gesperrt}
      aria-busy={zustand === 'laedt' ? 'true' : undefined}
      aria-label={beschriftung}
      onClick={(e) => {
        if (beschaeftigt) return;
        onClick?.(e);
      }}
    >
      {zustand === 'laedt' ? <span class="knopf-kreis" aria-hidden="true" /> : null}
      {symbol && zustand !== 'bestaetigt' ? <Symbol name={symbol} groesse={20} /> : null}
      {zustand === 'bestaetigt' ? <Haken /> : null}
      {children !== undefined && children !== null ? <span class="knopf-text">{children}</span> : null}
    </button>
  );
}
