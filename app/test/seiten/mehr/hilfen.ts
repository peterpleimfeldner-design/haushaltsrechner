/** Gemeinsame Daten und Attrappen für die Tests von „Mehr“. */
import { vi, type Mock } from 'vitest';
import { EINSTELLUNGEN_STANDARD, type Kategorie, type Vorlage, type Zahlungsart } from '@haushalt/shared/typen';

const zeit = '2026-12-01T10:00:00Z';

export function kategorie(id: string, name: string, reihenfolge: number, aktiv = true, symbol = 'korb'): Kategorie {
  return { id, name, symbol, reihenfolge, aktiv, geaendert_am: zeit, rev: 1 };
}

export function zahlungsart(id: string, name: string, reihenfolge: number, aktiv = true, symbol = 'karte'): Zahlungsart {
  return { id, name, symbol, reihenfolge, aktiv, geaendert_am: zeit, rev: 1 };
}

export const KATEGORIEN = [kategorie('lebensmittel', 'Lebensmittel', 0), kategorie('energie', 'Energie', 1, true, 'blitz'), kategorie('sonstiges', 'Sonstiges', 2, true, 'punkt')];
export const ZAHLUNGSARTEN = [zahlungsart('konto', 'Konto/Karte', 0), zahlungsart('bar', 'Bar', 1, true, 'schein'), zahlungsart('pluxee', 'Pluxee-Gutschein', 2, true, 'gutschein')];

export const VORLAGE: Vorlage = {
  id: 'v1',
  haendler: 'Energie AG',
  betrag_cent: 8900,
  kategorie_id: 'energie',
  bezahlt_von: 'A',
  teil_art: 'V',
  teil_a: 1,
  teil_b: 1,
  zahlungsart_id: 'konto',
  intervall_monate: 1,
  tag_im_monat: 5,
  start_datum: '2026-01-05',
  ende_datum: '',
  aktiv: true,
  notiz: '',
  naechste_faelligkeit: '2027-01-05',
  geaendert_von: 'A',
  geaendert_am: zeit,
  version: 3,
  rev: 4,
};

export const OK = { ok: true as const, daten: {}, server_zeit: zeit };

/** Attrappen aller Aktionen (werden per `vi.mock` eingesetzt). */
export const aktionen = {
  neueId: vi.fn(() => `id-${Math.random().toString(36).slice(2, 8)}`),
  speichereKategorien: vi.fn(async (..._a: unknown[]) => OK),
  speichereZahlungsarten: vi.fn(async (..._a: unknown[]) => OK),
  speichereFilter: vi.fn(async (..._a: unknown[]) => OK),
  speichereEinstellungen: vi.fn(async (..._a: unknown[]) => OK),
  speichereVorlage: vi.fn(async (..._a: unknown[]) => OK),
  meldeUeberallAb: vi.fn(async (..._a: unknown[]) => OK),
  sendeJetzt: vi.fn(async () => undefined),
  verwerfeAktion: vi.fn(async (..._a: unknown[]) => undefined),
  wiederholeAktion: vi.fn(async (..._a: unknown[]) => undefined),
  loeseKonflikt: vi.fn(async (..._a: unknown[]) => undefined),
};

export const EINSTELLUNGEN = { ...EINSTELLUNGEN_STANDARD };

import { signal, type Signal } from '@preact/signals';
import type { Bestand } from '@haushalt/shared/bestand';
import type { Datenquelle, WarteAktion } from '../../../src/daten/quelle';
import type { Konflikt } from '../../../src/daten/echt';

export type FalscheQuelle = Omit<Datenquelle, 'wartende' | 'gleicheAb'> & {
  netz: Signal<'online' | 'offline'>;
  wartende: Signal<WarteAktion[]>;
  konflikte: Signal<Konflikt[]>;
  bestand: Bestand;
  gleicheAb: Mock<(...a: unknown[]) => Promise<void>>;
};

/** Eine echte Quelle zum Schein: liefert den Bestand und die Signale, die „Mehr“ liest. */
export function falscheQuelle(teil: Partial<Bestand> = {}, art: 'echt' | 'vorfuehrung' = 'echt'): FalscheQuelle {
  const bestand: Bestand = {
    eintraege: [],
    kategorien: KATEGORIEN,
    zahlungsarten: ZAHLUNGSARTEN,
    filter: [],
    abrechnungen: [],
    pruefstand: [],
    wiederkehrend: [],
    einstellungen: { ...EINSTELLUNGEN },
    budgets: [],
    anlaesse: [],
    abzeichen: [],
    wuensche: [],
    namen: { A: 'Peter', B: 'Sabine' },
    person: 'A',
    ...teil,
  };
  const q = {
    art,
    bestand,
    netz: signal<'online' | 'offline'>('online'),
    wartende: signal<WarteAktion[]>([]),
    konflikte: signal<Konflikt[]>([]),
    hinweise: signal([]),
    anmeldungNoetig: signal(false),
    beiAenderung: () => () => undefined,
    entferneHinweis: () => undefined,
    lade: async () => q.bestand,
    fuehreAus: async () => ({ ok: false as const, code: 'SERVER' as const }),
    gleicheAb: vi.fn(async (..._a: unknown[]) => undefined),
    leseBeleg: async () => ({ beleg_datei_id: '', vorschlag: null, ki_fehler: null }),
    holeBeleg: async () => null,
    heute: () => '2026-12-17',
  };
  return q as unknown as FalscheQuelle;
}

export function warte(teil: Partial<WarteAktion> = {}): WarteAktion {
  return {
    op_id: `op-${Math.random().toString(36).slice(2, 8)}`,
    aktion: 'eintrag_speichern',
    daten: { basis_version: null, eintrag: { id: 'e1', haendler: 'Billa', betrag_cent: 2345 } },
    bezug: 'eintrag:e1',
    erstellt_am: '2026-12-17T10:00:00Z',
    versuche: 1,
    zustand: 'wartet',
    ...teil,
  };
}
