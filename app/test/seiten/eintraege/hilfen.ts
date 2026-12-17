/**
 * Hilfen für die Tests von Start (B1) und Einträge (B3): eine Attrappe der echten Datenquelle mit den
 * erzeugten Testdaten, Netzlage, Wartenden und Hinweisen. Endet nicht auf `.test.ts`.
 */
import { signal, type Signal } from '@preact/signals';
import { berechneAnteile } from '@haushalt/shared/aufteilung';
import type { Bestand } from '@haushalt/shared/bestand';
import type { Abrechnung, Eintrag, EintragEingabe, Einstellungen, GespeicherterFilter, Kategorie, Namen, Person, Zahlungsart } from '@haushalt/shared/typen';
import { EINSTELLUNGEN_STANDARD } from '@haushalt/shared/typen';
import abrechnungen from '../../../../testdaten/erzeugt/abrechnungen.json';
import eintraegeRoh from '../../../../testdaten/erzeugt/eintraege.json';
import erwartet from '../../../../testdaten/erzeugt/erwartet.json';
import kategorien from '../../../../testdaten/erzeugt/kategorien.json';
import zahlungsarten from '../../../../testdaten/erzeugt/zahlungsarten.json';
import type { Hinweis, Netzlage } from '../../../src/daten/echt';
import type { Datenquelle, WarteAktion } from '../../../src/daten/quelle';
import { setzeAktiveQuelle } from '../../../src/zustand/index';

export const HEUTE: string = erwartet.heute;
export const ERWARTET = erwartet;
export const NAMEN: Namen = { A: 'Peter', B: 'Sabine' };

/** Einträge, wie der Server sie liefert (leere Zahlungsart = `konto`). */
export function testEintraege(): Eintrag[] {
  return (structuredClone(eintraegeRoh) as unknown as Eintrag[]).map((e) => ({ ...e, zahlungsart_id: e.zahlungsart_id || 'konto' }));
}

export function eintrag(teil: Partial<Eintrag> & { id: string }): Eintrag {
  return {
    datum: '2026-11-20',
    betrag_cent: 1000,
    haendler: 'Billa',
    kategorie_id: (kategorien as unknown as Kategorie[])[0]!.id,
    bezahlt_von: 'A',
    teil_art: 'V',
    teil_a: 1,
    teil_b: 1,
    zahlungsart_id: 'konto',
    anlass: '',
    notiz: '',
    beleg_datei_id: '',
    quelle: 'hand',
    kein_duplikat: false,
    anteil_a_cent: 500,
    anteil_b_cent: 500,
    wiederkehrend_id: '',
    korrektur_zu: '',
    abrechnung_id: '',
    geloescht: false,
    erfasst_von: 'A',
    erfasst_am: '2026-11-20T10:00:00.000Z',
    geaendert_von: 'A',
    geaendert_am: '2026-11-20T10:00:00.000Z',
    version: 1,
    rev: 1,
    ...teil,
  };
}

export interface Attrappe extends Datenquelle {
  bestand: Bestand;
  netz: Signal<Netzlage>;
  hinweise: Signal<Hinweis[]>;
  konflikte: Signal<never[]>;
  anmeldungNoetig: Signal<boolean>;
  wartende: Signal<WarteAktion[]>;
  aufrufe: { aktion: string; daten: unknown }[];
  /** Simuliert einen Abgleich mit neuen Daten. */
  aendere(f: (b: Bestand) => void): Promise<void>;
  beiAenderung(cb: () => void): () => void;
  entferneHinweis(id: string): void;
}

export function attrappe(opt: { eintraege?: Eintrag[]; person?: Person; filter?: GespeicherterFilter[] } = {}): Attrappe {
  const bestand: Bestand = {
    eintraege: opt.eintraege ?? testEintraege(),
    kategorien: structuredClone(kategorien) as unknown as Kategorie[],
    zahlungsarten: structuredClone(zahlungsarten) as unknown as Zahlungsart[],
    filter: opt.filter ?? [],
    abrechnungen: structuredClone(abrechnungen) as unknown as Abrechnung[],
    pruefstand: [],
    wiederkehrend: [],
    einstellungen: { ...EINSTELLUNGEN_STANDARD } as Einstellungen,
    budgets: [],
    anlaesse: [],
    abzeichen: [],
    wuensche: [],
    namen: { ...NAMEN },
    person: opt.person ?? 'A',
  };
  const beobachter = new Set<() => void>();
  const q: Attrappe = {
    art: 'echt',
    bestand,
    netz: signal<Netzlage>('online'),
    hinweise: signal<Hinweis[]>([]),
    konflikte: signal<never[]>([]),
    anmeldungNoetig: signal(false),
    wartende: signal<WarteAktion[]>([]),
    aufrufe: [],
    lade: async () => structuredClone(bestand),
    fuehreAus: async (aktion, daten) => {
      q.aufrufe.push({ aktion, daten });
      if (aktion === 'eintrag_speichern') {
        const e = (daten as unknown as { eintrag: EintragEingabe }).eintrag;
        const an = berechneAnteile(e.betrag_cent, e.bezahlt_von, e.teil_art, e.teil_a, e.teil_b);
        const neu = eintrag({
          ...e,
          zahlungsart_id: e.zahlungsart_id ?? 'konto',
          anteil_a_cent: an.a,
          anteil_b_cent: an.b,
          erfasst_am: '2026-12-01T12:00:00.000Z',
        });
        bestand.eintraege.push(neu);
        return { ok: true, daten: { eintrag: neu, moegliche_duplikate: [], rev: 1 } } as never;
      }
      if (aktion === 'eintrag_loeschen') {
        const d = daten as unknown as { id: string; geloescht: boolean };
        const e = bestand.eintraege.find((x) => x.id === d.id)!;
        e.geloescht = d.geloescht;
        e.version += 1;
        return { ok: true, daten: { eintrag: e, rev: 1 } } as never;
      }
      if (aktion === 'filter_speichern') {
        const f = (daten as unknown as { filter: GespeicherterFilter }).filter;
        bestand.filter.push({ ...f, geaendert_von: 'A', geaendert_am: '', rev: 1 });
        return { ok: true, daten: { filter: f, rev: 1 } } as never;
      }
      return { ok: false, code: 'SERVER', text: 'nicht in der Attrappe' };
    },
    gleicheAb: async () => {},
    leseBeleg: async () => ({ beleg_datei_id: '', vorschlag: null, ki_fehler: null }),
    holeBeleg: async () => null,
    heute: () => HEUTE,
    aendere: async (f) => {
      f(bestand);
      for (const b of beobachter) b();
      await new Promise((r) => setTimeout(r, 0));
    },
    beiAenderung: (cb) => {
      beobachter.add(cb);
      return () => beobachter.delete(cb);
    },
    entferneHinweis: (id) => {
      q.hinweise.value = q.hinweise.value.filter((h) => h.id !== id);
    },
  };
  return q;
}

/** Setzt die Attrappe als aktive Quelle und lädt den Bestand in den Zustand. */
export async function mitAttrappe(opt: Parameters<typeof attrappe>[0] = {}): Promise<Attrappe> {
  const q = attrappe(opt);
  await setzeAktiveQuelle(q);
  return q;
}

/** Sichtbarer Text ohne geschützte Leerzeichen. */
export function text(el: Element | null | undefined): string {
  return (el?.textContent ?? '').replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
}

/** Wartet, bis Signale und Effekte durch sind. */
export const kurz = () => new Promise((r) => setTimeout(r, 0));
