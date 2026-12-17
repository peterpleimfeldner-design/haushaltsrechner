import type { Anfrage, Antwort, FeldFehler } from '@haushalt/shared/api';
import type { GespeicherterFilter, GespeicherterFilterEingabe, Person } from '@haushalt/shared/typen';
import { pruefeGespeichertenFilter } from '@haushalt/shared/validierung';
import { liesBlatt, naechsteRev } from '../tabellenzugriff';
import type { AktionsKontext, Zeile } from '../umgebung';
import { angemeldet, einmalig, istObjekt, istText, opIdVon, ungueltig } from './gemeinsam_2b';

function zeileZuFilter(z: Zeile): GespeicherterFilter {
  return {
    id: String(z.id), name: String(z.name), definition: String(z.definition), ansicht: String(z.ansicht),
    reihenfolge: Number(z.reihenfolge), geloescht: z.geloescht === true, geaendert_von: z.geaendert_von as Person,
    geaendert_am: String(z.geaendert_am), rev: Number(z.rev),
  };
}

/**
 * Aktion `filter_speichern` (Teil 1, 1.6): Anlegen, Ändern und Löschen (Markierung) eines gespeicherten Filters.
 * Ohne `version`: Die spätere Änderung gewinnt. Unbekannte Kategorien in der Definition sind kein Fehler.
 */
export function filterSpeichern(kontext: AktionsKontext, daten: Anfrage['filter_speichern']): Antwort['filter_speichern'] {
  const person = angemeldet(kontext);
  const op_id = opIdVon(daten);
  const f: unknown = daten.filter;
  if (!istObjekt(f)) throw ungueltig('Der Filter fehlt.', [{ feld: 'filter', grund: 'fehlt' }]);

  const felder: FeldFehler[] = [];
  if (!istText(f.id) || f.id.trim() === '' || f.id.length > 100) felder.push({ feld: 'id', grund: 'fehlt' });
  if (!istText(f.ansicht) || f.ansicht.trim() === '' || f.ansicht.length > 40) felder.push({ feld: 'ansicht', grund: 'fehlt' });
  if (!Number.isInteger(f.reihenfolge)) felder.push({ feld: 'reihenfolge', grund: 'zahl' });
  if (typeof f.geloescht !== 'boolean') felder.push({ feld: 'geloescht', grund: 'wahrheitswert' });
  felder.push(...pruefeGespeichertenFilter(f as unknown as GespeicherterFilterEingabe));
  if (felder.length > 0) throw ungueltig('Der Filter ist ungültig.', felder);
  const eingabe = f as unknown as GespeicherterFilterEingabe;

  return einmalig(kontext, op_id, () => {
    const { tabellen } = kontext.umgebung;
    const zeilen = liesBlatt(tabellen, 'Filter');
    const i = zeilen.findIndex((z) => z.id === eingabe.id);
    if (i >= 0 && zeilen[i]!.letzte_op_id === op_id) {
      const filter = zeileZuFilter(zeilen[i]!);
      return { filter, rev: filter.rev };
    }
    const rev = naechsteRev(tabellen);
    const filter: GespeicherterFilter = {
      id: eingabe.id, name: eingabe.name.trim(), definition: eingabe.definition, ansicht: eingabe.ansicht,
      reihenfolge: eingabe.reihenfolge, geloescht: eingabe.geloescht, geaendert_von: person, geaendert_am: kontext.jetzt_text, rev,
    };
    const zeile: Zeile = { ...filter, letzte_op_id: op_id };
    if (i >= 0) tabellen.schreibe('Filter', i + 1, zeile);
    else tabellen.haengeAn('Filter', [zeile]);
    tabellen.spuele();
    return { filter, rev };
  });
}
