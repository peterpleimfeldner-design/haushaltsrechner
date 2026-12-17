/** Ansicht „Fixkosten“ in der Auswertung (B6). Unabhängig vom Filter: Fixkosten gelten ab heute. */
import { geheZu } from '../../router';
import type { AnsichtProps } from '../index';
import { FixkostenInhalt } from './inhalt';

export default function FixkostenAnsicht({ bestand, heute }: AnsichtProps) {
  return (
    <FixkostenInhalt
      vorlagen={bestand.wiederkehrend}
      kategorien={bestand.kategorien}
      namen={bestand.namen}
      heute={heute}
      zuWiederkehrend={() => geheZu('/mehr/:unterseite', { unterseite: 'wiederkehrend' })}
    />
  );
}
