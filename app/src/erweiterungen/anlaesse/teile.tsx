/** Gemeinsame Teile der Seiten „Anlässe“ und „Anlass“: Titelzeile mit Zurück und „?“, Bestand aus dem Zustand. */
import type { Bestand } from '@haushalt/shared/bestand';
import { geheZu } from '../../router';
import { HilfeKnopf } from '../../ui/HilfeKnopf';
import { Symbol } from '../../ui/Symbol';
import * as z from '../../zustand/index';
import './anlaesse.css';

export function Kopf({ titel, zurueck }: { titel: string; zurueck: string }) {
  return (
    <header class="anlass-kopf">
      <a class="symbolknopf" href={`#${zurueck}`} aria-label="Zurück">
        <Symbol name="zurueck" />
      </a>
      <h1>{titel}</h1>
      <HilfeKnopf onClick={() => geheZu('/hilfe/anlaesse')} />
    </header>
  );
}

export function bestandJetzt(): Bestand {
  return {
    eintraege: z.eintraege.value,
    kategorien: z.kategorien.value,
    zahlungsarten: z.zahlungsarten.value,
    filter: z.alleFilter.value,
    abrechnungen: z.abrechnungen.value,
    pruefstand: z.pruefstand.value,
    wiederkehrend: z.wiederkehrend.value,
    einstellungen: z.gemeinsameEinstellungen.value,
    budgets: z.budgets.value,
    anlaesse: z.anlaesse.value,
    abzeichen: z.abzeichen.value,
    wuensche: z.wuensche.value,
    namen: z.namen.value,
    person: z.person.value,
  };
}

