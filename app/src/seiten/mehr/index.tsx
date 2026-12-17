/**
 * B7 Mehr (Teil 3, 3.10). Welle 3, Agent 3E. `#/mehr` zeigt die Übersicht, `#/mehr/:unterseite` die Unterseiten.
 * Abrechnungen, Export und Hilfe haben eigene Routen.
 */
import type { SeitenProps } from '../../router';
import { Avatare } from './avatare';
import { Darstellung } from './darstellung';
import { Filter } from './filter';
import { NichtGesendet } from './nicht-gesendet';
import { Stammliste } from './stammliste';
import { Uebersicht } from './uebersicht';
import { Ueber } from './ueber';
import { Wiederkehrend } from './wiederkehrend';
import { Zusatzfunktionen } from './zusatzfunktionen';
import './mehr.css';

/** Unterseiten von „Mehr“ (Pfad `#/mehr/<name>`). */
export const UNTERSEITEN = {
  kategorien: () => <Stammliste was="kategorien" />,
  zahlungsarten: () => <Stammliste was="zahlungsarten" />,
  wiederkehrend: () => <Wiederkehrend />,
  filter: () => <Filter />,
  'nicht-gesendet': () => <NichtGesendet />,
  darstellung: () => <Darstellung />,
  avatare: () => <Avatare />,
  zusatzfunktionen: () => <Zusatzfunktionen />,
  ueber: () => <Ueber />,
} as const;

export type Unterseite = keyof typeof UNTERSEITEN;

export default function MehrSeite({ params }: SeitenProps) {
  const name = params['unterseite'];
  if (name === undefined) return <Uebersicht />;
  const Seite = Object.hasOwn(UNTERSEITEN, name) ? UNTERSEITEN[name as Unterseite] : null;
  if (!Seite) {
    return (
      <section class="seite">
        <h1>Diese Seite gibt es nicht</h1>
        <p>
          <a href="#/mehr">Zurück zu „Mehr“</a>
        </p>
      </section>
    );
  }
  return <Seite />;
}
