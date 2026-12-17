/** Aktion `eintrag_loeschen` (Teil 1, 1.6): Löschmarkierung setzen oder zurücknehmen. Welle 2, Agent 2A. */
import type { Anfrage, Antwort } from '@haushalt/shared/api';
import { naechsteRev } from '../tabellenzugriff';
import { AktionsFehler, type AktionsKontext } from '../umgebung';
import { fuerAntwort, konflikt, liesEintraege, personAus, pruefeOpId, schreibeEintrag, ungueltig } from './eintrag_speichern';

export function eintragLoeschen(kontext: AktionsKontext, daten: Anfrage['eintrag_loeschen']): Antwort['eintrag_loeschen'] {
  const person = personAus(kontext);
  const op_id = pruefeOpId(daten);
  if (typeof daten.id !== 'string' || daten.id === '') throw ungueltig([{ feld: 'id', grund: 'fehlt' }]);
  if (typeof daten.geloescht !== 'boolean') throw ungueltig([{ feld: 'geloescht', grund: 'ungueltig' }]);
  const { tabellen } = kontext.umgebung;

  return kontext.umgebung.sperre.mit(() => {
    const vorhanden = liesEintraege(tabellen).find((x) => x.eintrag.id === daten.id);
    if (!vorhanden) throw new AktionsFehler('NICHT_GEFUNDEN', 'Diesen Eintrag gibt es nicht.');
    const alt = vorhanden.eintrag;
    if (alt.letzte_op_id === op_id) return { eintrag: fuerAntwort(alt), rev: alt.rev };
    if (alt.abrechnung_id !== '') {
      throw new AktionsFehler('GESPERRT', 'Der Eintrag ist abgerechnet und lässt sich nicht löschen. Bitte eine Korrektur buchen.');
    }
    if (daten.basis_version !== alt.version) throw konflikt(alt);

    const rev = naechsteRev(tabellen);
    const neu = {
      ...alt,
      geloescht: daten.geloescht,
      geaendert_von: person,
      geaendert_am: kontext.jetzt_text,
      version: alt.version + 1,
      rev,
      letzte_op_id: op_id,
    };
    schreibeEintrag(tabellen, vorhanden.nr, neu);
    return { eintrag: fuerAntwort(neu), rev };
  });
}
