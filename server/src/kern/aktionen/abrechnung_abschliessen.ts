import { berechneAbrechnung } from '@haushalt/shared/abrechnung';
import type { Anfrage, Antwort, FeldFehler } from '@haushalt/shared/api';
import { istGueltigesDatum } from '@haushalt/shared/datum';
import type { Abrechnung } from '@haushalt/shared/typen';
import { liesBlatt, naechsteRev, zeileZuEintrag } from '../tabellenzugriff';
import { AktionsFehler, type AktionsKontext, type Zellwert } from '../umgebung';
import {
  abrechnungZuZeile, abrechnungsIdVon, angemeldet, einmalig, findeAbrechnung, istObjekt, istText, opIdVon, ungueltig, zeileZuAbrechnung,
} from './gemeinsam_2b';

const ZAHLEN = ['anzahl', 'summe_cent', 'saldo_cent'] as const;

/**
 * Aktion `abrechnung_abschliessen` (Teil 1, 1.6). Rechnet unter Sperre selbst mit `berechneAbrechnung`
 * über alle offenen, nicht gelöschten Einträge bis zum Stichtag. Nur wenn Anzahl, Summe und Saldo mit
 * `erwartet` übereinstimmen, schreibt sie `abrechnung_id` (und die neue `rev`) in die Einträge und danach
 * die Zeile in `Abrechnungen`. Die Einträge zuerst: Bricht der Lauf dazwischen ab, meldet die Wiederholung
 * `ABWEICHUNG`, statt still eine Abrechnung ohne gesperrte Einträge zu bestätigen.
 */
export function abrechnungAbschliessen(kontext: AktionsKontext, daten: Anfrage['abrechnung_abschliessen']): Antwort['abrechnung_abschliessen'] {
  const person = angemeldet(kontext);
  const op_id = opIdVon(daten);
  const id = abrechnungsIdVon(daten);
  const felder: FeldFehler[] = [];
  if (!istText(daten.bis_datum) || !istGueltigesDatum(daten.bis_datum)) felder.push({ feld: 'bis_datum', grund: 'datum' });
  const erwartet = istObjekt(daten.erwartet) ? daten.erwartet : null;
  for (const zahl of ZAHLEN) {
    if (!erwartet || !Number.isInteger(erwartet[zahl])) felder.push({ feld: `erwartet.${zahl}`, grund: 'zahl' });
  }
  if (felder.length > 0) throw ungueltig('Die Angaben zur Abrechnung sind ungültig.', felder);

  return einmalig(kontext, op_id, () => {
    const { tabellen } = kontext.umgebung;
    const vorhanden = findeAbrechnung(kontext, id);
    if (vorhanden && vorhanden.zeile.letzte_op_id === op_id) {
      return { abrechnung: zeileZuAbrechnung(vorhanden.zeile), rev: Number(vorhanden.zeile.rev) };
    }
    if (vorhanden) throw ungueltig('Diese Abrechnung gibt es schon.', [{ feld: 'id', grund: 'vorhanden' }]);

    const zeilen = liesBlatt(tabellen, 'Einträge');
    const zahlen = berechneAbrechnung(zeilen.map(zeileZuEintrag), daten.bis_datum);
    if (ZAHLEN.some((z) => zahlen[z] !== daten.erwartet[z])) {
      throw new AktionsFehler('ABWEICHUNG', 'Die Zahlen haben sich inzwischen geändert. Bitte neu laden und die Vorschau prüfen.', {
        anzahl: zahlen.anzahl, summe_cent: zahlen.summe_cent, saldo_cent: zahlen.saldo_cent,
      });
    }
    if (zahlen.anzahl === 0) throw ungueltig('Es gibt nichts abzurechnen.', [{ feld: 'bis_datum', grund: 'leer' }]);

    const rev = naechsteRev(tabellen);
    const enthalten = new Set(zahlen.ids);
    const ids = new Map<number, Zellwert>();
    const revs = new Map<number, Zellwert>();
    zeilen.forEach((z, i) => {
      if (enthalten.has(String(z.id))) {
        ids.set(i + 1, id);
        revs.set(i + 1, rev);
      }
    });
    tabellen.schreibeSpalte('Einträge', 'abrechnung_id', ids);
    tabellen.schreibeSpalte('Einträge', 'rev', revs);

    const abrechnung: Abrechnung = {
      id,
      von_datum: zahlen.von_datum ?? daten.bis_datum,
      bis_datum: daten.bis_datum,
      anzahl: zahlen.anzahl,
      summe_cent: zahlen.summe_cent,
      bezahlt_a_cent: zahlen.bezahlt_a_cent,
      bezahlt_b_cent: zahlen.bezahlt_b_cent,
      anteil_a_cent: zahlen.anteil_a_cent,
      anteil_b_cent: zahlen.anteil_b_cent,
      saldo_cent: zahlen.saldo_cent,
      abgeschlossen_von: person,
      abgeschlossen_am: kontext.jetzt_text,
      ausgeglichen_am: '',
      status: 'abgeschlossen',
      rev,
    };
    tabellen.haengeAn('Abrechnungen', [abrechnungZuZeile(abrechnung, op_id)]);
    tabellen.spuele();
    return { abrechnung, rev };
  });
}
