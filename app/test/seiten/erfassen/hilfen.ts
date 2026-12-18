/** Testquelle und Beispieldaten für Erfassen und Eintrag (3A). Rechnet wie der Server mit `shared/`. */
import { signal } from '@preact/signals';
import type { Antwort, BelegVorschlag, KiFehler, SchreibAktion } from '@haushalt/shared/api';
import { berechneAnteile } from '@haushalt/shared/aufteilung';
import { EINSTELLUNGEN_STANDARD, START_KATEGORIEN, type Eintrag, type EintragEingabe, type Kategorie, type Zahlungsart } from '@haushalt/shared/typen';
import type { Bestand, Datenquelle } from '../../../src/daten/quelle';

export const HEUTE = '2026-12-17';

export const KATEGORIEN: Kategorie[] = START_KATEGORIEN.map((k, i) => ({ ...k, reihenfolge: i + 1, aktiv: true, geaendert_am: '', rev: 0 }));

export const ZAHLUNGSARTEN: Zahlungsart[] = [
  { id: 'konto', name: 'Konto/Karte', symbol: 'karte', reihenfolge: 1, aktiv: true, geaendert_am: '', rev: 0 },
  { id: 'bar', name: 'Bar', symbol: 'schein', reihenfolge: 2, aktiv: true, geaendert_am: '', rev: 0 },
  { id: 'pluxee', name: 'Pluxee', symbol: 'gutschein', reihenfolge: 3, aktiv: true, geaendert_am: '', rev: 0 },
  { id: 'scheck', name: 'Scheck', symbol: 'gutschein', reihenfolge: 4, aktiv: false, geaendert_am: '', rev: 0 },
];

let zaehler = 0;

/** Gespeicherter Eintrag mit berechneten Anteilen. */
export function eintrag(teil: Partial<Eintrag> & { datum: string; betrag_cent: number }): Eintrag {
  zaehler += 1;
  const basis = {
    id: `e${zaehler}`,
    haendler: '',
    kategorie_id: 'lebensmittel',
    bezahlt_von: 'A' as const,
    teil_art: 'V' as const,
    teil_a: 1,
    teil_b: 1,
    zahlungsart_id: 'konto',
    anlass: '',
    notiz: '',
    beleg_datei_id: '',
    quelle: 'hand' as const,
    kein_duplikat: false,
    wiederkehrend_id: '',
    korrektur_zu: '',
    abrechnung_id: '',
    geloescht: false,
    erfasst_von: 'A' as const,
    erfasst_am: `${teil.datum}T10:00:00Z`,
    geaendert_von: 'A' as const,
    geaendert_am: `${teil.datum}T10:00:00Z`,
    version: 1,
    rev: zaehler,
    ...teil,
  };
  const an = berechneAnteile(basis.betrag_cent, basis.bezahlt_von, basis.teil_art, basis.teil_a, basis.teil_b);
  return { ...basis, anteil_a_cent: an.a, anteil_b_cent: an.b };
}

export interface TestQuelle extends Datenquelle {
  bestand: Bestand;
  aufrufe: { aktion: SchreibAktion; daten: any }[];
  beleg: { vorschlag: BelegVorschlag | null; ki_fehler: KiFehler | null; warte?: Promise<void> };
  belegAufrufe: number;
}

export function testQuelle(eintraege: Eintrag[] = [], opt: { art?: 'echt' | 'vorfuehrung' } = {}): TestQuelle {
  const bestand: Bestand = {
    eintraege: [...eintraege],
    kategorien: KATEGORIEN,
    zahlungsarten: ZAHLUNGSARTEN,
    filter: [],
    abrechnungen: [],
    pruefstand: [],
    wiederkehrend: [],
    einstellungen: { ...EINSTELLUNGEN_STANDARD },
    budgets: [],
    anlaesse: [],
    abzeichen: [],
    wuensche: [],
    namen: { A: 'Peter', B: 'Sabine' },
    person: 'A',
  };
  const speichere = (e: EintragEingabe, alt?: Eintrag): Eintrag => {
    const an = berechneAnteile(e.betrag_cent, e.bezahlt_von, e.teil_art, e.teil_a, e.teil_b);
    const neu: Eintrag = {
      ...(alt ?? eintrag({ datum: e.datum, betrag_cent: e.betrag_cent })),
      ...e,
      zahlungsart_id: e.zahlungsart_id ?? 'konto',
      anteil_a_cent: an.a,
      anteil_b_cent: an.b,
      version: (alt?.version ?? 0) + 1,
    };
    bestand.eintraege = [...bestand.eintraege.filter((x) => x.id !== neu.id), neu];
    return neu;
  };
  const q: TestQuelle = {
    art: opt.art ?? 'echt',
    bestand,
    aufrufe: [],
    beleg: { vorschlag: null, ki_fehler: null },
    belegAufrufe: 0,
    lade: async () => structuredClone(bestand),
    fuehreAus: async (aktion, daten: any) => {
      q.aufrufe.push({ aktion, daten: structuredClone(daten) });
      if (aktion === 'eintrag_speichern') {
        const alt = bestand.eintraege.find((x) => x.id === daten.eintrag.id);
        const neu = speichere(daten.eintrag, alt);
        return { ok: true, daten: { eintrag: neu, moegliche_duplikate: [], rev: 1 } } as never;
      }
      if (aktion === 'eintrag_loeschen') {
        const alt = bestand.eintraege.find((x) => x.id === daten.id)!;
        const neu = { ...alt, geloescht: daten.geloescht, version: alt.version + 1 };
        bestand.eintraege = [...bestand.eintraege.filter((x) => x.id !== neu.id), neu];
        return { ok: true, daten: { eintrag: neu, rev: 1 } } as never;
      }
      if (aktion === 'eintrag_korrigieren') {
        const alt = bestand.eintraege.find((x) => x.id === daten.original_id)!;
        const storno = speichere({ ...alt, id: daten.storno_id, betrag_cent: -alt.betrag_cent, quelle: 'korrektur', kein_duplikat: true });
        const neu = daten.neu ? speichere(daten.neu) : null;
        return { ok: true, daten: { storno, neu, rev: 1 } } as never;
      }
      if (aktion === 'kategorien_speichern') {
        bestand.kategorien = daten.kategorien.map((k: any) => ({ ...k, geaendert_am: '', rev: 1 }));
        return { ok: true, daten: { kategorien: bestand.kategorien, rev: 1 } } as never;
      }
      return { ok: false, code: 'VORFUEHRUNG' };
    },
    gleicheAb: async () => {},
    leseBeleg: async (): Promise<Antwort['beleg_auslesen']> => {
      q.belegAufrufe += 1;
      if (q.beleg.warte) await q.beleg.warte;
      return { beleg_datei_id: 'datei-1', vorschlag: q.beleg.vorschlag, ki_fehler: q.beleg.ki_fehler };
    },
    holeBeleg: async () => new Blob(['x'], { type: 'image/jpeg' }),
    wartende: signal([]),
    heute: () => HEUTE,
  };
  return q;
}
