/**
 * `TeilungWahl` (Teil 3, 3.7): Schnellknöpfe + Teilungsbalken + „Eigener Wert“ (Prozent oder Betrag).
 * Die Anteile in Cent rechnet die Seite mit `berechneAnteile` (Teil 2, 2.2) und gibt sie herein;
 * der Baustein rechnet nicht selbst.
 */
import { schnellwahl } from '@haushalt/shared/aufteilung';
import { leseBetrag } from '@haushalt/shared/geld';
import type { Namen, TeilArt } from '@haushalt/shared/typen';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Teilungsbalken } from './Teilungsbalken';
import { pfeilNavigation } from './tastatur';

export interface Teilung {
  teil_art: TeilArt;
  teil_a: number;
  teil_b: number;
}

export interface TeilungWahlProps {
  namen: Namen;
  /** Betrag ohne Vorzeichen, für „Eigener Wert“ als Betrag. */
  betrag_cent: number;
  teilung: Teilung;
  /** Anteile in Cent aus `berechneAnteile`. */
  anteile: { a: number; b: number };
  onWahl: (t: Teilung) => void;
  /** Aufbau M2, wenn der Balken neu erscheint. */
  aufbauen?: boolean;
  'data-tour'?: string;
}

function gleich(t: Teilung, s: Teilung): boolean {
  if (t.teil_art !== s.teil_art) return false;
  // Verhältnisse vergleichen: 2:2 ist dasselbe wie 1:1.
  return t.teil_a * s.teil_b === s.teil_a * t.teil_b && (t.teil_a === 0) === (s.teil_a === 0) && (t.teil_b === 0) === (s.teil_b === 0);
}

/**
 * Rollt die Chip-Reihe waagrecht, bis der gewählte Chip ganz sichtbar ist. Bewusst ohne `scrollIntoView`:
 * Das würde auch das Blatt senkrecht verschieben (Seitensprung).
 */
export function zeigeGewaehlt(reihe: HTMLElement | null): void {
  const chip = reihe?.querySelector<HTMLElement>('[aria-pressed="true"]');
  if (!reihe || !chip) return;
  const r = reihe.getBoundingClientRect();
  const c = chip.getBoundingClientRect();
  if (c.left < r.left) reihe.scrollLeft += c.left - r.left;
  else if (c.right > r.right) reihe.scrollLeft += c.right - r.right;
}

function nurZiffern(text: string): number | null {
  const t = text.trim();
  if (!/^\d{1,3}$/.test(t)) return null;
  const n = Number(t);
  return n <= 100 ? n : null;
}

export function TeilungWahl({ namen, betrag_cent, teilung, anteile, onWahl, aufbauen, 'data-tour': tour }: TeilungWahlProps) {
  const schnell = schnellwahl.find((s) => gleich(teilung, s));
  const [eigenOffen, setzeEigenOffen] = useState(false);
  const [eigenArt, setzeEigenArt] = useState<'prozent' | 'betrag'>(teilung.teil_art === 'B' ? 'betrag' : 'prozent');
  const eigenAktiv = eigenOffen || !schnell;
  const betrag = Math.abs(betrag_cent);
  const reihe = useRef<HTMLDivElement>(null);
  const gewaehlt = eigenAktiv ? 'eigen' : (schnell?.schluessel ?? '');
  useEffect(() => zeigeGewaehlt(reihe.current), [gewaehlt]);

  return (
    <div role="group" aria-label="Teilung" class="teilungwahl" data-tour={tour}>
      <Teilungsbalken a_cent={anteile.a} b_cent={anteile.b} namen={namen} groesse="gross" aufbauen={aufbauen} nurVerhaeltnis={betrag === 0} />
      <div ref={reihe} class="auswahl" data-anordnung="wischen" role="group" aria-label="Schnellwahl der Teilung" onKeyDown={pfeilNavigation}>
        {schnellwahl.map((s) => (
          <button
            key={s.schluessel}
            type="button"
            class="chip"
            data-wahl=""
            aria-pressed={!eigenOffen && schnell?.schluessel === s.schluessel ? 'true' : 'false'}
            onClick={() => {
              setzeEigenOffen(false);
              onWahl({ teil_art: s.teil_art, teil_a: s.teil_a, teil_b: s.teil_b });
            }}
          >
            {s.text.replace('{A}', namen.A).replace('{B}', namen.B)}
          </button>
        ))}
        <button
          type="button"
          class="chip"
          data-wahl=""
          aria-pressed={eigenAktiv ? 'true' : 'false'}
          aria-expanded={eigenOffen ? 'true' : 'false'}
          onClick={() => setzeEigenOffen(!eigenOffen)}
        >
          Eigener Wert
        </button>
      </div>
      {eigenOffen ? (
        <div class="teilung-eigen">
          <div class="auswahl" role="group" aria-label="Eigener Wert als">
            {(['prozent', 'betrag'] as const).map((art) => (
              <button
                key={art}
                type="button"
                class="chip"
                aria-pressed={eigenArt === art ? 'true' : 'false'}
                onClick={() => setzeEigenArt(art)}
              >
                {art === 'prozent' ? 'Prozent' : 'Betrag'}
              </button>
            ))}
          </div>
          {eigenArt === 'prozent' ? (
            <label class="feld">
              <span class="feld-titel">Anteil von {namen.A} in Prozent</span>
              <input
                class="feld-eingabe"
                inputMode="numeric"
                enterKeyHint="done"
                onInput={(e) => {
                  const p = nurZiffern(e.currentTarget.value);
                  if (p !== null) onWahl({ teil_art: 'V', teil_a: p, teil_b: 100 - p });
                }}
              />
            </label>
          ) : (
            <label class="feld">
              <span class="feld-titel">Anteil von {namen.A} in Euro</span>
              <input
                class="feld-eingabe"
                inputMode="decimal"
                enterKeyHint="done"
                onInput={(e) => {
                  const c = leseBetrag(e.currentTarget.value);
                  if (c !== null && c >= 0 && c <= betrag) onWahl({ teil_art: 'B', teil_a: c, teil_b: betrag - c });
                }}
              />
            </label>
          )}
        </div>
      ) : null}
    </div>
  );
}
