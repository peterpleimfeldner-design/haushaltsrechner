/**
 * Filter der Liste „Einträge“ (B3). Liegt außerhalb der Seite, damit der Filter beim Zurückkehren stehen
 * bleibt und andere Bildschirme (Auswertung, Startseite) die Liste mit einem Filter öffnen können:
 * `setzeListenFilter(filter)` und danach `geheZu('/eintraege')`.
 */
import { signal } from '@preact/signals';
import { leererFilter } from '@haushalt/shared/filter';
import type { Filter } from '@haushalt/shared/typen';

/** Startwert: alle Zeiträume, nur offene Einträge (Chip „Offen“). */
export function STANDARD_LISTENFILTER(): Filter {
  return { ...leererFilter({ art: 'relativ', was: 'alles' }), status: 'offen' };
}

export const listenFilter = signal<Filter>(STANDARD_LISTENFILTER());

export function setzeListenFilter(filter: Filter): void {
  listenFilter.value = filter;
}
