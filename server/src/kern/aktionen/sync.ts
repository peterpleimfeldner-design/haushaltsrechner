/**
 * Aktion `sync` (Teil 1, 1.6 und 1.12): liefert alle Zeilen mit `rev > seit_rev`, die Einstellungen
 * immer vollständig, und bucht vorher einmal am Tag die fälligen wiederkehrenden Ausgaben (1.7).
 * Welle 2, Agent 2A.
 */
import type { Anfrage, Antwort } from '@haushalt/shared/api';
import type {
  Abrechnung,
  AbzeichenZeile,
  Anlass,
  Budget,
  Einstellungen,
  GespeicherterFilter,
  Kategorie,
  Pruefstand,
  Vorlage,
  Wunsch,
  Zahlungsart,
} from '@haushalt/shared/typen';
import { EINSTELLUNGEN_STANDARD } from '@haushalt/shared/typen';
import { buchungslauf } from '../buchungslauf';
import { aktuelleRev, liesBlatt } from '../tabellenzugriff';
import { META, SPALTEN, type AktionsKontext, type BlattName, type Tabellen } from '../umgebung';
import { fuerAntwort, liesEintraege, liesZeilenAls, ohneOpId, personAus, ungueltig } from './eintrag_speichern';

/** Wert von `Meta.wiederkehrend_lauf` (leer, wenn es ihn nicht gibt). */
function letzterLauf(tabellen: Tabellen): { nr: number | null; wert: string } {
  const zeilen = liesBlatt(tabellen, 'Meta');
  const i = zeilen.findIndex((z) => z['schluessel'] === META.wiederkehrend_lauf);
  return i < 0 ? { nr: null, wert: '' } : { nr: i + 1, wert: String(zeilen[i]!['wert'] ?? '') };
}

function setzeLauf(tabellen: Tabellen, heute: string): void {
  const { nr } = letzterLauf(tabellen);
  const zeile = { schluessel: META.wiederkehrend_lauf, wert: heute };
  if (nr === null) tabellen.haengeAn('Meta', [zeile]);
  else tabellen.schreibe('Meta', nr, zeile);
}

/** Bucht, falls heute noch kein Lauf war. Nur unter der Sperre aufrufen. Liefert die IDs der neuen Einträge. */
function bucheEinmalAmTag(kontext: AktionsKontext): string[] {
  const { tabellen } = kontext.umgebung;
  if (letzterLauf(tabellen).wert >= kontext.heute) return [];
  const ids = buchungslauf(tabellen, kontext.heute, kontext.jetzt_text, personAus(kontext));
  setzeLauf(tabellen, kontext.heute);
  return ids;
}

/** Erste Spalte des Blatts ist der Schlüssel; Zeilen ohne Schlüssel sind leer und fallen weg. */
function zeilen<T>(tabellen: Tabellen, blatt: BlattName, seit: number): T[] {
  const schluessel = SPALTEN[blatt][0]!;
  return liesZeilenAls<Record<string, unknown>>(tabellen, blatt)
    .filter((z) => z[schluessel] !== '' && Number(z['rev']) > seit)
    .map((z) => ohneOpId(z) as T);
}

function einstellungen(tabellen: Tabellen): Einstellungen {
  const werte: Record<string, string> = { ...EINSTELLUNGEN_STANDARD };
  for (const z of liesBlatt(tabellen, 'Einstellungen')) {
    const s = String(z['schluessel'] ?? '');
    if (Object.prototype.hasOwnProperty.call(EINSTELLUNGEN_STANDARD, s)) werte[s] = String(z['wert'] ?? '');
  }
  return werte as Einstellungen;
}

export function sync(kontext: AktionsKontext, daten: Anfrage['sync']): Antwort['sync'] {
  personAus(kontext);
  const seit_rev = daten?.seit_rev;
  if (!Number.isInteger(seit_rev) || seit_rev < 0) throw ungueltig([{ feld: 'seit_rev', grund: 'ungueltig' }]);

  // Alles unter einer Sperre: Ein gleichzeitiger Schreiber erhöht zuerst `Meta.rev` und schreibt danach
  // seine Zeilen. Ohne Sperre könnte `sync` die neue rev ohne die Zeilen liefern; das Gerät bekäme sie nie mehr.
  return kontext.umgebung.sperre.mit(() => {
    const neu_gebucht = bucheEinmalAmTag(kontext);
    const { tabellen } = kontext.umgebung;
    const rev = aktuelleRev(tabellen);
    const voll = seit_rev === 0 || seit_rev > rev;
    const seit = voll ? 0 : seit_rev;

    return {
      rev,
      voll,
      eintraege: liesEintraege(tabellen)
        .map((x) => x.eintrag)
        .filter((e) => e.id !== '' && e.rev > seit)
        .map(fuerAntwort),
      kategorien: zeilen<Kategorie>(tabellen, 'Kategorien', seit),
      zahlungsarten: zeilen<Zahlungsart>(tabellen, 'Zahlungsarten', seit),
      filter: zeilen<GespeicherterFilter>(tabellen, 'Filter', seit),
      abrechnungen: zeilen<Abrechnung>(tabellen, 'Abrechnungen', seit),
      pruefstand: zeilen<Pruefstand>(tabellen, 'Prüfstand', seit),
      wiederkehrend: zeilen<Vorlage>(tabellen, 'Wiederkehrend', seit),
      neu_gebucht,
      einstellungen: einstellungen(tabellen),
      budgets: zeilen<Budget>(tabellen, 'Budgets', seit),
      anlaesse: zeilen<Anlass>(tabellen, 'Anlässe', seit),
      abzeichen: zeilen<AbzeichenZeile>(tabellen, 'Abzeichen', seit),
      wuensche: zeilen<Wunsch>(tabellen, 'Wünsche', seit),
    };
  });
}
