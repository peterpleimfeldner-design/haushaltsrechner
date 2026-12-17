/** Tastaturhilfen der Bausteine. */

/**
 * Pfeiltasten, Pos1 und Ende bewegen den Fokus zwischen den Elementen mit `[data-wahl]`
 * innerhalb von `e.currentTarget` (Zeile von Chips, Balken eines Diagramms). Am Ende geht es vorn weiter.
 */
export function pfeilNavigation(e: KeyboardEvent): void {
  const gruppe = e.currentTarget as HTMLElement | null;
  if (!gruppe) return;
  const elemente = Array.from(gruppe.querySelectorAll<HTMLElement>('[data-wahl]')).filter(
    (el) => !(el as HTMLButtonElement).disabled,
  );
  if (elemente.length === 0) return;
  const jetzt = elemente.indexOf(document.activeElement as HTMLElement);
  let ziel: number;
  switch (e.key) {
    case 'ArrowRight':
    case 'ArrowDown':
      ziel = jetzt < 0 ? 0 : (jetzt + 1) % elemente.length;
      break;
    case 'ArrowLeft':
    case 'ArrowUp':
      ziel = jetzt <= 0 ? elemente.length - 1 : jetzt - 1;
      break;
    case 'Home':
      ziel = 0;
      break;
    case 'End':
      ziel = elemente.length - 1;
      break;
    default:
      return;
  }
  e.preventDefault();
  elemente[ziel]?.focus();
}

/** Alle fokussierbaren Elemente in `wurzel`, in Reihenfolge des Dokuments. */
export function fokussierbare(wurzel: HTMLElement): HTMLElement[] {
  const auswahl =
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  return Array.from(wurzel.querySelectorAll<HTMLElement>(auswahl)).filter((el) => !el.hasAttribute('inert'));
}
