/** `HilfeKnopf` (Teil 3, 3.7): Symbol „?“ im Kreis, in der Titelzeile jedes Hauptbildschirms und jedes Blatts. */
import { Symbol } from './Symbol';

export interface HilfeKnopfProps {
  onClick: () => void;
  /** Name für Vorleseprogramme, Standard „Hilfe“. */
  beschriftung?: string;
  'data-tour'?: string;
}

export function HilfeKnopf({ onClick, beschriftung = 'Hilfe', 'data-tour': tour }: HilfeKnopfProps) {
  return (
    <button type="button" class="hilfeknopf" aria-label={beschriftung} data-tour={tour} onClick={onClick}>
      <Symbol name="hilfe" />
    </button>
  );
}
