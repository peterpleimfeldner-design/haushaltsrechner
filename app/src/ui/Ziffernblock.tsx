/**
 * `Ziffernblock` (Teil 3, 3.7): Tasten 1–9, Komma, 0, Löschen in 4 Reihen zu 3 Tasten, jede
 * mindestens 56 px hoch. Langes Drücken auf Löschen leert das Feld. Die Komma-Taste ist gesperrt,
 * wenn schon ein Komma steht. Darüber auf Wunsch die Zeile `Betragsvorschlaege`.
 */
import { zeigeBetrag, type Taste } from '@haushalt/shared/geld';
import { useEffect, useId, useRef } from 'preact/hooks';
import { vorlesbar } from './format';
import { Symbol } from './Symbol';
import { pfeilNavigation } from './tastatur';

/** Ab dieser Dauer gilt Drücken auf Löschen als „lang“. */
export const LANG_DRUECKEN_MS = 500;

export interface Betragsvorschlag {
  cent: number;
  /** Zusatz, z. B. Händler; erscheint nur für Vorleseprogramme. */
  name?: string;
}

export interface ZiffernblockProps {
  /** Aktueller Text des Betragsfelds (für die Sperre der Komma-Taste). */
  text: string;
  onTaste: (taste: Taste) => void;
  vorschlaege?: readonly Betragsvorschlag[];
  onVorschlag?: (cent: number) => void;
  'data-tour'?: string;
}

const REIHEN: readonly Taste[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'loeschen'];

export function Betragsvorschlaege({ vorschlaege, onVorschlag }: { vorschlaege: readonly Betragsvorschlag[]; onVorschlag: (cent: number) => void }) {
  const id = useId();
  if (vorschlaege.length === 0) return null;
  return (
    <div class="betragsvorschlaege">
      <span class="nebentext" id={id}>
        Schon einmal:
      </span>
      <div class="auswahl" data-anordnung="wischen" role="group" aria-labelledby={id} onKeyDown={pfeilNavigation}>
        {vorschlaege.map((v) => (
          <button
            key={v.cent}
            type="button"
            class="chip chip-rand"
            data-wahl=""
            aria-label={vorlesbar(`${zeigeBetrag(v.cent)} übernehmen`)}
            onClick={() => onVorschlag(v.cent)}
          >
            {zeigeBetrag(v.cent)}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Ziffernblock({ text, onTaste, vorschlaege, onVorschlag, 'data-tour': tour }: ZiffernblockProps) {
  const uhr = useRef<ReturnType<typeof setTimeout> | null>(null);
  const langGedrueckt = useRef(false);
  const hatKomma = text.includes(',');

  const stoppeUhr = () => {
    if (uhr.current !== null) clearTimeout(uhr.current);
    uhr.current = null;
  };
  useEffect(() => stoppeUhr, []);

  return (
    <div class="ziffernblock-block" data-tour={tour}>
      {vorschlaege && onVorschlag ? <Betragsvorschlaege vorschlaege={vorschlaege} onVorschlag={onVorschlag} /> : null}
      <div class="ziffernblock" role="group" aria-label="Ziffernblock">
        {REIHEN.map((t) => {
          if (t === 'loeschen') {
            return (
              <button
                key={t}
                type="button"
                class="ziffer ziffer-loeschen"
                aria-label="Löschen"
                title="Löschen; lange drücken leert das Feld"
                onPointerDown={() => {
                  langGedrueckt.current = false;
                  stoppeUhr();
                  uhr.current = setTimeout(() => {
                    langGedrueckt.current = true;
                    uhr.current = null;
                    onTaste('alles_loeschen');
                  }, LANG_DRUECKEN_MS);
                }}
                onPointerUp={stoppeUhr}
                onPointerLeave={stoppeUhr}
                onPointerCancel={stoppeUhr}
                onClick={() => {
                  if (langGedrueckt.current) {
                    langGedrueckt.current = false;
                    return;
                  }
                  onTaste('loeschen');
                }}
              >
                <Symbol name="ruecktaste" />
              </button>
            );
          }
          if (t === ',') {
            return (
              <button key={t} type="button" class="ziffer" aria-label="Komma" disabled={hatKomma} onClick={() => onTaste(',')}>
                ,
              </button>
            );
          }
          return (
            <button key={t} type="button" class="ziffer" onClick={() => onTaste(t)}>
              {t}
            </button>
          );
        })}
      </div>
    </div>
  );
}
