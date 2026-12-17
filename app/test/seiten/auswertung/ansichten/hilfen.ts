/**
 * Hilfen für U22: Bestand aus den erzeugten Testdaten, Props je Testfilter, Tabellen lesen.
 * Die Datei endet nicht auf `.test.ts` und läuft deshalb nicht allein.
 */
import type { Bestand } from '@haushalt/shared/bestand';
import { zeigeBetrag } from '@haushalt/shared/geld';
import type { Abrechnung, Eintrag, Einstellungen, Filter, Kategorie, Zahlungsart } from '@haushalt/shared/typen';
import { vi, type Mock } from 'vitest';
import abrechnungen from '../../../../../testdaten/erzeugt/abrechnungen.json';
import eintraege from '../../../../../testdaten/erzeugt/eintraege.json';
import einstellungen from '../../../../../testdaten/erzeugt/einstellungen.json';
import erwartet from '../../../../../testdaten/erzeugt/erwartet.json';
import kategorien from '../../../../../testdaten/erzeugt/kategorien.json';
import zahlungsarten from '../../../../../testdaten/erzeugt/zahlungsarten.json';
import testfilter from '../../../../../testdaten/testfilter.json';
import type { AnsichtProps } from '../../../../src/seiten/auswertung/vertrag';

export const HEUTE = testfilter.heute;
export const NAMEN = { A: 'Max', B: 'Anna' } as const;

/** Wie die Datenquelle liefert: leere Zahlungsart (alter Stand, s29) wird `konto`. */
export const EINTRAEGE = (eintraege as unknown as Eintrag[]).map((e) => (e.zahlungsart_id === '' ? { ...e, zahlungsart_id: 'konto' } : e));
export const ERWARTET = erwartet.testfilter;
export type Kuerzel = 'FA' | 'FB';

export function testBestand(): Bestand {
  return {
    eintraege: EINTRAEGE,
    kategorien: kategorien as unknown as Kategorie[],
    zahlungsarten: zahlungsarten as unknown as Zahlungsart[],
    filter: [],
    abrechnungen: abrechnungen as unknown as Abrechnung[],
    pruefstand: [],
    wiederkehrend: [],
    einstellungen: einstellungen as unknown as Einstellungen,
    budgets: [],
    anlaesse: [],
    abzeichen: [],
    wuensche: [],
    namen: { ...NAMEN },
    person: 'A',
  };
}

export function testFilter(k: Kuerzel | string): Filter {
  return structuredClone((testfilter.filter as Record<string, { filter: unknown }>)[k]!.filter) as Filter;
}

export function props(filter: Filter): AnsichtProps & {
  setzeFilter: Mock<AnsichtProps['setzeFilter']>;
  setzeZeitraum: Mock<AnsichtProps['setzeZeitraum']>;
  oeffneEintrag: Mock<AnsichtProps['oeffneEintrag']>;
} {
  return {
    eintraege: EINTRAEGE,
    bestand: testBestand(),
    filter,
    heute: HEUTE,
    setzeFilter: vi.fn<AnsichtProps['setzeFilter']>(),
    setzeZeitraum: vi.fn<AnsichtProps['setzeZeitraum']>(),
    oeffneEintrag: vi.fn<AnsichtProps['oeffneEintrag']>(),
  };
}

export const kategorieName = (id: string) => (kategorien as { id: string; name: string }[]).find((k) => k.id === id)?.name ?? id;
export const zahlungsartName = (id: string) => (zahlungsarten as { id: string; name: string }[]).find((k) => k.id === id)?.name ?? id;

/** Betrag wie in der Oberfläche, mit normalen Leerzeichen. */
export const b = (cent: number) => zeigeBetrag(cent).replace(/ /g, ' ');

/** Differenz wie in den Tabellen. */
export const d = (cent: number | null) => (cent === null ? '–' : cent === 0 ? 'gleich' : `${cent > 0 ? '+' : '−'}${b(Math.abs(cent))}`);

export const text = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/ /g, ' ').trim();

/** Zellen der Zeilen eines Tabellenteils (`tbody` oder `tfoot`). */
export function zeilen(tabelle: HTMLElement, teil: 'tbody' | 'tfoot' = 'tbody'): string[][] {
  return [...tabelle.querySelectorAll(`${teil} tr`)].map((tr) => [...tr.children].map((c) => text(c)));
}

const MONATE = ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

/** Langname aus einem Schlüssel `2026-09` / `2026-Q3`. */
export function langname(schluessel: string): string {
  const q = /^(\d{4})-Q(\d)$/.exec(schluessel);
  if (q) return `${q[2]}. Quartal ${q[1]}`;
  return `${MONATE[Number(schluessel.slice(5, 7)) - 1]} ${schluessel.slice(0, 4)}`;
}
