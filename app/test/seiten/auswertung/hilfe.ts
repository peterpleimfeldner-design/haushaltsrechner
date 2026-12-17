/**
 * Hilfen für die Tests der Auswertung und der Export-Seite: Bestand aus den erzeugten Testdaten,
 * eine kleine Datenquelle im Speicher (wahlweise „echt“ mit Netzlage), Sollwerte aus `erwartet.json`.
 * Die Datei endet nicht auf `.test.ts` und läuft deshalb nicht allein.
 */
import { signal } from '@preact/signals';
import type { Ergebnis } from '@haushalt/shared/api';
import type { Bestand } from '@haushalt/shared/bestand';
import type { Filter, GespeicherterFilter, GespeicherterFilterEingabe } from '@haushalt/shared/typen';
import erwartet from '../../../../testdaten/erzeugt/erwartet.json';
import { STANDARD_EINSTELLUNGEN, schreibeEinstellungen } from '../../../src/einstellungen';
import type { Datenquelle } from '../../../src/daten/quelle';
import { HEUTE, testBestand, TESTFILTER } from '../../export/hilfe';

export { HEUTE, TESTFILTER };
export const SOLL = erwartet as unknown as {
  testfilter: Record<string, { ids: string[]; kennzahlen: any }>;
  trend: Record<'leer' | 'lebensmittel', any>;
};

/** Testbestand, wie der Server ihn liefert (leere Zahlungsart = `konto`, Abgleich 2F). */
export function geliefert(): Bestand {
  const b = testBestand();
  b.eintraege = b.eintraege.map((e) => (e.zahlungsart_id ? e : { ...e, zahlungsart_id: 'konto' }));
  return b;
}

export interface Probe {
  quelle: Datenquelle;
  bestand: Bestand;
  /** Nächster `filter_speichern` scheitert mit diesem Text. */
  scheitere: (text: string | null) => void;
  netz: ReturnType<typeof signal<'online' | 'offline'>>;
}

/** Datenquelle im Speicher. `echt`: mit Netzlage wie die echte Quelle (für den Zustand „offline“). */
export function probeQuelle(bestand: Bestand = geliefert(), opt: { echt?: boolean } = {}): Probe {
  let fehler: string | null = null;
  let rev = 1;
  const netz = signal<'online' | 'offline'>('online');
  const quelle: Datenquelle & Record<string, unknown> = {
    art: opt.echt ? 'echt' : 'vorfuehrung',
    lade: async () => structuredClone(bestand),
    fuehreAus: async (aktion, daten) => {
      if (aktion !== 'filter_speichern') return { ok: false, code: 'VORFUEHRUNG', text: 'nicht unterstützt' } as never;
      if (fehler) return { ok: false, code: 'SERVER', text: fehler } as never;
      const e = (daten as unknown as { filter: GespeicherterFilterEingabe }).filter;
      rev += 1;
      const neu: GespeicherterFilter = { ...e, geaendert_von: 'A', geaendert_am: '2026-12-01T10:00:00Z', rev };
      bestand.filter = [...bestand.filter.filter((f) => f.id !== e.id), neu];
      return { ok: true, daten: { filter: neu, rev } } as Ergebnis<never>;
    },
    gleicheAb: async () => {},
    leseBeleg: async () => ({ beleg_datei_id: '', vorschlag: null, ki_fehler: null }),
    holeBeleg: async () => null,
    wartende: signal([]),
    heute: () => HEUTE,
  };
  if (opt.echt) {
    Object.assign(quelle, {
      netz,
      konflikte: signal([]),
      anmeldungNoetig: signal(false),
      hinweise: signal([]),
      beiAenderung: () => () => {},
      entferneHinweis: () => {},
    });
  }
  return { quelle, bestand, scheitere: (t) => (fehler = t), netz };
}

/** Setzt den gemerkten Stand der Auswertung am Gerät. */
export function merkeFilter(filter: Filter | null, ansicht = 'ueberblick'): void {
  schreibeEinstellungen({ ...structuredClone(STANDARD_EINSTELLUNGEN), auswertung: { ansicht, filter } });
}

export function testfilter(kuerzel: string): Filter {
  return structuredClone((TESTFILTER as Record<string, { filter: unknown }>)[kuerzel]!.filter) as Filter;
}

/** Sichtbarer Text ohne Unterschied zwischen geschütztem und normalem Leerzeichen. */
export function text(el: Element | null): string {
  return (el?.textContent ?? '').replace(/ /g, ' ');
}
