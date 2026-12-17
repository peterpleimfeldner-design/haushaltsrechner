/**
 * Aktion `wunsch_speichern` (Teil 1, 1.12). Welle 5, Agent 5D.
 * Anlegen, Ändern und Löschen (Markierung) eines Wunsches. Jede Person ändert nur die eigene Liste
 * (`person` = angemeldete Person, auch für eine vorhandene ID). Text ≤ 60 Zeichen, höchstens 30 aktive je Person.
 */
import type { Anfrage, Antwort, FeldFehler } from '@haushalt/shared/api';
import type { Wunsch, WunschEingabe } from '@haushalt/shared/typen';
import { liesBlatt, naechsteRev } from '../tabellenzugriff';
import type { AktionsKontext, Zeile } from '../umgebung';
import { zeileZuWunsch } from './abzeichen_pruefen';
import { angemeldet, einmalig, istObjekt, istText, opIdVon, ungueltig } from './gemeinsam_2b';

export const LAENGE_WUNSCH = 60;
export const HOECHSTENS_WUENSCHE = 30;

function pruefeEingabe(roh: unknown, person: string): WunschEingabe {
  if (!istObjekt(roh)) throw ungueltig('Der Wunsch fehlt.', [{ feld: 'wunsch', grund: 'fehlt' }]);
  const felder: FeldFehler[] = [];
  if (!istText(roh.id) || roh.id.trim() === '' || roh.id.length > 100) felder.push({ feld: 'id', grund: 'fehlt' });
  if (roh.person !== person) felder.push({ feld: 'person', grund: 'fremd' });
  const text = istText(roh.text) ? roh.text.trim().replace(/\s+/g, ' ') : '';
  if (text === '') felder.push({ feld: 'text', grund: 'leer' });
  else if (Array.from(text).length > LAENGE_WUNSCH) felder.push({ feld: 'text', grund: 'zu_lang' });
  if (typeof roh.geloescht !== 'boolean') felder.push({ feld: 'geloescht', grund: 'wahrheitswert' });
  if (felder.length > 0) throw ungueltig('Der Wunsch ist ungültig.', felder);
  return { id: roh.id as string, person: roh.person as WunschEingabe['person'], text, geloescht: roh.geloescht as boolean };
}

export function wunschSpeichern(kontext: AktionsKontext, daten: Anfrage['wunsch_speichern']): Antwort['wunsch_speichern'] {
  const person = angemeldet(kontext);
  const op_id = opIdVon(daten);
  const eingabe = pruefeEingabe((daten as { wunsch?: unknown }).wunsch, person);

  return einmalig(kontext, op_id, () => {
    const { tabellen } = kontext.umgebung;
    const zeilen = liesBlatt(tabellen, 'Wünsche');
    const i = zeilen.findIndex((z) => z.id === eingabe.id);
    if (i >= 0 && zeilen[i]!.letzte_op_id === op_id) {
      const w = zeileZuWunsch(zeilen[i]!);
      return { wunsch: w, rev: w.rev };
    }
    if (i >= 0 && zeilen[i]!.person !== person) throw ungueltig('Diesen Wunsch darf nur die andere Person ändern.', [{ feld: 'id', grund: 'fremd' }]);
    if (!eingabe.geloescht) {
      const aktiv = zeilen.filter((z) => z.person === person && z.geloescht !== true && z.id !== eingabe.id).length;
      if (aktiv >= HOECHSTENS_WUENSCHE) throw ungueltig(`Höchstens ${HOECHSTENS_WUENSCHE} Wünsche je Person.`, [{ feld: 'wunsch', grund: 'zu_viele' }]);
    }

    const rev = naechsteRev(tabellen);
    const wunsch: Wunsch = { ...eingabe, geaendert_am: kontext.jetzt_text, rev };
    const zeile: Zeile = { ...wunsch, letzte_op_id: op_id };
    if (i >= 0) tabellen.schreibe('Wünsche', i + 1, zeile);
    else tabellen.haengeAn('Wünsche', [zeile]);
    tabellen.spuele();
    return { wunsch, rev };
  });
}
