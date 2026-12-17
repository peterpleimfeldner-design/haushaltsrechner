/**
 * Attrappe einer echten Datenquelle mit den erzeugten Testdaten (heute = 2026-12-01) für die Tests von
 * Prüfen und Abrechnung. Netzlage, Wartende und der Abgleich sind von außen steuerbar.
 * Die Datei endet nicht auf `.test.ts` und läuft deshalb nicht allein.
 */
import { signal, type Signal } from '@preact/signals';
import { berechneAbrechnung } from '@haushalt/shared/abrechnung';
import type { Anfrage, Antwort, Ergebnis, SchreibAktion } from '@haushalt/shared/api';
import type { Abrechnung, Eintrag, Einstellungen, Kategorie, Pruefstand, Zahlungsart } from '@haushalt/shared/typen';
import { vi } from 'vitest';
import type { Bestand, Datenquelle, WarteAktion } from '../../../src/daten/quelle';
import abrechnungen from '../../../../testdaten/erzeugt/abrechnungen.json';
import eintraege from '../../../../testdaten/erzeugt/eintraege.json';
import einstellungen from '../../../../testdaten/erzeugt/einstellungen.json';
import kategorien from '../../../../testdaten/erzeugt/kategorien.json';
import pruefstand from '../../../../testdaten/erzeugt/pruefstand.json';
import zahlungsarten from '../../../../testdaten/erzeugt/zahlungsarten.json';
import erwartet from '../../../../testdaten/erzeugt/erwartet.json';

export const HEUTE = erwartet.heute;
export const ERWARTET = erwartet;
export const NAMEN = { A: 'Peter', B: 'Sabine' } as const;

export function testBestand(): Bestand {
  return {
    eintraege: structuredClone(eintraege) as unknown as Eintrag[],
    kategorien: structuredClone(kategorien) as unknown as Kategorie[],
    zahlungsarten: structuredClone(zahlungsarten) as unknown as Zahlungsart[],
    filter: [],
    abrechnungen: structuredClone(abrechnungen) as unknown as Abrechnung[],
    pruefstand: structuredClone(pruefstand) as unknown as Pruefstand[],
    wiederkehrend: [],
    einstellungen: structuredClone(einstellungen) as unknown as Einstellungen,
    budgets: [],
    anlaesse: [],
    abzeichen: [],
    wuensche: [],
    namen: { ...NAMEN },
    person: 'A',
  };
}

export interface Attrappe extends Datenquelle {
  art: 'echt';
  bestand: Bestand;
  netz: Signal<'online' | 'offline'>;
  hinweise: Signal<never[]>;
  konflikte: Signal<never[]>;
  anmeldungNoetig: Signal<boolean>;
  wartende: Signal<WarteAktion[]>;
  aufrufe: { aktion: SchreibAktion; daten: unknown }[];
  /** Wird beim nächsten Abgleich ausgeführt (z. B. ein Eintrag des anderen kommt dazu). */
  beimAbgleich: (() => void) | null;
  /** Nächste Schreibaktion scheitert mit diesem Code. */
  naechsterFehler: string | null;
  gleicheAb: ReturnType<typeof vi.fn<() => Promise<void>>>;
  beiAenderung(cb: () => void): () => void;
  entferneHinweis(id: string): void;
}

export function erzeugeAttrappe(bestand: Bestand = testBestand()): Attrappe {
  const q: Attrappe = {
    art: 'echt',
    bestand,
    netz: signal<'online' | 'offline'>('online'),
    hinweise: signal<never[]>([]),
    konflikte: signal<never[]>([]),
    anmeldungNoetig: signal(false),
    wartende: signal<WarteAktion[]>([]),
    aufrufe: [],
    beimAbgleich: null,
    naechsterFehler: null,
    lade: async () => structuredClone(q.bestand),
    gleicheAb: vi.fn(async () => {
      if (q.netz.value === 'offline') return;
      const f = q.beimAbgleich;
      q.beimAbgleich = null;
      f?.();
    }),
    leseBeleg: async () => ({ beleg_datei_id: '', vorschlag: null, ki_fehler: null }),
    holeBeleg: async () => null,
    heute: () => HEUTE,
    beiAenderung: () => () => {},
    entferneHinweis: () => {},
    async fuehreAus<A extends SchreibAktion>(aktion: A, daten: Anfrage[A]): Promise<Ergebnis<Antwort[A]>> {
      q.aufrufe.push({ aktion, daten });
      if (q.naechsterFehler) {
        const code = q.naechsterFehler;
        q.naechsterFehler = null;
        return { ok: false, code, text: 'Fehler aus der Attrappe' } as Ergebnis<Antwort[A]>;
      }
      const b = q.bestand;
      const d = daten as Record<string, unknown>;
      if (aktion === 'konto_geprueft_setzen') {
        const p = d as unknown as Anfrage['konto_geprueft_setzen'];
        b.pruefstand = b.pruefstand.map((x) => (x.person === p.person ? { ...x, geprueft_bis: p.geprueft_bis, geaendert_von: b.person } : x));
        return { ok: true, daten: { pruefstand: b.pruefstand, rev: 1 } } as unknown as Ergebnis<Antwort[A]>;
      }
      if (aktion === 'abrechnung_abschliessen') {
        const p = d as unknown as Anfrage['abrechnung_abschliessen'];
        const z = berechneAbrechnung(b.eintraege, p.bis_datum);
        if (z.anzahl !== p.erwartet.anzahl || z.summe_cent !== p.erwartet.summe_cent || z.saldo_cent !== p.erwartet.saldo_cent) {
          return { ok: false, code: 'ABWEICHUNG', text: 'Die Zahlen stimmen nicht mehr.', details: { anzahl: z.anzahl, summe_cent: z.summe_cent, saldo_cent: z.saldo_cent } } as Ergebnis<Antwort[A]>;
        }
        const a: Abrechnung = {
          id: p.id,
          von_datum: z.von_datum ?? p.bis_datum,
          bis_datum: p.bis_datum,
          anzahl: z.anzahl,
          summe_cent: z.summe_cent,
          bezahlt_a_cent: z.bezahlt_a_cent,
          bezahlt_b_cent: z.bezahlt_b_cent,
          anteil_a_cent: z.anteil_a_cent,
          anteil_b_cent: z.anteil_b_cent,
          saldo_cent: z.saldo_cent,
          abgeschlossen_von: b.person,
          abgeschlossen_am: `${HEUTE}T10:00:00Z`,
          ausgeglichen_am: '',
          status: 'abgeschlossen',
          rev: 9,
        };
        const ids = new Set(z.ids);
        b.eintraege = b.eintraege.map((e) => (ids.has(e.id) ? { ...e, abrechnung_id: a.id } : e));
        b.abrechnungen = [...b.abrechnungen, a];
        return { ok: true, daten: { abrechnung: a, rev: 9 } } as unknown as Ergebnis<Antwort[A]>;
      }
      if (aktion === 'abrechnung_ausgeglichen') {
        const p = d as unknown as Anfrage['abrechnung_ausgeglichen'];
        b.abrechnungen = b.abrechnungen.map((a) => (a.id === p.id ? { ...a, ausgeglichen_am: p.ausgeglichen_am } : a));
        return { ok: true, daten: { abrechnung: b.abrechnungen.find((a) => a.id === p.id)!, rev: 10 } } as unknown as Ergebnis<Antwort[A]>;
      }
      if (aktion === 'abrechnung_zuruecknehmen') {
        const p = d as unknown as Anfrage['abrechnung_zuruecknehmen'];
        b.abrechnungen = b.abrechnungen.map((a) => (a.id === p.id ? { ...a, status: 'zurueckgenommen' } : a));
        b.eintraege = b.eintraege.map((e) => (e.abrechnung_id === p.id ? { ...e, abrechnung_id: '' } : e));
        return { ok: true, daten: { abrechnung: b.abrechnungen.find((a) => a.id === p.id)!, rev: 11 } } as unknown as Ergebnis<Antwort[A]>;
      }
      return { ok: false, code: 'UNGUELTIG', text: `nicht in der Attrappe: ${aktion}` } as Ergebnis<Antwort[A]>;
    },
  };
  return q;
}

/** Ein offener Eintrag, der „beim anderen“ dazugekommen ist. */
export function neuerEintrag(datum: string, betrag_cent: number, id = 'neu-1'): Eintrag {
  return {
    id,
    datum,
    betrag_cent,
    haendler: 'Billa',
    kategorie_id: 'lebensmittel',
    bezahlt_von: 'B',
    teil_art: 'V',
    teil_a: 1,
    teil_b: 1,
    zahlungsart_id: 'konto',
    anlass: '',
    notiz: '',
    beleg_datei_id: '',
    quelle: 'hand',
    kein_duplikat: false,
    anteil_a_cent: Math.floor(betrag_cent / 2),
    anteil_b_cent: betrag_cent - Math.floor(betrag_cent / 2),
    wiederkehrend_id: '',
    korrektur_zu: '',
    abrechnung_id: '',
    geloescht: false,
    erfasst_von: 'B',
    erfasst_am: `${datum}T12:00:00Z`,
    geaendert_von: 'B',
    geaendert_am: `${datum}T12:00:00Z`,
    version: 1,
    rev: 1,
  };
}
