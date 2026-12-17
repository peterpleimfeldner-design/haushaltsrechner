/** Testbestand für das Budget: erzeugte Testdaten samt `budgets.json`. Läuft nicht allein. */
import type { Bestand } from '@haushalt/shared/bestand';
import type { Budget, Eintrag, Filter } from '@haushalt/shared/typen';
import { leererFilter } from '@haushalt/shared/filter';
import budgets from '../../../../testdaten/erzeugt/budgets.json';
import { testBestand } from '../../export/hilfe';
import type { AnsichtProps } from '../../../src/seiten/auswertung/vertrag';

export function budgetBestand(teil: Partial<Bestand> = {}): Bestand {
  return { ...testBestand(), budgets: structuredClone(budgets) as unknown as Budget[], ...teil };
}

let n = 0;
/** Ein einfacher Eintrag (Teilung 1:1). */
export function eintrag(datum: string, betrag_cent: number, kategorie_id = 'lebensmittel', extra: Partial<Eintrag> = {}): Eintrag {
  n += 1;
  return {
    id: `t${n}`, datum, betrag_cent, haendler: 'Billa', kategorie_id, bezahlt_von: 'A', teil_art: 'V', teil_a: 1, teil_b: 1,
    zahlungsart_id: 'konto', anlass: '', notiz: '', beleg_datei_id: '', quelle: 'hand', kein_duplikat: false,
    anteil_a_cent: betrag_cent / 2, anteil_b_cent: betrag_cent / 2, wiederkehrend_id: '', korrektur_zu: '', abrechnung_id: '',
    geloescht: false, erfasst_von: 'A', erfasst_am: '2026-12-01T08:00:00Z', geaendert_von: 'A', geaendert_am: '2026-12-01T08:00:00Z',
    version: 1, rev: 1, ...extra,
  } as Eintrag;
}

export function budget(kategorie_id: string, ab_monat: string, monat_cent: number): Budget {
  return { kategorie_id, ab_monat, monat_cent, geaendert_von: 'A', geaendert_am: '2026-12-01T08:00:00Z', rev: 9 };
}

export function ansichtProps(bestand: Bestand, heute: string, filter: Filter = leererFilter({ art: 'relativ', was: 'dieser_monat' })): AnsichtProps {
  return {
    eintraege: bestand.eintraege,
    bestand,
    filter,
    heute,
    setzeFilter: () => undefined,
    setzeZeitraum: () => undefined,
    oeffneEintrag: () => undefined,
  };
}
