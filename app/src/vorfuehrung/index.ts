/**
 * Vorführung (Teil 1, 1.10; Teil 3, 3.11). Eigener Bündelteil: `zustand/quelle.ts` lädt diesen Ordner
 * erst bei `starteVorfuehrung()` mit `import()` (Teil 4, Z7). Kein Import aus `api/` oder `daten/db`.
 *
 *   const { erzeugeVorfuehrQuelle } = await import('../vorfuehrung');
 *   const quelle = erzeugeVorfuehrQuelle({ namen, person });   // ohne Anmeldung: Max und Anna
 */
export { erzeugeVorfuehrQuelle, LESEZEIT_MS, type VorfuehrOptionen } from './quelle';
export {
  ANZAHL_BEISPIEL_EINTRAEGE,
  BEISPIEL_ANLASS,
  BEISPIELBON,
  NAMEN_OHNE_ANMELDUNG,
  PRUEF_BETRAG_CENT,
  beispielBestand,
} from './beispieldaten';
export { beispielbonDatei, beispielbonSvg } from './beispielbon';
