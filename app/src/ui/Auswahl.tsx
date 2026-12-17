/**
 * `Auswahl` (Chips, Teil 3, 3.7): runde Auswahlknöpfe in einer Zeile mit Umbruch oder zum Wischen,
 * einzeln oder mehrfach wählbar. Gewählt: Füllung `--tinte`; nicht gewählt: `--flaeche-2`.
 */
import type { ComponentChildren } from 'preact';
import { klassen } from './format';
import { Symbol } from './Symbol';
import { pfeilNavigation } from './tastatur';

export interface AuswahlOption {
  wert: string;
  name: string;
  symbol?: string;
  /** Zusatz für Vorleseprogramme und Anzeige, z. B. „(abgeschaltet)“. */
  zusatz?: string;
  /** Grau dargestellt (z. B. abgeschaltete Zahlungsart eines alten Eintrags). */
  grau?: boolean;
}

export interface AuswahlProps {
  /** Name der Gruppe für Vorleseprogramme; mit `sichtbar` auch als Text darüber. */
  beschriftung: string;
  beschriftungSichtbar?: boolean;
  optionen: readonly AuswahlOption[];
  gewaehlt: readonly string[];
  /** Neue Liste der gewählten Werte. */
  onWahl: (werte: string[]) => void;
  mehrfach?: boolean;
  /** Einzelwahl: nochmaliges Tippen nimmt die Wahl zurück (leere Liste). */
  abwaehlbar?: boolean;
  /** Eine Zeile zum Wischen statt Umbruch. */
  wischen?: boolean;
  /** Platz am Ende der Zeile, z. B. „mehr“. */
  nachsatz?: ComponentChildren;
  'data-tour'?: string;
}

export function Auswahl({
  beschriftung,
  beschriftungSichtbar = false,
  optionen,
  gewaehlt,
  onWahl,
  mehrfach = false,
  abwaehlbar = false,
  wischen = false,
  nachsatz,
  'data-tour': tour,
}: AuswahlProps) {
  const waehle = (wert: string) => {
    const ist = gewaehlt.includes(wert);
    if (mehrfach) {
      onWahl(ist ? gewaehlt.filter((w) => w !== wert) : [...gewaehlt, wert]);
    } else {
      onWahl(ist && abwaehlbar ? [] : [wert]);
    }
  };
  return (
    <div class="auswahl-block" data-tour={tour}>
      {beschriftungSichtbar ? (
        <span class="feld-titel" aria-hidden="true">
          {beschriftung}
        </span>
      ) : null}
      <div
        role="group"
        aria-label={beschriftung}
        class="auswahl"
        data-anordnung={wischen ? 'wischen' : 'umbruch'}
        onKeyDown={pfeilNavigation}
      >
        {optionen.map((o) => {
          const ist = gewaehlt.includes(o.wert);
          return (
            <button
              key={o.wert}
              type="button"
              class={klassen('chip', o.grau && 'chip-grau')}
              data-wahl=""
              aria-pressed={ist ? 'true' : 'false'}
              aria-label={o.zusatz ? `${o.name} ${o.zusatz}` : undefined}
              data-abgeschaltet={o.grau ? 'ja' : undefined}
              onClick={() => waehle(o.wert)}
            >
              {o.symbol ? <Symbol name={o.symbol} groesse={18} /> : null}
              {o.name}
            </button>
          );
        })}
        {nachsatz}
      </div>
    </div>
  );
}
