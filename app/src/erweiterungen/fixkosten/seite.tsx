/** Mehr → Fixkosten (Teil 3, 3.13). Welle 5, Agent 5C. */
import { heuteWien } from '@haushalt/shared/datum';
import { geheZu, type SeitenProps } from '../../router';
import { Gerippe } from '../../ui/Gerippe';
import { HilfeKnopf } from '../../ui/HilfeKnopf';
import { Symbol } from '../../ui/Symbol';
import { geladen, kategorien, namen, quelle, wiederkehrend } from '../../zustand/index';
import { FixkostenInhalt } from './inhalt';

export default function FixkostenSeite(_props: SeitenProps) {
  const heute = quelle.value?.heute() ?? heuteWien(new Date());
  return (
    <section class="seite fixkosten-seite">
      <header class="fixkosten-kopf">
        <button type="button" class="symbolknopf" aria-label="Zurück" onClick={() => history.back()}>
          <Symbol name="zurueck" />
        </button>
        <h1>Fixkosten</h1>
        <HilfeKnopf onClick={() => geheZu('/hilfe/wiederkehrend')} />
      </header>
      {geladen.value ? (
        <FixkostenInhalt
          vorlagen={wiederkehrend.value}
          kategorien={kategorien.value}
          namen={namen.value}
          heute={heute}
          zuWiederkehrend={() => geheZu('/mehr/:unterseite', { unterseite: 'wiederkehrend' })}
        />
      ) : (
        <>
          <Gerippe form="betrag" />
          <Gerippe form="zeilen" anzahl={4} />
        </>
      )}
    </section>
  );
}
