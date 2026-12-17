/**
 * Foto eines Belegs: verkleinern und lesen lassen. Das Verkleinern kommt aus `app/src/bild` (Agent 2E);
 * Tests setzen über `setzeVerkleinerer` einen Ersatz ein, weil die Testumgebung kein Canvas hat.
 */
import type { Antwort } from '@haushalt/shared/api';
import { verkleinere } from '../../bild/verkleinern';
import { leseBeleg, neueId } from '../../zustand/aktionen';

/** Nach so langer Zeit gibt die Seite auf und bittet um Eingabe von Hand (Teil 3, B2). */
export const BELEG_HOECHSTENS_MS = 45_000;

type Verkleinerer = (bild: Blob) => Promise<Blob>;

const standard: Verkleinerer = async (bild) => (await verkleinere(bild)).blob;
let verkleinern: Verkleinerer = standard;

export function setzeVerkleinerer(neu: Verkleinerer | null): void {
  verkleinern = neu ?? standard;
}

export type BelegErgebnis = Antwort['beleg_auslesen'] | { zeit: true };

/** Verkleinert und liest. Wirft nie; nach 45 s kommt `{ zeit: true }`, das Lesen läuft im Hintergrund weiter. */
export async function liesFoto(datei: Blob, beleg_id: string = neueId(), hoechstens_ms = BELEG_HOECHSTENS_MS): Promise<BelegErgebnis> {
  let uhr: ReturnType<typeof setTimeout> | undefined;
  const zeit = new Promise<BelegErgebnis>((fertig) => {
    uhr = setTimeout(() => fertig({ zeit: true }), hoechstens_ms);
  });
  const lesen = (async (): Promise<BelegErgebnis> => {
    try {
      const klein = await verkleinern(datei);
      return await leseBeleg(klein, beleg_id);
    } catch {
      return { beleg_datei_id: '', vorschlag: null, ki_fehler: 'ANTWORT_UNLESBAR' };
    }
  })();
  try {
    return await Promise.race([lesen, zeit]);
  } finally {
    clearTimeout(uhr);
  }
}
