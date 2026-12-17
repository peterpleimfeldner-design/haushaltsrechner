import type { Anfrage, Antwort, FeldFehler } from '@haushalt/shared/api';
import { EINSTELLUNGEN_STANDARD, EINSTELLUNGEN_WERTE, type Einstellungen, type EinstellungSchluessel } from '@haushalt/shared/typen';
import { liesBlatt, naechsteRev } from '../tabellenzugriff';
import type { AktionsKontext, Zeile } from '../umgebung';
import { angemeldet, einmalig, istObjekt, opIdVon, ungueltig } from './gemeinsam_2b';

const SCHLUESSEL = Object.keys(EINSTELLUNGEN_STANDARD) as EinstellungSchluessel[];

function istSchluessel(s: string): s is EinstellungSchluessel {
  return (SCHLUESSEL as string[]).includes(s);
}

/** Alle Einstellungen aus den Zeilen; fehlende Zeilen und unbekannte Werte liefern den Standardwert. */
export function einstellungenAus(zeilen: readonly Zeile[]): Einstellungen {
  const werte: Einstellungen = { ...EINSTELLUNGEN_STANDARD };
  for (const z of zeilen) {
    const s = String(z.schluessel);
    const w = String(z.wert);
    if (istSchluessel(s) && EINSTELLUNGEN_WERTE[s].includes(w)) werte[s] = w;
  }
  return werte;
}

/**
 * Aktion `einstellungen_speichern` (Teil 1, 1.12): Schalter der Zusatzfunktionen und Avatare beider Personen.
 * Unbekannte Schlüssel und ungültige Werte → `UNGUELTIG`. Antwort: alle Einstellungen.
 */
export function einstellungenSpeichern(kontext: AktionsKontext, daten: Anfrage['einstellungen_speichern']): Antwort['einstellungen_speichern'] {
  const person = angemeldet(kontext);
  const op_id = opIdVon(daten);
  const werte: unknown = daten.werte;
  if (!istObjekt(werte)) throw ungueltig('Die Werte fehlen.', [{ feld: 'werte', grund: 'fehlt' }]);
  const paare = Object.entries(werte);
  if (paare.length === 0) throw ungueltig('Es gibt nichts zu speichern.', [{ feld: 'werte', grund: 'leer' }]);
  const felder: FeldFehler[] = [];
  for (const [s, w] of paare) {
    if (!istSchluessel(s)) felder.push({ feld: s, grund: 'unbekannt' });
    else if (typeof w !== 'string' || !EINSTELLUNGEN_WERTE[s].includes(w)) felder.push({ feld: s, grund: 'ungueltig' });
  }
  if (felder.length > 0) throw ungueltig('Diese Einstellung gibt es nicht oder der Wert passt nicht.', felder);

  return einmalig(kontext, op_id, () => {
    const { tabellen } = kontext.umgebung;
    const zeilen = liesBlatt(tabellen, 'Einstellungen');
    const rev = naechsteRev(tabellen);
    const neu: Zeile[] = [];
    for (const [s, w] of paare) {
      const zeile: Zeile = { schluessel: s, wert: w as string, geaendert_von: person, geaendert_am: kontext.jetzt_text, rev };
      const i = zeilen.findIndex((z) => z.schluessel === s);
      if (i >= 0) {
        tabellen.schreibe('Einstellungen', i + 1, zeile);
        zeilen[i] = zeile;
      } else {
        neu.push(zeile);
      }
    }
    if (neu.length > 0) tabellen.haengeAn('Einstellungen', neu);
    tabellen.spuele();
    return { einstellungen: einstellungenAus([...zeilen, ...neu]), rev };
  });
}
