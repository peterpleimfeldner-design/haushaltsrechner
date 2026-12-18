/**
 * `Navigation` (Teil 3, 3.7): unten Start, Einträge, Plus (groß, mittig), Prüfen, Auswertung.
 * Aktiver Punkt mit Füllung und Text. Für die Hülle (`huelle.tsx`): `<Navigation aktiv={…} />`
 * ersetzt das dortige `<nav>`; Klassen und Tour-Anker bleiben gleich.
 */
import { ANKER } from '../tour/anker';
import type { NavPunkt } from '../router';
import { hashFuer, neuOeffnen, pfadAusHash } from '../router';
import { Symbol } from './Symbol';

interface NavEintrag {
  punkt: NavPunkt;
  name: string;
  pfad: string;
  symbol: string;
  anker?: string;
}

export const NAVIGATION: readonly NavEintrag[] = [
  { punkt: 'start', name: 'Start', pfad: '/', symbol: 'start' },
  { punkt: 'eintraege', name: 'Einträge', pfad: '/eintraege', symbol: 'liste' },
  { punkt: 'plus', name: 'Neuer Eintrag', pfad: '/erfassen', symbol: 'plus', anker: ANKER.plus },
  { punkt: 'pruefen', name: 'Prüfen', pfad: '/pruefen', symbol: 'pruefen' },
  { punkt: 'auswertung', name: 'Auswertung', pfad: '/auswertung', symbol: 'auswertung' },
];

export interface NavigationProps {
  /** Hervorgehobener Punkt (aus `Route.navigation`). */
  aktiv?: NavPunkt;
}

export function Navigation({ aktiv }: NavigationProps) {
  return (
    <nav class="navigation" aria-label="Hauptnavigation">
      {NAVIGATION.map((e) => {
        const plus = e.punkt === 'plus';
        return (
          <a
            key={e.punkt}
            href={hashFuer(e.pfad)}
            class={plus ? 'navigation-punkt navigation-plus' : 'navigation-punkt'}
            aria-label={e.name}
            aria-current={aktiv === e.punkt ? 'page' : undefined}
            data-tour={e.anker}
            onClick={(ev) => {
              // Gleiche Adresse: Der Browser meldet keinen Wechsel. Für „+“ trotzdem ein frisches Blatt öffnen.
              if (!plus || typeof location === 'undefined' || pfadAusHash(location.hash) !== e.pfad) return;
              ev.preventDefault();
              neuOeffnen.value += 1;
            }}
          >
            <span class="navigation-symbol">
              <Symbol name={e.symbol} groesse={plus ? 28 : 24} />
            </span>
            {plus ? null : <span class="navigation-text">{e.name}</span>}
          </a>
        );
      })}
    </nav>
  );
}
