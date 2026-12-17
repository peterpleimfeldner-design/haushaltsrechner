import type { Anfrage, Antwort } from '@haushalt/shared/api';
import type { Abrechnung } from '@haushalt/shared/typen';
import { liesBlatt, naechsteRev } from '../tabellenzugriff';
import { AktionsFehler, type AktionsKontext, type Zellwert } from '../umgebung';
import { abrechnungZuZeile, abrechnungsIdVon, angemeldet, einmalig, opIdVon, ungueltig, zeileZuAbrechnung } from './gemeinsam_2b';

/**
 * Aktion `abrechnung_zuruecknehmen` (Teil 1, 1.6, Vorschlag V3). Nur für die jüngste Abrechnung mit Status
 * `abgeschlossen` (die zuletzt angehängte Zeile) und nur, solange `ausgeglichen_am` leer ist. Leert
 * `abrechnung_id` in ihren Einträgen (mit neuer `rev`) und setzt `status = zurueckgenommen`.
 */
export function abrechnungZuruecknehmen(kontext: AktionsKontext, daten: Anfrage['abrechnung_zuruecknehmen']): Antwort['abrechnung_zuruecknehmen'] {
  angemeldet(kontext);
  const op_id = opIdVon(daten);
  const id = abrechnungsIdVon(daten);

  return einmalig(kontext, op_id, () => {
    const { tabellen } = kontext.umgebung;
    const abrechnungen = liesBlatt(tabellen, 'Abrechnungen');
    const index = abrechnungen.findIndex((z) => z.id === id);
    if (index < 0) throw new AktionsFehler('NICHT_GEFUNDEN', 'Diese Abrechnung gibt es nicht.');
    const zeile = abrechnungen[index]!;
    if (zeile.letzte_op_id === op_id) return { abrechnung: zeileZuAbrechnung(zeile), rev: Number(zeile.rev) };

    const alt = zeileZuAbrechnung(zeile);
    if (alt.status !== 'abgeschlossen') {
      throw ungueltig('Diese Abrechnung wurde schon zurückgenommen.', [{ feld: 'id', grund: 'zurueckgenommen' }]);
    }
    let juengste = -1;
    abrechnungen.forEach((z, i) => {
      if (z.status !== 'zurueckgenommen') juengste = i;
    });
    if (juengste !== index) {
      throw ungueltig('Nur die jüngste Abrechnung lässt sich zurücknehmen.', [{ feld: 'id', grund: 'nicht_juengste' }]);
    }
    if (alt.ausgeglichen_am !== '') {
      throw ungueltig('Diese Abrechnung ist schon ausgeglichen.', [{ feld: 'id', grund: 'ausgeglichen' }]);
    }

    const rev = naechsteRev(tabellen);
    const ids = new Map<number, Zellwert>();
    const revs = new Map<number, Zellwert>();
    liesBlatt(tabellen, 'Einträge').forEach((z, i) => {
      if (z.abrechnung_id === id) {
        ids.set(i + 1, '');
        revs.set(i + 1, rev);
      }
    });
    if (ids.size > 0) {
      tabellen.schreibeSpalte('Einträge', 'abrechnung_id', ids);
      tabellen.schreibeSpalte('Einträge', 'rev', revs);
    }
    const abrechnung: Abrechnung = { ...alt, status: 'zurueckgenommen', rev };
    tabellen.schreibe('Abrechnungen', index + 1, abrechnungZuZeile(abrechnung, op_id));
    tabellen.spuele();
    return { abrechnung, rev };
  });
}
