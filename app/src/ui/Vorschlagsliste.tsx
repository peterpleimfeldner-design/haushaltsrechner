/**
 * `Vorschlagsliste` (Teil 3, 3.7): Zeile mit bis zu 5 Vorschlägen direkt über der Bildschirmtastatur
 * (wischbar), für Händler, Notiz und Anlass. Antippen übernimmt den Text. Der getippte Anfang ist
 * im Vorschlag fett. Erscheint ab dem ersten Zeichen; ohne Vorschläge verschwindet die Zeile.
 * Welche Vorschläge passen, entscheidet die Vorschlags-Engine (`shared/vorschlaege`), nicht der Baustein.
 */
import { pfeilNavigation } from './tastatur';

export const HOECHSTENS_VORSCHLAEGE = 5;

export interface VorschlagslisteProps {
  /** Name der Zeile, z. B. „Vorschläge für Händler“. */
  beschriftung: string;
  /** Was bisher getippt ist. */
  anfang: string;
  vorschlaege: readonly string[];
  onWahl: (text: string) => void;
}

/** Vergleich ohne Groß/Klein; Umlaute bleiben, damit „Bä“ nicht „Ba“ trifft. */
function beginntMit(vorschlag: string, anfang: string): boolean {
  return anfang !== '' && vorschlag.toLocaleLowerCase('de').startsWith(anfang.toLocaleLowerCase('de'));
}

export function Vorschlagsliste({ beschriftung, anfang, vorschlaege, onWahl }: VorschlagslisteProps) {
  const a = anfang.trimStart();
  if (a === '' || vorschlaege.length === 0) return null;
  return (
    <div class="vorschlagsliste auswahl" data-anordnung="wischen" role="group" aria-label={beschriftung} onKeyDown={pfeilNavigation}>
      {vorschlaege.slice(0, HOECHSTENS_VORSCHLAEGE).map((v) => (
        <button
          key={v}
          type="button"
          class="chip chip-rand"
          data-wahl=""
          aria-label={v}
          // Fokus bleibt im Textfeld, damit die Tastatur offen bleibt.
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => onWahl(v)}
        >
          {beginntMit(v, a) ? (
            // Ein gemeinsames Element: Der Chip ist ein Flex-Behälter und würde sonst eine Lücke ins Wort setzen.
            <span class="vorschlag-text">
              <b>{v.slice(0, a.length)}</b>
              {v.slice(a.length)}
            </span>
          ) : (
            v
          )}
        </button>
      ))}
    </div>
  );
}
