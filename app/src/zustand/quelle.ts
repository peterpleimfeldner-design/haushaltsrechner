/**
 * Umschalten der Datenquelle (Teil 1, 1.10). Welle 2, Agent 2D.
 * `starteVorfuehrung()` lädt `vorfuehrung/` per `import()` (eigener Bündelteil) und ersetzt den Inhalt aller
 * Signale; von den echten Daten merkt sie sich nur Namen und Person. `beendeVorfuehrung()` verwirft den
 * Bestand im Speicher und lädt die echte Quelle neu. Ohne Anmeldung heißen die Personen „Max“ und „Anna“,
 * und nach dem Ende ist niemand angemeldet.
 * Solange die Vorführung läuft, sperren API-Client, Datenbank und Warteschlange jeden Zugriff (`daten/sperre.ts`).
 */
import type { Namen, Person } from '@haushalt/shared/typen';
import type { Datenquelle } from '../daten/quelle';
import { quellenArt } from '../daten/sperre';
import { aktiveQuelle, namen, person, setzeAktiveQuelle } from './index';

/** Welche Datenquelle gerade aktiv ist. Nach einem Neustart immer `echt` (nirgends gespeichert). */
export { quellenArt } from '../daten/sperre';

/** Baut die Vorführ-Quelle (Agent 2G). */
export type VorfuehrFabrik = (ich: { namen: Namen; person: Person }) => Datenquelle | Promise<Datenquelle>;
export type VorfuehrLader = () => Promise<VorfuehrFabrik>;

export const NAMEN_OHNE_ANMELDUNG: Namen = { A: 'Max', B: 'Anna' };

/**
 * Standard: `app/src/vorfuehrung/index.ts` als eigener Bündelteil. Über `import.meta.glob`, damit der Bau auch
 * gelingt, solange das Modul (Agent 2G) noch fehlt. Erwartet eine Fabrik als `erzeugeVorfuehrQuelle`,
 * `erzeugeVorfuehrung` oder `default`.
 */
const standardLader: VorfuehrLader = async () => {
  const module = import.meta.glob<Record<string, unknown>>('../vorfuehrung/index.ts');
  const laden = Object.values(module)[0];
  if (!laden) throw new Error('Die Vorführung ist in dieser Fassung nicht enthalten.');
  const m = await laden();
  const fabrik = m['erzeugeVorfuehrQuelle'] ?? m['erzeugeVorfuehrung'] ?? m['default'];
  if (typeof fabrik !== 'function') throw new Error('Die Vorführung bietet keine Fabrik an.');
  return fabrik as VorfuehrFabrik;
};

let lader: VorfuehrLader = standardLader;
let gemerkteEchte: Datenquelle | null = null;

/** Für Tests und den Zusammenbau: eigene Vorführ-Quelle einsetzen. */
export function setzeVorfuehrLader(neu: VorfuehrLader | null): void {
  lader = neu ?? standardLader;
}

export async function starteVorfuehrung(): Promise<void> {
  if (quellenArt.value === 'vorfuehrung') return;
  const vorher = aktiveQuelle();
  const ich = vorher ? { namen: namen.value, person: person.value } : { namen: { ...NAMEN_OHNE_ANMELDUNG }, person: 'A' as Person };
  const fabrik = await lader();
  const vorfuehrung = await fabrik(ich);
  gemerkteEchte = vorher;
  // Erst sperren, dann umschalten: Ab hier kein Netz und kein Schreiben im Handy.
  quellenArt.value = 'vorfuehrung';
  await setzeAktiveQuelle(vorfuehrung);
}

export async function beendeVorfuehrung(): Promise<void> {
  if (quellenArt.value !== 'vorfuehrung') return;
  const echt = gemerkteEchte;
  gemerkteEchte = null;
  quellenArt.value = 'echt';
  await setzeAktiveQuelle(echt);
}
