/** Kleine Anzeigehilfen der Bausteine. Beträge kommen immer aus `zeigeBetrag` (Teil 2, 2.1). */
import { zeigeBetrag } from '@haushalt/shared/geld';
import type { Namen } from '@haushalt/shared/typen';

/** Prozentwert für CSS (eine Nachkommastelle, ohne unnötige Null). */
export function prozent(teil: number, ganzes: number): string {
  if (ganzes <= 0) return '0%';
  const p = Math.round((teil / ganzes) * 1000) / 10;
  return `${Math.max(0, Math.min(100, p))}%`;
}

/** Text für `aria-label`: geschützte Leerzeichen werden zu normalen (sie zählen nur für den Umbruch). */
export function vorlesbar(text: string): string {
  return text.replace(/\u00a0/g, ' ');
}

/** „Peter 7,82 €, Sabine 15,63 €“ – Text des Teilungsbalkens für Vorleseprogramme. */
export function teilungText(namen: Namen, a_cent: number, b_cent: number): string {
  return vorlesbar(`${namen.A} ${zeigeBetrag(a_cent)}, ${namen.B} ${zeigeBetrag(b_cent)}`);
}

/** Klassen zusammensetzen, leere weglassen. */
export function klassen(...teile: (string | false | null | undefined)[]): string {
  return teile.filter(Boolean).join(' ');
}
