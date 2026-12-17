/** Gemeinsame Bausteine der Tests von Agent 5D (Abzeichen, Wünsche, Belohnungen). Endet nicht auf `.test.ts`. */
import type { Zeile } from '../src/kern/umgebung';
import type { TestUmgebung } from './attrappen/index';
import { eintragZeile } from './hilfen-2b';

/** `anzahl` Einträge, erfasst von `person` ab 01.11.2026 08:00 UTC im Stundentakt. */
export function eintraegeVon(person: 'A' | 'B', anzahl: number, extra: Zeile = {}, praefix: string = person): Zeile[] {
  return Array.from({ length: anzahl }, (_, i) =>
    eintragZeile(`${praefix}${String(i).padStart(3, '0')}`, '2026-11-10', 1000, person, {
      erfasst_am: new Date(Date.UTC(2026, 10, 1, 8) + i * 3_600_000).toISOString().replace('.000Z', 'Z'),
      ...extra,
    }),
  );
}

export function setzeSchalter(u: TestUmgebung, schluessel: string, wert: string): void {
  const zeilen = u.tabellen.lies('Einstellungen');
  const i = zeilen.findIndex((z) => z.schluessel === schluessel);
  u.tabellen.schreibe('Einstellungen', i + 1, { ...zeilen[i], schluessel, wert });
}

