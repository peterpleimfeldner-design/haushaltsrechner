import type { Anfrage, Antwort, FeldFehler } from '@haushalt/shared/api';
import { istGueltigesDatum } from '@haushalt/shared/datum';
import type { Anlass, AnlassEingabe, Person } from '@haushalt/shared/typen';
import { normalisiere } from '@haushalt/shared/vorschlaege';
import { eintragZuZeile, liesBlatt, naechsteRev, zeileZuEintrag } from '../tabellenzugriff';
import type { AktionsKontext, Zeile } from '../umgebung';
import { angemeldet, einmalig, istObjekt, istText, opIdVon, ungueltig } from './gemeinsam_2b';

const LAENGE_NAME = 40;

function zeileZuAnlass(z: Zeile): Anlass {
  return {
    id: String(z.id),
    name: String(z.name),
    von_datum: String(z.von_datum ?? '') as Anlass['von_datum'],
    bis_datum: String(z.bis_datum ?? '') as Anlass['bis_datum'],
    vorschlagen: z.vorschlagen === true,
    abgeschlossen: z.abgeschlossen === true,
    geloescht: z.geloescht === true,
    geaendert_von: z.geaendert_von as Person,
    geaendert_am: String(z.geaendert_am),
    rev: Number(z.rev),
  };
}

const istDatumOderLeer = (x: unknown): x is string => istText(x) && (x === '' || istGueltigesDatum(x));

/** Prüft die Eingabe ohne Blick ins Sheet; wirft `UNGUELTIG` mit allen Feldfehlern. */
function pruefeEingabe(roh: unknown, alter_name: unknown): { eingabe: AnlassEingabe; alter_name: string | null } {
  if (!istObjekt(roh)) throw ungueltig('Der Anlass fehlt.', [{ feld: 'anlass', grund: 'fehlt' }]);
  const felder: FeldFehler[] = [];
  if (!istText(roh.id) || roh.id.trim() === '' || roh.id.length > 100) felder.push({ feld: 'id', grund: 'fehlt' });
  const name = istText(roh.name) ? roh.name.trim().replace(/\s+/g, ' ') : '';
  if (!istText(roh.name) || name === '') felder.push({ feld: 'name', grund: 'leer' });
  else if (Array.from(name).length > LAENGE_NAME || /[\r\n\u2028\u2029]/.test(roh.name)) felder.push({ feld: 'name', grund: 'zu_lang' });
  if (!istDatumOderLeer(roh.von_datum)) felder.push({ feld: 'von_datum', grund: 'datum' });
  if (!istDatumOderLeer(roh.bis_datum)) felder.push({ feld: 'bis_datum', grund: 'datum' });
  if (istDatumOderLeer(roh.von_datum) && istDatumOderLeer(roh.bis_datum) && roh.von_datum !== '' && roh.bis_datum !== '' && roh.von_datum > roh.bis_datum) {
    felder.push({ feld: 'bis_datum', grund: 'vor_von' });
  }
  for (const feld of ['vorschlagen', 'abgeschlossen', 'geloescht'] as const) {
    if (typeof roh[feld] !== 'boolean') felder.push({ feld, grund: 'wahrheitswert' });
  }
  if (alter_name !== undefined && alter_name !== null && !istText(alter_name)) felder.push({ feld: 'alter_name', grund: 'text' });
  if (felder.length > 0) throw ungueltig('Der Anlass ist ungültig.', felder);
  return {
    eingabe: {
      id: roh.id as string,
      name,
      von_datum: roh.von_datum as AnlassEingabe['von_datum'],
      bis_datum: roh.bis_datum as AnlassEingabe['bis_datum'],
      vorschlagen: roh.vorschlagen as boolean,
      abgeschlossen: roh.abgeschlossen as boolean,
      geloescht: roh.geloescht as boolean,
    },
    alter_name: istText(alter_name) && alter_name.trim() !== '' ? alter_name : null,
  };
}

/**
 * Aktion `anlass_speichern` (Teil 1, 1.12): Anlegen, Ändern und Löschen (Markierung) eines Anlasses.
 * Name eindeutig ohne Groß/Klein unter den nicht gelöschten Anlässen. Ist `alter_name` gesetzt und anders als
 * `name`, bekommen unter derselben Sperre alle Einträge mit dem alten Namen (Vergleich über `normalisiere`,
 * auch abgerechnete und gelöschte) den neuen; deren `version` und `rev` steigen. Löschen ändert keine Einträge.
 */
export function anlassSpeichern(kontext: AktionsKontext, daten: Anfrage['anlass_speichern']): Antwort['anlass_speichern'] {
  const person = angemeldet(kontext);
  const op_id = opIdVon(daten);
  const { eingabe, alter_name } = pruefeEingabe(daten.anlass, daten.alter_name);

  return einmalig(kontext, op_id, () => {
    const { tabellen } = kontext.umgebung;
    const zeilen = liesBlatt(tabellen, 'Anlässe');
    const i = zeilen.findIndex((z) => z.id === eingabe.id);
    if (i >= 0 && zeilen[i]!.letzte_op_id === op_id) {
      const anlass = zeileZuAnlass(zeilen[i]!);
      return { anlass, geaenderte_eintraege: 0, rev: anlass.rev };
    }

    const schluessel = normalisiere(eingabe.name);
    if (!eingabe.geloescht) {
      const doppelt = zeilen.some((z) => z.id !== eingabe.id && z.geloescht !== true && normalisiere(String(z.name)) === schluessel);
      if (doppelt) throw ungueltig('Diesen Anlass gibt es schon.', [{ feld: 'name', grund: 'doppelt' }]);
    }

    const rev = naechsteRev(tabellen);
    const anlass: Anlass = { ...eingabe, geaendert_von: person, geaendert_am: kontext.jetzt_text, rev };
    const zeile: Zeile = { ...anlass, letzte_op_id: op_id };
    if (i >= 0) tabellen.schreibe('Anlässe', i + 1, zeile);
    else tabellen.haengeAn('Anlässe', [zeile]);

    let geaenderte_eintraege = 0;
    if (alter_name !== null && alter_name !== eingabe.name) {
      const alt = normalisiere(alter_name);
      liesBlatt(tabellen, 'Einträge').forEach((z, k) => {
        const e = zeileZuEintrag(z);
        if (normalisiere(e.anlass) !== alt || e.anlass === eingabe.name) return;
        const neu = { ...e, anlass: eingabe.name, version: e.version + 1, rev, geaendert_von: person, geaendert_am: kontext.jetzt_text };
        tabellen.schreibe('Einträge', k + 1, eintragZuZeile(neu));
        geaenderte_eintraege++;
      });
    }
    tabellen.spuele();
    return { anlass, geaenderte_eintraege, rev };
  });
}
