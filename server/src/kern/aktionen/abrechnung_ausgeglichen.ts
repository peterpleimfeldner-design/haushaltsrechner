import type { Anfrage, Antwort } from '@haushalt/shared/api';
import { istGueltigesDatum } from '@haushalt/shared/datum';
import type { Abrechnung } from '@haushalt/shared/typen';
import { naechsteRev } from '../tabellenzugriff';
import { AktionsFehler, type AktionsKontext } from '../umgebung';
import {
  abrechnungZuZeile, abrechnungsIdVon, angemeldet, einmalig, findeAbrechnung, istText, opIdVon, ungueltig, zeileZuAbrechnung,
} from './gemeinsam_2b';

/** Aktion `abrechnung_ausgeglichen` (Teil 1, 1.6): setzt den Tag des Ausgleichs oder leert ihn (`''`). */
export function abrechnungAusgeglichen(kontext: AktionsKontext, daten: Anfrage['abrechnung_ausgeglichen']): Antwort['abrechnung_ausgeglichen'] {
  angemeldet(kontext);
  const op_id = opIdVon(daten);
  const id = abrechnungsIdVon(daten);
  const am = daten.ausgeglichen_am;
  if (!istText(am) || (am !== '' && !istGueltigesDatum(am))) {
    throw ungueltig('Das Datum des Ausgleichs ist ungültig.', [{ feld: 'ausgeglichen_am', grund: 'datum' }]);
  }

  return einmalig(kontext, op_id, () => {
    const { tabellen } = kontext.umgebung;
    const gefunden = findeAbrechnung(kontext, id);
    if (!gefunden) throw new AktionsFehler('NICHT_GEFUNDEN', 'Diese Abrechnung gibt es nicht.');
    if (gefunden.zeile.letzte_op_id === op_id) {
      return { abrechnung: zeileZuAbrechnung(gefunden.zeile), rev: Number(gefunden.zeile.rev) };
    }
    const alt = zeileZuAbrechnung(gefunden.zeile);
    if (alt.status !== 'abgeschlossen') {
      throw ungueltig('Diese Abrechnung wurde zurückgenommen.', [{ feld: 'id', grund: 'zurueckgenommen' }]);
    }
    const rev = naechsteRev(tabellen);
    const abrechnung: Abrechnung = { ...alt, ausgeglichen_am: am, rev };
    tabellen.schreibe('Abrechnungen', gefunden.nr, abrechnungZuZeile(abrechnung, op_id));
    tabellen.spuele();
    return { abrechnung, rev };
  });
}
