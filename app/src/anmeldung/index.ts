/**
 * Anmeldung (Teil 1, 1.5): ID-Token von Google gegen ein Sitzungstoken des Servers tauschen,
 * still erneuern, abmelden. Abmelden löscht alle lokalen Daten; die Einstellungen am Gerät bleiben.
 *
 * Drossel: `NICHT_ANGEMELDET` mit `details.grund = 'DROSSEL'` löscht nichts. Nur `NICHT_ERLAUBT` löscht.
 */
import type { Antwort, Ergebnis } from '@haushalt/shared/api';
import { rufe } from '../api/klient';
import { DB_NAME, loescheDatenbank } from '../daten/db';
import { EINSTELLUNGEN_SCHLUESSEL } from '../einstellungen/typen';
import { holeIdTokenStill, verhindereAutoAuswahl } from './gis';
import { loescheSitzung, speichereSitzung } from './sitzung';

export { leseSitzung, loescheSitzung, type GespeicherteSitzung } from './sitzung';
export { holeIdTokenStill, ladeGis, zeichneAnmeldeKnopf } from './gis';

/** Tauscht das ID-Token gegen ein Sitzungstoken und speichert Person und Namen. */
export async function meldeAn(id_token: string): Promise<Ergebnis<Antwort['anmelden']>> {
  const e = await rufe('anmelden', { id_token });
  if (e.ok) {
    speichereSitzung({ sitzung: e.daten.sitzung, person: e.daten.person, namen: e.daten.namen, gueltig_bis: e.daten.gueltig_bis });
  }
  return e;
}

/** Erneuert die Sitzung ohne Zutun (One Tap). `true` bei Erfolg. */
export async function meldeStillAn(clientId: string): Promise<boolean> {
  if (!clientId) return false;
  const token = await holeIdTokenStill(clientId);
  if (!token) return false;
  const e = await meldeAn(token);
  return e.ok;
}

/** Ist die Anmeldung nur gedrosselt (nicht abgelehnt)? Dann warten und später erneut versuchen. */
export function istGedrosselt(e: Ergebnis<unknown>): boolean {
  return !e.ok && e.code === 'NICHT_ANGEMELDET' && e.details?.['grund'] === 'DROSSEL';
}

/**
 * Löscht alle Speicher der App im Gerät: Sitzung, IndexedDB (Kopie, Warteschlange, Fotos, Entwurf)
 * und alle weiteren `hr.`-Einträge außer den Einstellungen am Gerät (W12).
 * Offene Verbindungen zur Datenbank vorher schließen.
 */
export async function loescheLokaleDaten(dbName: string = DB_NAME): Promise<void> {
  loescheSitzung();
  verhindereAutoAuswahl();
  try {
    const s = globalThis.localStorage;
    const weg: string[] = [];
    for (let i = 0; i < s.length; i++) {
      const k = s.key(i);
      if (k && k.startsWith('hr.') && k !== EINSTELLUNGEN_SCHLUESSEL) weg.push(k);
    }
    for (const k of weg) s.removeItem(k);
  } catch {
    // kein Speicher
  }
  await loescheDatenbank(dbName);
}
