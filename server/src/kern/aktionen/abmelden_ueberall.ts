import type { Anfrage, Antwort } from '@haushalt/shared/api';
import { naechsteRev } from '../tabellenzugriff';
import type { AktionsKontext } from '../umgebung';
import { angemeldet, einmalig, opIdVon } from './gemeinsam_2b';

/**
 * Aktion `abmelden_ueberall` (Teil 1, 1.6): erhöht `SITZUNG_GEN`. Alle Sitzungen, auch die eigene,
 * gelten danach nicht mehr; jedes Gerät muss sich neu anmelden. Fehlt die Eigenschaft, gilt 1 (wie in `sitzung.ts`).
 */
export function abmeldenUeberall(kontext: AktionsKontext, daten: Anfrage['abmelden_ueberall']): Antwort['abmelden_ueberall'] {
  angemeldet(kontext);
  const op_id = opIdVon(daten);
  return einmalig(kontext, op_id, () => {
    const { eigenschaften, tabellen } = kontext.umgebung;
    const alt = Number(eigenschaften.hole('SITZUNG_GEN') ?? '1');
    if (!Number.isInteger(alt)) throw new Error('Skript-Eigenschaft SITZUNG_GEN ist keine ganze Zahl.');
    const rev = naechsteRev(tabellen);
    eigenschaften.setze('SITZUNG_GEN', String(alt + 1));
    tabellen.spuele();
    return { rev };
  });
}
