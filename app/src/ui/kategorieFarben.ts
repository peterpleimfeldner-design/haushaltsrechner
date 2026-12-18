/**
 * Feste Farbe je Kategorie und Zahlungsart für die Diagramme der Auswertung.
 * Die Farben selbst stehen als `--kat-1` … `--kat-12` in `stil/tokens.css` (hell und dunkel).
 * Kategorien der Startliste haben einen festen Platz, damit z. B. Lebensmittel überall grün bleibt;
 * eigene Kategorien bekommen die übrigen Plätze in ihrer Reihenfolge. „Übrige“ ist neutral.
 */
import { START_KATEGORIEN, START_ZAHLUNGSARTEN } from '@haushalt/shared/typen';

export const ANZAHL_FARBEN = 12;

/** Neutrale Farbe für Sammelgruppen wie „Übrige“. */
export const FARBE_UEBRIGE = 'var(--stufe-4)';

/** Platz (1 … 12) je ID der Startliste; Reihenfolge so gewählt, dass häufige Kategorien sich gut abheben. */
const FESTE_PLAETZE: Record<string, number> = {
  lebensmittel: 1, // grün
  drogerie: 2, // blau
  apotheke: 3, // rosa
  garten: 4, // gelbgrün
  haushalt: 5, // braun
  strom: 6, // gold
  tanken: 7, // orange
  restaurant: 8, // rot
  urlaub: 9, // türkisblau
  geschenke: 10, // violett
  sonstiges: 11, // graublau
};

/** Plätze für Zahlungsarten: andere Töne als die häufigsten Kategorien. */
const ZAHLUNGSART_PLAETZE: Record<string, number> = { konto: 2, bar: 12, pluxee: 7 };

export const farbeVonPlatz = (platz: number): string => `var(--kat-${((platz - 1) % ANZAHL_FARBEN) + 1})`;

interface MitReihenfolge {
  id: string;
  reihenfolge: number;
}

/** Platz je ID: feste Plätze zuerst, die übrigen IDs der Reihe nach auf freie Plätze, danach reihum. */
export function farbPlaetze(liste: readonly MitReihenfolge[], fest: Record<string, number>): Map<string, number> {
  const plaetze = new Map<string, number>();
  const belegt = new Set<number>();
  for (const e of liste) {
    const p = fest[e.id];
    if (p !== undefined) {
      plaetze.set(e.id, p);
      belegt.add(p);
    }
  }
  const frei = Array.from({ length: ANZAHL_FARBEN }, (_, i) => i + 1).filter((p) => !belegt.has(p));
  let n = 0;
  for (const e of [...liste].sort((x, y) => x.reihenfolge - y.reihenfolge)) {
    if (plaetze.has(e.id)) continue;
    plaetze.set(e.id, frei[n] ?? ((n - frei.length) % ANZAHL_FARBEN) + 1);
    n++;
  }
  return plaetze;
}

/** Liefert eine Funktion ID → CSS-Farbe; unbekannte IDs bekommen die neutrale Farbe. */
export function kategorieFarben(kategorien: readonly MitReihenfolge[]): (id: string) => string {
  const plaetze = farbPlaetze(kategorien, FESTE_PLAETZE);
  return (id) => {
    const p = plaetze.get(id);
    return p === undefined ? FARBE_UEBRIGE : farbeVonPlatz(p);
  };
}

export function zahlungsartFarben(zahlungsarten: readonly MitReihenfolge[]): (id: string) => string {
  const plaetze = farbPlaetze(zahlungsarten, ZAHLUNGSART_PLAETZE);
  return (id) => {
    const p = plaetze.get(id);
    return p === undefined ? FARBE_UEBRIGE : farbeVonPlatz(p);
  };
}

/** Prüfhilfe: alle IDs der Startlisten haben einen Platz. */
export const START_IDS = { kategorien: START_KATEGORIEN.map((k) => k.id), zahlungsarten: START_ZAHLUNGSARTEN.map((z) => z.id) };
