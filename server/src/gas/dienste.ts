/**
 * Adapter auf DriveApp, LockService, CacheService, PropertiesService, UrlFetchApp, Utilities,
 * CalendarApp und MailApp. Jede Funktion ist ein dünner Durchgriff ohne eigene Logik.
 */
import {
  AktionsFehler,
  type Ablage,
  type Eigenschaften,
  type Kalender,
  type Krypto,
  type Netz,
  type Post,
  type Sperre,
  type Zwischenspeicher,
} from '../kern/umgebung';

type Ordner = GoogleAppsScript.Drive.Folder;

/** Ordner unter `wurzel` entlang `pfad`; fehlende werden angelegt (oder `null`, wenn `anlegen` falsch ist). */
export function unterordner(wurzel: Ordner, pfad: string[], anlegen: boolean): Ordner | null {
  let ordner = wurzel;
  for (const name of pfad) {
    const treffer = ordner.getFoldersByName(name);
    if (treffer.hasNext()) ordner = treffer.next();
    else if (anlegen) ordner = ordner.createFolder(name);
    else return null;
  }
  return ordner;
}

export function bauAblage(eigenschaften: Eigenschaften): Ablage {
  const wurzel = (): Ordner => DriveApp.getFolderById(eigenschaften.hole('ORDNER_ID') ?? '');
  return {
    lege(pfad, name, mime, base64) {
      const blob = Utilities.newBlob(Utilities.base64Decode(base64), mime, name);
      return unterordner(wurzel(), pfad, true)!.createFile(blob).getId();
    },
    finde(pfad, name) {
      const ordner = unterordner(wurzel(), pfad, false);
      const treffer = ordner?.getFilesByName(name);
      return treffer?.hasNext() ? treffer.next().getId() : null;
    },
    hole(dateiId) {
      let datei: GoogleAppsScript.Drive.File;
      try {
        datei = DriveApp.getFileById(dateiId);
      } catch {
        return null;
      }
      const belege = unterordner(wurzel(), ['Belege'], false);
      if (!belege) return null;
      // Erlaubt sind Dateien in `Belege` und eine Ebene darunter (`Belege/JJJJ-MM`).
      const liegtUnterBelege = (ordner: Ordner, tiefe: number): boolean => {
        if (ordner.getId() === belege.getId()) return true;
        const eltern = ordner.getParents();
        return tiefe > 0 && eltern.hasNext() && liegtUnterBelege(eltern.next(), tiefe - 1);
      };
      const eltern = datei.getParents();
      if (!eltern.hasNext() || !liegtUnterBelege(eltern.next(), 1)) return null;
      return { mime: datei.getMimeType(), base64: Utilities.base64Encode(datei.getBlob().getBytes()) };
    },
  };
}

export function bauSperre(): Sperre {
  return {
    mit(arbeit) {
      const sperre = LockService.getScriptLock();
      if (!sperre.tryLock(8000)) {
        throw new AktionsFehler('BELEGT', 'Der Server ist gerade beschäftigt. Bitte gleich noch einmal versuchen.');
      }
      // Apps Script puffert Schreibvorgänge. Ohne Spülen vor der Freigabe läse die nächste Ausführung
      // noch den alten Stand (gleiche letzte Zeile, alte rev) und überschriebe einen neuen Eintrag.
      let gelungen = false;
      try {
        const ergebnis = arbeit();
        SpreadsheetApp.flush();
        gelungen = true;
        return ergebnis;
      } finally {
        if (!gelungen) {
          try {
            SpreadsheetApp.flush();
          } catch {
            // Der eigentliche Fehler geht vor.
          }
        }
        sperre.releaseLock();
      }
    },
  };
}

export function bauZwischenspeicher(): Zwischenspeicher {
  const speicher = CacheService.getScriptCache();
  return {
    hole: (k) => speicher.get(k),
    setze: (k, v, sekunden) => speicher.put(k, v, sekunden),
  };
}

export function bauEigenschaften(): Eigenschaften {
  const eig = PropertiesService.getScriptProperties();
  return {
    hole: (k) => eig.getProperty(k),
    setze: (k, v) => { eig.setProperty(k, v); },
  };
}

export function bauNetz(): Netz {
  return {
    rufe(url, o) {
      const parameter: GoogleAppsScript.URL_Fetch.URLFetchRequestOptions = { method: o.methode, muteHttpExceptions: true };
      if (o.kopfzeilen) parameter.headers = o.kopfzeilen;
      if (o.inhaltstyp) parameter.contentType = o.inhaltstyp;
      if (o.nutzlast !== undefined) parameter.payload = o.nutzlast;
      const antwort = UrlFetchApp.fetch(url, parameter);
      return { status: antwort.getResponseCode(), text: antwort.getContentText() };
    },
  };
}

/** base64url ohne Auffüllung (wie `Buffer#toString('base64url')`). */
const base64url = (bytes: number[]): string => Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, '');

export function bauKrypto(): Krypto {
  const utf8 = Utilities.Charset.UTF_8;
  const sha = (text: string): number[] => Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, utf8);
  return {
    hmacSha256: (geheimnis, text) => base64url(Utilities.computeHmacSha256Signature(text, geheimnis, utf8)),
    sha256: (text) => base64url(sha(text)),
    zufallBase64(anzahl) {
      // Apps Script hat keinen Zufallsgenerator für Bytes; getUuid() beruht auf einem sicheren Zufall.
      const bytes: number[] = [];
      while (bytes.length < anzahl) bytes.push(...sha(Utilities.getUuid() + Utilities.getUuid()));
      return Utilities.base64Encode(bytes.slice(0, anzahl));
    },
    zufallZahl(grenze) {
      if (!Number.isInteger(grenze) || grenze < 1) throw new RangeError(`zufallZahl: Grenze ${grenze} ist keine ganze Zahl ≥ 1.`);
      return Math.floor(Math.random() * grenze);
    },
  };
}

/** `haushaltsrechner=rueckblick-2026-11` → Schlüssel und Wert für `setTag`. */
function teileKennung(kennung: string): [string, string] {
  const i = kennung.indexOf('=');
  return i < 0 ? [kennung, '1'] : [kennung.slice(0, i), kennung.slice(i + 1)];
}

/** Suchfenster für `findeTermin`: Termine entstehen am 1. bis 7. des Folgemonats. */
const SUCHFENSTER_MS = 62 * 86_400_000;

export function bauKalender(): Kalender {
  return {
    legeTermin(t) {
      const termin = CalendarApp.getDefaultCalendar().createEvent(t.titel, t.beginn, t.ende, {
        description: t.beschreibung,
        guests: t.gaeste.join(','),
        sendInvites: t.einladungen_senden,
      });
      if (t.erinnerung_minuten !== null) termin.addPopupReminder(t.erinnerung_minuten);
      const [schluessel, wert] = teileKennung(t.kennung);
      termin.setTag(schluessel, wert);
      return termin.getId();
    },
    findeTermin(kennung) {
      const [schluessel, wert] = teileKennung(kennung);
      const jetzt = Date.now();
      const termine = CalendarApp.getDefaultCalendar().getEvents(new Date(jetzt - SUCHFENSTER_MS), new Date(jetzt + SUCHFENSTER_MS));
      return termine.find((t) => t.getTag(schluessel) === wert)?.getId() ?? null;
    },
  };
}

export function bauPost(): Post {
  return {
    sende(an, betreff, text) {
      if (an.length > 0) MailApp.sendEmail(an.join(','), betreff, text);
    },
  };
}
