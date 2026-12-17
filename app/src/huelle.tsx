/**
 * Leere Hülle aus Welle 0: Seitenbereich und Navigation unten (Teil 3, 3.7 `Navigation`, 3.10).
 * Welle 1 (Agent 1D) ersetzt die Navigation durch den Baustein `ui/Navigation`; Welle 3 (Agent 3E)
 * ergänzt Anmeldung, Tour-Angebot und Offline-Band. Die Hülle kennt keine Zusatzfunktion beim Namen.
 */
import { useComputed, useSignal, useSignalEffect } from '@preact/signals';
import { ChartPie, House, List, Plus, SearchCheck } from 'lucide-preact';
import type { ComponentChildren } from 'preact';
import { EINSTELLUNGEN_STANDARD } from '@haushalt/shared/typen';
import { konfig } from './konfig';
import type { Erweiterung } from './erweiterungen/index';
import { ANKER } from './tour/anker';
import { aktuellerPfad, alleRouten, hashFuer, passe, starteRouter, type Komponente, type NavPunkt } from './router';
import { useEffect } from 'preact/hooks';

interface NavEintrag {
  punkt: NavPunkt;
  name: string;
  pfad: string;
  symbol: ComponentChildren;
  anker?: string;
}

const NAVIGATION: readonly NavEintrag[] = [
  { punkt: 'start', name: 'Start', pfad: '/', symbol: <House aria-hidden="true" /> },
  { punkt: 'eintraege', name: 'Einträge', pfad: '/eintraege', symbol: <List aria-hidden="true" /> },
  { punkt: 'plus', name: 'Neuer Eintrag', pfad: '/erfassen', symbol: <Plus aria-hidden="true" />, anker: ANKER.plus },
  { punkt: 'pruefen', name: 'Prüfen', pfad: '/pruefen', symbol: <SearchCheck aria-hidden="true" /> },
  { punkt: 'auswertung', name: 'Auswertung', pfad: '/auswertung', symbol: <ChartPie aria-hidden="true" /> },
];

function NichtGefunden() {
  return (
    <section class="seite">
      <h1>Diese Seite gibt es nicht</h1>
      <p>
        <a href="#/">Zur Startseite</a>
      </p>
    </section>
  );
}

export interface HuelleProps {
  erweiterungen: readonly Erweiterung[];
}

export function Huelle({ erweiterungen }: HuelleProps) {
  useEffect(() => starteRouter(), []);

  // Bis Welle 2 die gemeinsamen Einstellungen liefert, gelten die Startwerte.
  const routen = alleRouten(erweiterungen, { ...EINSTELLUNGEN_STANDARD }, { entwicklung: konfig.entwicklung });
  const treffer = useComputed(() => passe(aktuellerPfad.value, routen));
  const Seite = useSignal<Komponente | null>(null);
  const geladenFuer = useSignal<string | null>(null);

  useSignalEffect(() => {
    const t = treffer.value;
    const pfad = aktuellerPfad.value;
    if (!t) {
      Seite.value = NichtGefunden;
      geladenFuer.value = pfad;
      return;
    }
    let aktuell = true;
    void t.route.seite().then((k) => {
      if (!aktuell) return;
      Seite.value = k;
      geladenFuer.value = pfad;
    });
    return () => {
      aktuell = false;
    };
  });

  const t = treffer.value;
  const Aktiv = Seite.value;
  const hervorgehoben = t?.route.navigation;

  return (
    <div class="huelle">
      <main class="huelle-inhalt" id="inhalt">
        {Aktiv && geladenFuer.value === aktuellerPfad.value ? <Aktiv params={t?.params ?? {}} /> : null}
      </main>
      <nav class="navigation" aria-label="Hauptnavigation">
        {NAVIGATION.map((e) => (
          <a
            key={e.punkt}
            href={hashFuer(e.pfad)}
            class={e.punkt === 'plus' ? 'navigation-punkt navigation-plus' : 'navigation-punkt'}
            aria-label={e.name}
            aria-current={hervorgehoben === e.punkt ? 'page' : undefined}
            data-tour={e.anker}
          >
            {e.symbol}
            {e.punkt === 'plus' ? null : <span class="navigation-text">{e.name}</span>}
          </a>
        ))}
      </nav>
    </div>
  );
}
