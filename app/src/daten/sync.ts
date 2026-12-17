/**
 * Abgleich (Teil 1, 1.6 `sync`, Befund B5): Das Handy holt über `rev` nur Neues und mischt es in die lokale Kopie.
 *
 * - Eine Zeile des Servers ersetzt die lokale, außer zu ihr wartet noch eine Aktion (W9).
 * - `voll: true` ersetzt die ganze Kopie; nur Zeilen mit wartender Aktion bleiben (W10).
 * - Gemeinsame Einstellungen kommen immer vollständig; Werte mit wartender Aktion bleiben lokal.
 */
import type { SyncAntwort } from '@haushalt/shared/api';
import { EINSTELLUNGEN_STANDARD, type Einstellungen } from '@haushalt/shared/typen';
import { BESTAND_LISTEN, type BestandsListe, type LokaleDb } from './db';
import { budgetSchluessel } from './lokal';

/** Schlüssel einer Zeile im Speicher, wie ihn `betroffeneZeilen` bildet. */
export function zeilenSchluessel(liste: BestandsListe, zeile: unknown): string {
  const z = zeile as Record<string, unknown>;
  if (liste === 'pruefstand') return `${liste}:${String(z['person'])}`;
  if (liste === 'budgets') return `${liste}:${budgetSchluessel(z)}`;
  return `${liste}:${String(z['id'])}`;
}

/** Mischt eine Antwort von `sync` in die lokale Kopie. `gesperrt` = Zeilen mit wartender Aktion. */
export async function mischeSync(db: LokaleDb, antwort: SyncAntwort, gesperrt: ReadonlySet<string>): Promise<void> {
  for (const liste of BESTAND_LISTEN) {
    const vomServer = (antwort[liste] as unknown[] | undefined) ?? [];
    const frei = vomServer.filter((z) => !gesperrt.has(zeilenSchluessel(liste, z)));
    if (antwort.voll) {
      const bleiben = (await db.alle(liste)).filter((z) => gesperrt.has(zeilenSchluessel(liste, z)));
      await db.ersetzeAlle(liste, [...frei, ...bleiben]);
    } else if (frei.length) {
      await db.legeAlle(liste, frei);
    }
  }
  const lokal = (await db.leseMeta<Partial<Einstellungen>>('einstellungen')) ?? {};
  const einstellungen: Einstellungen = { ...EINSTELLUNGEN_STANDARD, ...(antwort.einstellungen ?? {}) };
  for (const s of Object.keys(einstellungen) as (keyof Einstellungen)[]) {
    if (gesperrt.has(`einstellungen:${s}`) && lokal[s] !== undefined) einstellungen[s] = lokal[s];
  }
  await db.schreibeMeta('einstellungen', einstellungen);
  await db.schreibeMeta('rev', antwort.rev);
}
