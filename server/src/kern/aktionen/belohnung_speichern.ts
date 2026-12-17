/**
 * Aktion `belohnung_speichern` (Teil 1, 1.12). Welle 5, Agent 5D.
 *
 * Beide Schritte darf nur der Empfänger ausführen. `wunsch`: nur im Status `wunsch_fehlt`; der Wunsch muss ein
 * aktiver Wunsch des Empfängers sein, bei `zufall` zieht der Server über `Umgebung.krypto` aus
 * `ziehbareWuensche()`; leere Liste → `UNGUELTIG` mit Grund `keine_wuensche`. Der Text wird in die Zeile kopiert,
 * Status `offen`. `eingeloest`: nur aus `offen`, setzt `eingeloest_am` = heute.
 * Ein fremder Versuch ist `UNGUELTIG` (nicht `NICHT_ERLAUBT`, denn das löscht in der App die lokalen Daten).
 */
import type { Anfrage, Antwort, FeldFehler } from '@haushalt/shared/api';
import type { AbzeichenZeile } from '@haushalt/shared/typen';
import { ziehbareWuensche } from '@haushalt/shared/zusatz/erfolge';
import { liesBlatt, naechsteRev } from '../tabellenzugriff';
import { AktionsFehler, type AktionsKontext } from '../umgebung';
import { liesSchalter, zeileZuAbzeichen, zeileZuWunsch } from './abzeichen_pruefen';
import { angemeldet, einmalig, istObjekt, istText, opIdVon, ungueltig } from './gemeinsam_2b';

type Schritt = { schritt: 'wunsch'; wunsch_id: string } | { schritt: 'eingeloest' };

function pruefeEingabe(daten: unknown): { id: string } & Schritt {
  const d = istObjekt(daten) ? daten : {};
  const felder: FeldFehler[] = [];
  if (!istText(d.id) || d.id.trim() === '' || d.id.length > 100) felder.push({ feld: 'id', grund: 'fehlt' });
  if (d.schritt !== 'wunsch' && d.schritt !== 'eingeloest') felder.push({ feld: 'schritt', grund: 'ungueltig' });
  else if (d.schritt === 'wunsch' && (!istText(d.wunsch_id) || d.wunsch_id.trim() === '')) felder.push({ feld: 'wunsch_id', grund: 'fehlt' });
  if (felder.length > 0) throw ungueltig('Die Angaben zur Aufmerksamkeit sind ungültig.', felder);
  return d.schritt === 'wunsch'
    ? { id: d.id as string, schritt: 'wunsch', wunsch_id: d.wunsch_id as string }
    : { id: d.id as string, schritt: 'eingeloest' };
}

export function belohnungSpeichern(kontext: AktionsKontext, daten: Anfrage['belohnung_speichern']): Antwort['belohnung_speichern'] {
  const person = angemeldet(kontext);
  const op_id = opIdVon(daten);
  const eingabe = pruefeEingabe(daten);

  return einmalig(kontext, op_id, () => {
    const { tabellen, krypto } = kontext.umgebung;
    const zeilen = liesBlatt(tabellen, 'Abzeichen');
    const i = zeilen.findIndex((z) => z.id === eingabe.id);
    if (i < 0) throw new AktionsFehler('NICHT_GEFUNDEN', 'Dieses Abzeichen gibt es nicht.');
    const alt = zeileZuAbzeichen(zeilen[i]!);
    if (zeilen[i]!.letzte_op_id === op_id) return { abzeichen: alt, rev: alt.rev };
    if (alt.empfaenger !== person) throw ungueltig('Das kann nur die Person, die das Abzeichen bekommen hat.', [{ feld: 'id', grund: 'nicht_empfaenger' }]);
    if (liesSchalter(tabellen).funktion_belohnungen !== 'an' || alt.status === 'ohne') {
      throw ungueltig('Aufmerksamkeiten sind ausgeschaltet.', [{ feld: 'schritt', grund: 'aus' }]);
    }

    let neu: AbzeichenZeile;
    const rev = () => naechsteRev(tabellen);
    if (eingabe.schritt === 'wunsch') {
      if (alt.status !== 'wunsch_fehlt') throw ungueltig('Der Wunsch steht schon fest.', [{ feld: 'schritt', grund: 'status' }]);
      const wuensche = liesBlatt(tabellen, 'Wünsche').filter((z) => z.id !== '').map(zeileZuWunsch);
      let text: string;
      if (eingabe.wunsch_id === 'zufall') {
        const alle = liesBlatt(tabellen, 'Abzeichen').map(zeileZuAbzeichen);
        const frei = ziehbareWuensche(wuensche, alle, person);
        if (frei.length === 0) throw ungueltig('Die Wunschliste ist leer.', [{ feld: 'wunsch_id', grund: 'keine_wuensche' }]);
        text = frei[krypto.zufallZahl(frei.length)]!.text;
      } else {
        const w = wuensche.find((x) => x.id === eingabe.wunsch_id && x.person === person && !x.geloescht);
        if (!w) throw ungueltig('Diesen Wunsch gibt es auf deiner Liste nicht.', [{ feld: 'wunsch_id', grund: 'unbekannt' }]);
        text = w.text;
      }
      neu = { ...alt, wunsch_text: text, status: 'offen', geaendert_von: person, geaendert_am: kontext.jetzt_text, rev: rev() };
    } else {
      if (alt.status !== 'offen') throw ungueltig('Es ist noch kein Wunsch offen.', [{ feld: 'schritt', grund: 'status' }]);
      neu = { ...alt, status: 'eingeloest', eingeloest_am: kontext.heute, geaendert_von: person, geaendert_am: kontext.jetzt_text, rev: rev() };
    }
    tabellen.schreibe('Abzeichen', i + 1, { ...neu, letzte_op_id: op_id });
    tabellen.spuele();
    return { abzeichen: neu, rev: neu.rev };
  });
}
