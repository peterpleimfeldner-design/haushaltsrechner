/**
 * `einrichten()`: einmalig und wiederholbar (Teil 1, 1.2, 1.3 und 1.12). Legt an, was fehlt, und
 * überschreibt nichts: Ordner mit `Belege`, Sheet `Haushaltsbuch`, alle Blätter mit Kopfzeile, Textformat `@`,
 * Warn-Schutz, fehlende Spalten am rechten Rand, Startwerte, Skript-Eigenschaften und genau einen Zeitauslöser.
 */
import { ergaenzeStartwerte, spaltenArt } from '../kern/tabellenzugriff';
import { BLAETTER, SPALTEN, type BlattName } from '../kern/umgebung';
import { bauEigenschaften, bauKrypto, unterordner } from './dienste';
import { BlattTabellen } from './tabellen';

const AUSLOESER_FUNKTION = 'taeglich';

function holeOrdner(id: string | null): GoogleAppsScript.Drive.Folder | null {
  if (!id) return null;
  try {
    return DriveApp.getFolderById(id);
  } catch {
    return null;
  }
}

function holeTabelle(id: string | null): GoogleAppsScript.Spreadsheet.Spreadsheet | null {
  if (!id) return null;
  try {
    return SpreadsheetApp.openById(id);
  } catch {
    return null;
  }
}

function richteBlattEin(tabelle: GoogleAppsScript.Spreadsheet.Spreadsheet, name: BlattName): void {
  const blatt = tabelle.getSheetByName(name) ?? tabelle.insertSheet(name);
  const breite = blatt.getLastColumn();
  const kopf = breite > 0 ? blatt.getRange(1, 1, 1, breite).getValues()[0]!.map((w) => String(w).trim()) : [];
  const fehlend = SPALTEN[name].filter((s) => !kopf.includes(s));
  if (fehlend.length > 0) {
    blatt.getRange(1, breite + 1, 1, fehlend.length).setValues([fehlend]);
    kopf.push(...fehlend);
  }
  kopf.forEach((spalte, i) => {
    if (SPALTEN[name].includes(spalte) && spaltenArt(spalte) === 'text') {
      blatt.getRange(1, i + 1, blatt.getMaxRows(), 1).setNumberFormat('@');
    }
  });
  blatt.setFrozenRows(1);
  if (blatt.getProtections(SpreadsheetApp.ProtectionType.SHEET).length === 0) blatt.protect().setWarningOnly(true);
}

/** Genau ein täglicher Auslöser für `taeglich` um etwa 7 Uhr in Wien; Doppelte werden entfernt. */
function richteAusloeserEin(): void {
  const vorhanden = ScriptApp.getProjectTriggers().filter((a) => a.getHandlerFunction() === AUSLOESER_FUNKTION);
  vorhanden.slice(1).forEach((a) => ScriptApp.deleteTrigger(a));
  if (vorhanden.length === 0) {
    ScriptApp.newTrigger(AUSLOESER_FUNKTION).timeBased().everyDays(1).atHour(7).inTimezone('Europe/Vienna').create();
  }
}

export function richteEin(): void {
  const eig = bauEigenschaften();

  let ordner = holeOrdner(eig.hole('ORDNER_ID'));
  if (!ordner) {
    ordner = DriveApp.createFolder('Haushaltsrechner');
    eig.setze('ORDNER_ID', ordner.getId());
  }
  unterordner(ordner, ['Belege'], true);

  let tabelle = holeTabelle(eig.hole('SHEET_ID'));
  const neu = !tabelle;
  if (!tabelle) {
    tabelle = SpreadsheetApp.create('Haushaltsbuch');
    DriveApp.getFileById(tabelle.getId()).moveTo(ordner);
    eig.setze('SHEET_ID', tabelle.getId());
  }
  const vorher = tabelle.getSheets();
  for (const name of BLAETTER) richteBlattEin(tabelle, name);
  // Das leere Startblatt einer neuen Tabelle wird entfernt.
  if (neu) for (const blatt of vorher) if (!(BLAETTER as readonly string[]).includes(blatt.getName())) tabelle.deleteSheet(blatt);

  ergaenzeStartwerte(new BlattTabellen(tabelle), new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'));

  if (!eig.hole('SITZUNG_GEHEIMNIS')) eig.setze('SITZUNG_GEHEIMNIS', bauKrypto().zufallBase64(32));
  if (!eig.hole('SITZUNG_GEN')) eig.setze('SITZUNG_GEN', '1');
  richteAusloeserEin();
  SpreadsheetApp.flush();
}
