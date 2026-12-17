/**
 * Adapter `Tabellen` auf SpreadsheetApp. Spalten werden über die Kopfzeile gefunden (A1), fehlende
 * Pflichtspalten ergeben einen klaren Fehler (A2). Jeder Text wird vor `setValues` gegen Formeln geschützt.
 */
import { schuetzeText } from '../kern/tabellenzugriff';
import { SPALTEN, type BlattName, type Tabellen, type Zeile, type Zellwert } from '../kern/umgebung';

type Blatt = GoogleAppsScript.Spreadsheet.Sheet;
type Wert = string | number | boolean | Date;

function zelle(w: Zellwert | undefined): Wert {
  if (w === null || w === undefined) return '';
  return typeof w === 'string' ? schuetzeText(w) : w;
}

export class BlattTabellen implements Tabellen {
  private readonly koepfe = new Map<BlattName, { blatt: Blatt; kopf: string[] }>();

  constructor(private readonly tabelle: GoogleAppsScript.Spreadsheet.Spreadsheet) {}

  private hole(name: BlattName): { blatt: Blatt; kopf: string[] } {
    const da = this.koepfe.get(name);
    if (da) return da;
    const blatt = this.tabelle.getSheetByName(name);
    if (!blatt) throw new Error(`Blatt „${name}“ fehlt. Bitte einrichten() ausführen.`);
    const breite = blatt.getLastColumn();
    const kopf = breite > 0 ? blatt.getRange(1, 1, 1, breite).getValues()[0]!.map((w) => String(w).trim()) : [];
    for (const spalte of SPALTEN[name]) {
      if (!kopf.includes(spalte)) throw new Error(`Blatt ${name}: Spalte „${spalte}“ fehlt. Bitte einrichten() erneut ausführen.`);
    }
    const eintrag = { blatt, kopf };
    this.koepfe.set(name, eintrag);
    return eintrag;
  }

  lies(name: BlattName): Zeile[] {
    const { blatt, kopf } = this.hole(name);
    const hoehe = blatt.getLastRow() - 1;
    if (hoehe < 1) return [];
    return blatt.getRange(2, 1, hoehe, kopf.length).getValues().map((werte) => {
      const zeile: Zeile = {};
      kopf.forEach((spalte, i) => { if (spalte) zeile[spalte] = werte[i] as Zellwert; });
      return zeile;
    });
  }

  haengeAn(name: BlattName, zeilen: Zeile[]): void {
    if (zeilen.length === 0) return;
    const { blatt, kopf } = this.hole(name);
    const werte = zeilen.map((z) => kopf.map((spalte) => (spalte ? zelle(z[spalte]) : '')));
    blatt.getRange(blatt.getLastRow() + 1, 1, werte.length, kopf.length).setValues(werte);
  }

  schreibe(name: BlattName, zeilenNr: number, zeile: Zeile): void {
    const { blatt, kopf } = this.hole(name);
    this.pruefeNr(blatt, name, zeilenNr);
    blatt.getRange(zeilenNr + 1, 1, 1, kopf.length).setValues([kopf.map((spalte) => (spalte ? zelle(zeile[spalte]) : ''))]);
  }

  /** Ein `setValues` für die ganze Spalte (Teil 1, 1.6, `abrechnung_abschliessen`). */
  schreibeSpalte(name: BlattName, spalte: string, werte: Map<number, Zellwert>): void {
    if (werte.size === 0) return;
    const { blatt, kopf } = this.hole(name);
    const index = kopf.indexOf(spalte);
    if (index < 0) throw new Error(`Blatt ${name}: Spalte „${spalte}“ fehlt.`);
    for (const nr of werte.keys()) this.pruefeNr(blatt, name, nr);
    const bereich = blatt.getRange(2, index + 1, blatt.getLastRow() - 1, 1);
    // Auch unveränderte Zellen neu schützen: Sheets liefert Text ohne den Apostroph zurück.
    const spaltenWerte = bereich.getValues().map(([w]) => [zelle(w as Zellwert)]);
    for (const [nr, wert] of werte) spaltenWerte[nr - 1]![0] = zelle(wert);
    bereich.setValues(spaltenWerte);
  }

  spuele(): void {
    SpreadsheetApp.flush();
  }

  private pruefeNr(blatt: Blatt, name: BlattName, nr: number): void {
    const anzahl = blatt.getLastRow() - 1;
    if (!Number.isInteger(nr) || nr < 1 || nr > anzahl) throw new Error(`Blatt ${name}: Zeile ${nr} gibt es nicht (1 bis ${anzahl}).`);
  }
}
