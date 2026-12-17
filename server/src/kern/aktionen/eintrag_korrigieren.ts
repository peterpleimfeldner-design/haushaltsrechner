/**
 * Aktion `eintrag_korrigieren` (Teil 1, 1.6): Gegenbuchung für einen abgerechneten Eintrag,
 * wahlweise mit berichtigtem neuem Eintrag, beides in einer Sperre. Welle 2, Agent 2A.
 */
import type { Anfrage, Antwort } from '@haushalt/shared/api';
import { naechsteRev } from '../tabellenzugriff';
import { AktionsFehler, type AktionsKontext } from '../umgebung';
import {
  fuerAntwort,
  istObjekt,
  konflikt,
  liesEintraege,
  liesStamm,
  mitAnteilen,
  neuerEintrag,
  personAus,
  pruefeEingabe,
  pruefeOpId,
  schreibeEintrag,
  ungueltig,
  type GespeicherterEintrag,
} from './eintrag_speichern';

/** Wahr, wenn `e` eine (nicht gelöschte) Gegenbuchung zu `original` ist. */
function istStornoZu(e: GespeicherterEintrag, original: GespeicherterEintrag): boolean {
  return e.korrektur_zu === original.id && !e.geloescht && e.betrag_cent === -original.betrag_cent && e.quelle === 'korrektur';
}

export function eintragKorrigieren(kontext: AktionsKontext, daten: Anfrage['eintrag_korrigieren']): Antwort['eintrag_korrigieren'] {
  const person = personAus(kontext);
  const op_id = pruefeOpId(daten);
  const felder = [];
  if (typeof daten.original_id !== 'string' || daten.original_id === '') felder.push({ feld: 'original_id', grund: 'fehlt' });
  if (typeof daten.storno_id !== 'string' || daten.storno_id === '') felder.push({ feld: 'storno_id', grund: 'fehlt' });
  if (daten.neu !== null && !istObjekt(daten.neu)) felder.push({ feld: 'neu', grund: 'ungueltig' });
  if (felder.length > 0) throw ungueltig(felder);
  const { tabellen } = kontext.umgebung;

  return kontext.umgebung.sperre.mit(() => {
    const alle = liesEintraege(tabellen);
    const finde = (id: string) => alle.find((x) => x.eintrag.id === id)?.eintrag ?? null;

    // Wiederholung: Storno mit dieser op_id gibt es schon.
    const stornoDa = finde(daten.storno_id);
    if (stornoDa && stornoDa.letzte_op_id === op_id) {
      const neuDa = daten.neu ? finde(daten.neu.id) : null;
      return {
        storno: fuerAntwort(stornoDa),
        neu: neuDa && neuDa.letzte_op_id === op_id ? fuerAntwort(neuDa) : null,
        rev: stornoDa.rev,
      };
    }

    const original = finde(daten.original_id);
    if (!original) throw new AktionsFehler('NICHT_GEFUNDEN', 'Diesen Eintrag gibt es nicht.');
    if (original.abrechnung_id === '') {
      throw ungueltig([{ feld: 'original_id', grund: 'nicht_abgerechnet' }], 'Der Eintrag ist noch offen und lässt sich direkt bearbeiten.');
    }
    if (alle.some((x) => istStornoZu(x.eintrag, original))) {
      throw ungueltig([{ feld: 'original_id', grund: 'schon_storniert' }], 'Zu diesem Eintrag gibt es schon eine Korrektur.');
    }
    if (stornoDa) throw konflikt(stornoDa, 'Die ID der Gegenbuchung ist schon vergeben.');

    const stamm = liesStamm(tabellen);
    const eingabe = daten.neu === null ? null : pruefeEingabe(daten.neu, stamm, kontext.heute, true, 'neu');
    if (eingabe) {
      const belegt = finde(eingabe.id);
      if (belegt || eingabe.id === daten.storno_id) throw konflikt(belegt, 'Die ID des neuen Eintrags ist schon vergeben.');
    }

    const rev = naechsteRev(tabellen);
    const storno: GespeicherterEintrag = {
      ...original,
      ...mitAnteilen({ ...original, betrag_cent: -original.betrag_cent }),
      id: daten.storno_id,
      datum: kontext.heute,
      quelle: 'korrektur',
      korrektur_zu: original.id,
      kein_duplikat: true,
      abrechnung_id: '',
      geloescht: false,
      erfasst_von: person,
      erfasst_am: kontext.jetzt_text,
      geaendert_von: person,
      geaendert_am: kontext.jetzt_text,
      version: 1,
      rev,
      letzte_op_id: op_id,
    };
    schreibeEintrag(tabellen, null, storno);

    let neu: GespeicherterEintrag | null = null;
    if (eingabe) {
      neu = neuerEintrag({ ...eingabe, quelle: 'korrektur', kein_duplikat: true }, person, kontext.jetzt_text, rev, op_id, {
        korrektur_zu: original.id,
      });
      schreibeEintrag(tabellen, null, neu);
    }
    return { storno: fuerAntwort(storno), neu: neu ? fuerAntwort(neu) : null, rev };
  });
}
