/**
 * `Betragsfeld` (Teil 3, 3.7; Teil 2, 2.1): große Zahl + `Ziffernblock`.
 * Zustände: leer (0,00 in `--tinte-2`), teilweise getippt (fehlende Nachkommastellen in `--tinte-2`),
 * gefüllt, Gutschrift (Minus, `--gut`), Fehler.
 * Eine angeschlossene Tastatur wirkt gleich: Ziffern, Komma oder Punkt als Komma, Rücktaste,
 * Entf leert das Feld. Das Vorzeichen kommt nie von der Tastatur, sondern von `gutschrift`.
 */
import { eingabeAusBetrag, tippeBetrag, type Taste } from '@haushalt/shared/geld';
import { useId } from 'preact/hooks';
import { Ziffernblock, type Betragsvorschlag } from './Ziffernblock';

export interface BetragsfeldProps {
  /** Ziffern und höchstens ein Komma, wie `tippeBetrag` sie liefert. */
  text: string;
  onText: (text: string) => void;
  gutschrift?: boolean;
  /** Fehlertext; macht das Feld ungültig und wird angesagt. */
  fehler?: string;
  /** Ziffernblock darunter zeigen (Standard ja). */
  mitZiffernblock?: boolean;
  vorschlaege?: readonly Betragsvorschlag[];
  'data-tour'?: string;
}

/** Getippter Teil mit Tausenderpunkt und der noch fehlende Rest bis „,00“. */
export function zerlegeEingabe(text: string): { getippt: string; rest: string } {
  if (text === '') return { getippt: '', rest: '0,00' };
  const [vor = '', nach] = text.split(',');
  const vorMitPunkt = (vor === '' ? '0' : vor).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  if (nach === undefined) return { getippt: vorMitPunkt, rest: ',00' };
  return { getippt: `${vorMitPunkt},${nach}`, rest: '0'.repeat(Math.max(0, 2 - nach.length)) };
}

const TASTEN: Record<string, Taste> = {
  '0': '0',
  '1': '1',
  '2': '2',
  '3': '3',
  '4': '4',
  '5': '5',
  '6': '6',
  '7': '7',
  '8': '8',
  '9': '9',
  ',': ',',
  '.': ',',
  Backspace: 'loeschen',
  Delete: 'alles_loeschen',
};

export function Betragsfeld({ text, onText, gutschrift = false, fehler, mitZiffernblock = true, vorschlaege, 'data-tour': tour }: BetragsfeldProps) {
  const fehlerId = useId();
  const { getippt, rest } = zerlegeEingabe(text);
  const zustand = gutschrift ? 'gutschrift' : text === '' ? 'leer' : rest === '' ? 'gefuellt' : 'teilweise';
  const taste = (t: Taste) => onText(tippeBetrag(text, t));

  return (
    <div class="betragsfeld-block" data-tour={tour}>
      <div
        class="betragsfeld"
        role="textbox"
        aria-label="Betrag"
        aria-readonly="false"
        aria-invalid={fehler ? 'true' : undefined}
        aria-describedby={fehler ? fehlerId : undefined}
        tabIndex={0}
        data-zustand={zustand}
        data-fehler={fehler ? 'ja' : undefined}
        onKeyDown={(e) => {
          const t = TASTEN[e.key];
          if (!t || e.ctrlKey || e.metaKey || e.altKey) return;
          e.preventDefault();
          taste(t);
        }}
      >
        {gutschrift ? <span class="betrag-vorzeichen">−</span> : null}
        <span class="betrag-getippt">{getippt}</span>
        {rest ? <span class="betrag-rest">{rest}</span> : null}
        <span class="betrag-euro">{' €'}</span>
      </div>
      {fehler ? (
        <p class="feld-fehler" role="alert" id={fehlerId}>
          {fehler}
        </p>
      ) : null}
      {mitZiffernblock ? (
        <Ziffernblock
          text={text}
          onTaste={taste}
          vorschlaege={vorschlaege}
          onVorschlag={(cent) => onText(eingabeAusBetrag(cent))}
        />
      ) : null}
    </div>
  );
}
