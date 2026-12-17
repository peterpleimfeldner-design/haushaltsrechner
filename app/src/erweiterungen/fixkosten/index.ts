/**
 * Zusatzfunktion „fixkosten“ (Teil 3, 3.13): Seite unter Mehr und Ansicht „Fixkosten“ in der Auswertung.
 * Welle 5, Agent 5C. Seite und Ansicht sind eigene Bündelteile; die Ansicht lädt ihren Teil erst beim
 * ersten Zeigen (`ladeAnsicht`).
 */
import { h } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { Komponente } from '../../router';
import type { AnsichtProps, Erweiterung } from '../index';

let geladeneAnsicht: Komponente<AnsichtProps> | null = null;

/** Hülle, die die eigentliche Ansicht per `import()` nachlädt. */
function FixkostenAnsichtLaden(props: AnsichtProps) {
  const [ansicht, setzeAnsicht] = useState<Komponente<AnsichtProps> | null>(() => geladeneAnsicht);
  useEffect(() => {
    if (ansicht) return;
    let aktiv = true;
    void import('./ansicht').then((m) => {
      geladeneAnsicht = m.default;
      if (aktiv) setzeAnsicht(() => m.default);
    });
    return () => {
      aktiv = false;
    };
  }, [ansicht]);
  return ansicht ? h(ansicht, props) : null;
}

export const fixkosten: Erweiterung = {
  id: 'fixkosten',
  aktiv: (einstellungen) => einstellungen.funktion_fixkosten === 'an',
  routen: [{ pfad: '/fixkosten', seite: () => import('./seite').then((m) => m.default) }],
  mehrEintraege: [{ text: 'Fixkosten', symbol: 'neu_laden', pfad: '/fixkosten' }],
  auswertungAnsichten: [{ id: 'fixkosten', name: 'Fixkosten', ansicht: FixkostenAnsichtLaden }],
};
