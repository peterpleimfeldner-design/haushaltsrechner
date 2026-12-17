/**
 * Testdaten als Sheet-Zeilen (Teil 1, 1.2 und 1.12): je Blatt eine Liste von Zeilen mit genau den Spalten
 * des Blatts. Damit füllt der lokale Server (`server/dev/`) seine Tabellen im Speicher. Welle 2, Agent 2F.
 *
 * Die Spalten kommen als Parameter (im Server: `SPALTEN` aus `server/src/kern/umgebung.ts`), damit dieses
 * Paket nur Typen aus `shared/` importiert. Werte bleiben, wie sie im Sheet stünden: Zahlen als Zahl,
 * Wahrheitswerte als `boolean`, eine leere Zahlungsart bleibt leer (s29; der Server liest sie als `konto`).
 * Fehlt einer Zeile eine Spalte (z. B. `letzte_op_id`), bleibt die Zelle leer (`''`).
 */
import type {
  Abrechnung,
  AbzeichenZeile,
  Anlass,
  Budget,
  Eintrag,
  GespeicherterFilter,
  Kategorie,
  Pruefstand,
  Vorlage,
  Wunsch,
  Zahlungsart,
} from '@haushalt/shared/typen';

/** Roher Zellwert ohne `Date` (die Testdaten haben Datum und Zeit als Text). */
export type Zelle = string | number | boolean | null;
export type SheetZeile = Record<string, Zelle>;

/** Inhalt von `testdaten/erzeugt/` (ohne `erwartet.json` und `sonderfaelle.json`). */
export interface TestdatenDateien {
  eintraege: readonly Eintrag[];
  kategorien: readonly Kategorie[];
  zahlungsarten: readonly Zahlungsart[];
  filter: readonly GespeicherterFilter[];
  abrechnungen: readonly Abrechnung[];
  pruefstand: readonly Pruefstand[];
  wiederkehrend: readonly Vorlage[];
  /** Schlüssel → Wert, wie `sync` sie liefert. */
  einstellungen: Readonly<Record<string, string>>;
  budgets: readonly Budget[];
  anlaesse: readonly Anlass[];
  abzeichen: readonly AbzeichenZeile[];
  wuensche: readonly Wunsch[];
}

/** Blatt → Schlüssel in `TestdatenDateien` für alle Blätter, deren Zeilen direkt aus Objekten entstehen. */
export const BLATT_QUELLE = {
  'Einträge': 'eintraege',
  Kategorien: 'kategorien',
  Zahlungsarten: 'zahlungsarten',
  Filter: 'filter',
  Abrechnungen: 'abrechnungen',
  'Prüfstand': 'pruefstand',
  Wiederkehrend: 'wiederkehrend',
  Budgets: 'budgets',
  'Anlässe': 'anlaesse',
  Abzeichen: 'abzeichen',
  'Wünsche': 'wuensche',
} as const satisfies Record<string, keyof TestdatenDateien>;

export interface AlsZeilenOptionen {
  /** `geaendert_am` der Einstellungen-Zeilen. Standard: Uhr der Testdaten. */
  jetzt?: string;
  /** Wert von `Meta.wiederkehrend_lauf` (Tag des letzten Buchungslaufs). Standard: leer. */
  wiederkehrendLauf?: string;
}

const STANDARD_JETZT = '2026-12-01T08:00:00Z';

/** Ein Objekt als Zeile mit genau `spalten`; fehlende Werte werden `''`. */
export function objektAlsZeile(objekt: object, spalten: readonly string[]): SheetZeile {
  const quelle = objekt as Record<string, unknown>;
  const zeile: SheetZeile = {};
  for (const spalte of spalten) {
    const wert = quelle[spalte];
    if (wert === undefined || wert === null) zeile[spalte] = '';
    else if (typeof wert === 'string' || typeof wert === 'number' || typeof wert === 'boolean') zeile[spalte] = wert;
    else throw new TypeError(`Spalte ${spalte}: Wert ${JSON.stringify(wert)} passt in keine Zelle.`);
  }
  return zeile;
}

/** Höchste `rev` aller Zeilen (für `Meta.rev`). */
function hoechsteRev(blaetter: Record<string, SheetZeile[]>): number {
  let max = 0;
  for (const zeilen of Object.values(blaetter)) {
    for (const z of zeilen) if (typeof z.rev === 'number' && z.rev > max) max = z.rev;
  }
  return max;
}

/**
 * Wandelt die Testdaten in Zeilen je Blatt. `spalten` nennt alle Blätter mit ihren Spalten;
 * Blätter ohne Testdaten (z. B. `Kosten`) bleiben leer. `Meta` bekommt `schema_version`, `rev`
 * (höchste `rev` der Daten) und `wiederkehrend_lauf`.
 */
export function alsZeilen(
  daten: TestdatenDateien,
  spalten: Readonly<Record<string, readonly string[]>>,
  opt: AlsZeilenOptionen = {},
): Record<string, SheetZeile[]> {
  const blaetter: Record<string, SheetZeile[]> = {};
  for (const [blatt, liste] of Object.entries(spalten)) {
    const schluessel = (BLATT_QUELLE as Record<string, keyof TestdatenDateien>)[blatt];
    if (schluessel !== undefined) {
      const objekte = daten[schluessel] as readonly object[];
      blaetter[blatt] = objekte.map((o) => objektAlsZeile(o, liste));
    } else if (blatt === 'Einstellungen') {
      const rev = 1;
      blaetter[blatt] = Object.entries(daten.einstellungen).map(([s, wert]) =>
        objektAlsZeile({ schluessel: s, wert, geaendert_von: 'A', geaendert_am: opt.jetzt ?? STANDARD_JETZT, rev }, liste),
      );
    } else {
      blaetter[blatt] = [];
    }
  }
  if (spalten.Meta !== undefined) {
    const meta = spalten.Meta;
    blaetter.Meta = [
      objektAlsZeile({ schluessel: 'schema_version', wert: '1' }, meta),
      objektAlsZeile({ schluessel: 'rev', wert: String(hoechsteRev(blaetter)) }, meta),
      objektAlsZeile({ schluessel: 'wiederkehrend_lauf', wert: opt.wiederkehrendLauf ?? '' }, meta),
    ];
  }
  return blaetter;
}
