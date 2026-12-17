import type { Anfrage, Antwort } from '@haushalt/shared/api';
import { AktionsFehler, type AktionsKontext } from '../umgebung';

/**
 * Aktion `beleg_holen` (Teil 1, 1.6 bzw. 1.12). Liefert nur Dateien unter `ORDNER_ID/Belege`;
 * diese Grenze prüft `Ablage.hole`. Alles andere, auch eine unbekannte ID, ist `NICHT_GEFUNDEN`.
 */
export function belegHolen(kontext: AktionsKontext, daten: Anfrage['beleg_holen']): Antwort['beleg_holen'] {
  const id = daten?.beleg_datei_id;
  if (typeof id !== 'string' || id === '' || id.length > 200) {
    throw new AktionsFehler('UNGUELTIG', 'Beleg: ungültige Datei-ID', { felder: [{ feld: 'beleg_datei_id', grund: 'ungültig' }] });
  }
  let datei: { mime: string; base64: string } | null;
  try {
    datei = kontext.umgebung.ablage.hole(id);
  } catch {
    datei = null;
  }
  if (!datei) throw new AktionsFehler('NICHT_GEFUNDEN', 'Der Beleg wurde nicht gefunden.');
  return { mime: datei.mime, bild_base64: datei.base64 };
}
