/** Kopfzeile der Seiten Erfolge und Wunschliste: Zurück, Titel, Hilfe. Welle 5, Agent 5D. */
import { geheZu } from '../../router';
import { HilfeKnopf } from '../../ui/HilfeKnopf';
import { Symbol } from '../../ui/Symbol';

export function Kopf({ titel }: { titel: string }) {
  return (
    <header class="erfolge-kopf">
      <button type="button" class="symbolknopf" aria-label="Zurück" onClick={() => history.back()}>
        <Symbol name="zurueck" />
      </button>
      <h1>{titel}</h1>
      <HilfeKnopf onClick={() => geheZu('/hilfe/erfolge')} />
    </header>
  );
}
