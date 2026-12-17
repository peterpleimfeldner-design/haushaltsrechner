import type { Anfrage, Antwort, FeldFehler } from '@haushalt/shared/api';
import { istGueltigesDatum } from '@haushalt/shared/datum';
import { PERSONEN, type Person, type Pruefstand } from '@haushalt/shared/typen';
import { liesBlatt, naechsteRev } from '../tabellenzugriff';
import type { AktionsKontext, Zeile } from '../umgebung';
import { angemeldet, einmalig, istText, opIdVon, ungueltig } from './gemeinsam_2b';

function zeileZuPruefstand(z: Zeile): Pruefstand {
  const von = z.geaendert_von === 'A' || z.geaendert_von === 'B' ? z.geaendert_von : '';
  return { person: z.person as Person, geprueft_bis: String(z.geprueft_bis), geaendert_von: von, geaendert_am: String(z.geaendert_am), rev: Number(z.rev) };
}

/**
 * Aktion `konto_geprueft_setzen` (Teil 1, 1.6): Merker „Konto geprüft bis“. Jeder darf ihn für beide setzen
 * (gemeinsames Durchgehen); `''` leert ihn. Antwort: beide Zeilen.
 */
export function kontoGeprueftSetzen(kontext: AktionsKontext, daten: Anfrage['konto_geprueft_setzen']): Antwort['konto_geprueft_setzen'] {
  const angemeldetePerson = angemeldet(kontext);
  const op_id = opIdVon(daten);
  const felder: FeldFehler[] = [];
  if (!(PERSONEN as readonly unknown[]).includes(daten.person)) felder.push({ feld: 'person', grund: 'ungueltig' });
  const bis = daten.geprueft_bis;
  if (!istText(bis) || (bis !== '' && !istGueltigesDatum(bis))) felder.push({ feld: 'geprueft_bis', grund: 'datum' });
  if (felder.length > 0) throw ungueltig('Die Angaben zum Prüfstand sind ungültig.', felder);

  return einmalig(kontext, op_id, () => {
    const { tabellen } = kontext.umgebung;
    const zeilen = liesBlatt(tabellen, 'Prüfstand');
    const rev = naechsteRev(tabellen);
    const zeile: Zeile = { person: daten.person, geprueft_bis: bis, geaendert_von: angemeldetePerson, geaendert_am: kontext.jetzt_text, rev };
    const i = zeilen.findIndex((z) => z.person === daten.person);
    if (i >= 0) {
      tabellen.schreibe('Prüfstand', i + 1, zeile);
      zeilen[i] = zeile;
    } else {
      tabellen.haengeAn('Prüfstand', [zeile]);
      zeilen.push(zeile);
    }
    tabellen.spuele();
    const pruefstand = PERSONEN.flatMap((p) => zeilen.filter((z) => z.person === p).slice(0, 1).map(zeileZuPruefstand));
    return { pruefstand, rev };
  });
}
