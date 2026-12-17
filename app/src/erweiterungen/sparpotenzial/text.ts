/**
 * Sätze der Sparhinweise (Teil 2, 2.13.4) und der Filter für „Ansehen“. Sachlich, ganze Euro, keine Wertung:
 * Beim Händlervergleich stehen nur die beiden Durchschnitte, nie „teurer“ (die App kennt keine Preise).
 */
import { runde } from '@haushalt/shared/geld';
import type { Filter, Kategorie } from '@haushalt/shared/typen';
import type { Sparhinweis } from '@haushalt/shared/zusatz/sparpotenzial';

const MONATE = ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

/** Ganze Euro, kaufmännisch gerundet, mit Tausenderpunkt und Eurozeichen: 9600 → „96 €“. */
export function euro(cent: number): string {
  const e = runde(cent, 100);
  return `${e < 0 ? '−' : ''}${String(Math.abs(e)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')} €`;
}

function zahl(d: Sparhinweis['daten'], k: string): number {
  return Number(d[k] ?? 0);
}

export function kategorieName(id: string, kategorien: readonly Kategorie[]): string {
  return kategorien.find((k) => k.id === id)?.name ?? id;
}

/** Ein bis zwei Sätze zum Hinweis. */
export function hinweisText(h: Sparhinweis, kategorien: readonly Kategorie[]): string {
  const name = kategorieName(h.kategorie_id, kategorien);
  const d = h.daten;
  switch (h.art) {
    case 'ausreisser': {
      const monat = MONATE[Number(String(d.monat ?? '').slice(5, 7)) - 1] ?? String(d.monat);
      return `${name}: Im ${monat} waren es ${euro(zahl(d, 'mehr_cent'))} mehr als in euren Monaten davor (im Schnitt ${euro(zahl(d, 'mittel_cent'))}).`;
    }
    case 'trend':
      return `${name}: zuletzt ${euro(zahl(d, 'neu_cent'))} im Monat, in den 3 Monaten davor ${euro(zahl(d, 'alt_cent'))}.`;
    case 'haendler':
      return `${name}: Bei ${String(d.haendler_hoch)} gebt ihr je Einkauf im Schnitt ${euro(zahl(d, 'schnitt_hoch_cent'))} aus, bei ${String(d.haendler_tief)} ${euro(zahl(d, 'schnitt_tief_cent'))}.`;
    case 'richtwert':
      return `${name}: Ihr gebt im Monat etwa ${euro(zahl(d, 'mehr_cent'))} mehr aus als ein vergleichbarer Haushalt in Österreich (Richtwert ${euro(zahl(d, 'richtwert_cent'))}).`;
    case 'budget':
      return `${name} lagen in ${zahl(d, 'monate_darueber')} der letzten ${zahl(d, 'monate')} Monate über eurem Budget.`;
  }
}

/** Filter für „Ansehen“: die Kategorie über die letzten 12 Monate, beim Händlervergleich beide Händler. */
export function ansehenFilter(h: Sparhinweis, alt: Filter): Filter {
  return {
    ...alt,
    zeitraum: { art: 'relativ', was: 'letzte_12_monate' },
    kategorien: [h.kategorie_id],
    haendler: h.art === 'haendler' ? [String(h.daten.haendler_hoch), String(h.daten.haendler_tief)] : [],
  };
}
