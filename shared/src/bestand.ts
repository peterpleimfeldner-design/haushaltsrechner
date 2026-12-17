/**
 * Der vollständige Datenbestand, wie ihn App (Datenquelle, Teil 1, 1.10) und Server
 * (z. B. `abzeichen_pruefen`) an die gemeinsame Logik übergeben.
 * Liegt in `shared/`, weil `zusatz/erfolge.ts` und `zusatz/sparpotenzial.ts` ihn brauchen.
 */
import type {
  Abrechnung,
  AbzeichenZeile,
  Anlass,
  Budget,
  Eintrag,
  Einstellungen,
  GespeicherterFilter,
  Kategorie,
  Namen,
  Person,
  Pruefstand,
  Vorlage,
  Wunsch,
  Zahlungsart,
} from './typen';

export interface Bestand {
  eintraege: Eintrag[];
  kategorien: Kategorie[];
  zahlungsarten: Zahlungsart[];
  filter: GespeicherterFilter[];
  abrechnungen: Abrechnung[];
  pruefstand: Pruefstand[];
  wiederkehrend: Vorlage[];
  /** Gemeinsame Schalter und Avatare (Blatt `Einstellungen`). */
  einstellungen: Einstellungen;
  budgets: Budget[];
  anlaesse: Anlass[];
  abzeichen: AbzeichenZeile[];
  wuensche: Wunsch[];
  namen: Namen;
  /** Die angemeldete Person (im Server: die Person der Sitzung). */
  person: Person;
}
