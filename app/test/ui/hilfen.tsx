/** Gemeinsame Hilfen für die Tests der Bausteine. */
import type { Namen } from '@haushalt/shared/typen';

export const NAMEN: Namen = { A: 'Peter', B: 'Sabine' };

/** Setzt oder entfernt `data-bewegung` am `<html>`-Element. */
export function setzeBewegung(wert: 'an' | 'aus' | null): void {
  const html = document.documentElement;
  if (wert === null) delete html.dataset.bewegung;
  else html.dataset.bewegung = wert;
}

/** Sichtbarer Text ohne geschützte Leerzeichen-Unterschiede. */
export function text(el: Element | null): string {
  return (el?.textContent ?? '').replace(/ /g, ' ');
}
