/**
 * Leere Hülle aus Welle 0: Seitenbereich und Navigation unten (Teil 3, 3.7 `Navigation`, 3.10).
 * Navigation: Baustein `ui/Navigation` (seit Welle 1). Welle 3 (Agent 3E)
 * ergänzt Anmeldung, Tour-Angebot und Offline-Band. Die Hülle kennt keine Zusatzfunktion beim Namen.
 */
import { useComputed, useSignal, useSignalEffect } from '@preact/signals';
import { EINSTELLUNGEN_STANDARD } from '@haushalt/shared/typen';
import { konfig } from './konfig';
import type { Erweiterung } from './erweiterungen/index';
import { aktuellerPfad, alleRouten, passe, starteRouter, type Komponente } from './router';
import { useEffect } from 'preact/hooks';
import { Navigation } from './ui/Navigation';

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
      <Navigation aktiv={hervorgehoben} />
    </div>
  );
}
