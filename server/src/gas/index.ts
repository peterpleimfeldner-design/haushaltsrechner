/**
 * Dünne Adapter auf die Apps-Script-Globals (SpreadsheetApp, DriveApp, LockService, CacheService,
 * PropertiesService, UrlFetchApp, Utilities, CalendarApp, MailApp, ScriptApp). Welle 1, Agent 1E.
 */
import type { Umgebung } from '../kern/umgebung';
import {
  bauAblage,
  bauEigenschaften,
  bauKalender,
  bauKrypto,
  bauNetz,
  bauPost,
  bauSperre,
  bauZwischenspeicher,
} from './dienste';
import { BlattTabellen } from './tabellen';

export { richteEin } from './einrichten';

/** Baut die Umgebung aus den Apps-Script-Globals. Das Sheet wird erst beim ersten Tabellenzugriff geöffnet. */
export function bauUmgebung(): Umgebung {
  const eigenschaften = bauEigenschaften();
  let tabellen: BlattTabellen | null = null;
  const sheet = (): BlattTabellen => {
    if (!tabellen) {
      const id = eigenschaften.hole('SHEET_ID');
      if (!id) throw new Error('SHEET_ID fehlt. Bitte einrichten() ausführen.');
      tabellen = new BlattTabellen(SpreadsheetApp.openById(id));
    }
    return tabellen;
  };
  return {
    tabellen: {
      lies: (b) => sheet().lies(b),
      haengeAn: (b, z) => sheet().haengeAn(b, z),
      schreibe: (b, n, z) => sheet().schreibe(b, n, z),
      schreibeSpalte: (b, s, w) => sheet().schreibeSpalte(b, s, w),
      spuele: () => SpreadsheetApp.flush(),
    },
    ablage: bauAblage(eigenschaften),
    sperre: bauSperre(),
    zwischenspeicher: bauZwischenspeicher(),
    eigenschaften,
    netz: bauNetz(),
    uhr: { jetzt: () => new Date() },
    krypto: bauKrypto(),
    kalender: bauKalender(),
    post: bauPost(),
  };
}
