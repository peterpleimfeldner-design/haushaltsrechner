/**
 * Stammdaten der Testdaten (Teil 4, 4.2). Eigene Abschrift der Startlisten aus Teil 1, 1.2,
 * weil aus `shared/` nur Typen kommen dürfen.
 */
import type {
  Abrechnung,
  AbzeichenZeile,
  Anlass,
  Budget,
  Einstellungen,
  Filter,
  GespeicherterFilter,
  Kategorie,
  Pruefstand,
  Vorlage,
  Wunsch,
  Zahlungsart,
} from '@haushalt/shared/typen';
import { ANLASS_KAERNTEN } from './sonderfaelle';
import type { Abrechnungszahlen } from './zweitrechnung';

const ANGELEGT = '2026-06-01T08:00:00Z';

const KATEGORIEN_START: [string, string, string][] = [
  ['lebensmittel', 'Lebensmittel', 'korb'],
  ['drogerie', 'Drogerie', 'flasche'],
  ['apotheke', 'Apotheke', 'kreuz'],
  ['garten', 'Garten', 'blatt'],
  ['haushalt', 'Haushalt', 'haus'],
  ['strom', 'Strom/Energie', 'blitz'],
  ['tanken', 'Tanken', 'zapfsaeule'],
  ['restaurant', 'Restaurant', 'besteck'],
  ['urlaub', 'Hotel/Urlaub', 'koffer'],
  ['geschenke', 'Geschenke', 'geschenk'],
  ['sonstiges', 'Sonstiges', 'punkt'],
];

export function kategorien(): Kategorie[] {
  const liste: Kategorie[] = KATEGORIEN_START.map(([id, name, symbol], i) => ({ id, name, symbol, reihenfolge: i + 1, aktiv: true, geaendert_am: ANGELEGT, rev: i + 1 }));
  liste.push({ id: 'haustier', name: 'Haustier', symbol: 'punkt', reihenfolge: 12, aktiv: false, geaendert_am: '2026-07-01T08:00:00Z', rev: 12 });
  return liste;
}

export function zahlungsarten(): Zahlungsart[] {
  return [
    { id: 'konto', name: 'Konto/Karte', symbol: 'karte', reihenfolge: 1, aktiv: true, geaendert_am: ANGELEGT, rev: 1 },
    { id: 'bar', name: 'Bar', symbol: 'muenzen', reihenfolge: 2, aktiv: true, geaendert_am: ANGELEGT, rev: 2 },
    { id: 'pluxee', name: 'Pluxee-Gutschein', symbol: 'gutschein', reihenfolge: 3, aktiv: true, geaendert_am: ANGELEGT, rev: 3 },
    { id: 'za-lagerhaus', name: 'Gutschein Lagerhaus', symbol: 'gutschein', reihenfolge: 4, aktiv: false, geaendert_am: '2026-07-01T08:00:00Z', rev: 4 },
  ];
}

export function leererFilter(zeitraum: Filter['zeitraum']): Filter {
  return {
    zeitraum,
    kategorien: [],
    bezahlt_von: null,
    zahlungsarten: [],
    haendler: [],
    anlaesse: [],
    text: '',
    status: 'alle',
    betrag_von_cent: null,
    betrag_bis_cent: null,
    erfasst_von: null,
    nur_mit_foto: false,
    geloeschte_zeigen: false,
  };
}

export function gespeicherteFilter(): GespeicherterFilter[] {
  const f = (id: string, name: string, def: Filter, ansicht: string, reihenfolge: number, geloescht = false): GespeicherterFilter => ({
    id,
    name,
    definition: JSON.stringify(def),
    ansicht,
    reihenfolge,
    geloescht,
    geaendert_von: 'A',
    geaendert_am: ANGELEGT,
    rev: reihenfolge,
  });
  return [
    f('f-monat', 'Dieser Monat', leererFilter({ art: 'relativ', was: 'dieser_monat' }), 'ueberblick', 1),
    f('f-lebensmittel-jahr', 'Lebensmittel dieses Jahr', { ...leererFilter({ art: 'relativ', was: 'dieses_jahr' }), kategorien: ['lebensmittel'] }, 'verlauf', 2),
    f('f-pluxee-jahr', 'Mit Pluxee bezahlt, dieses Jahr', { ...leererFilter({ art: 'relativ', was: 'dieses_jahr' }), zahlungsarten: ['pluxee'] }, 'liste', 3),
    f('f-geloescht-test', 'Tanken im Sommer', { ...leererFilter({ art: 'quartal', jahr: 2026, quartal: 3 }), kategorien: ['tanken'] }, 'liste', 4, true),
  ];
}

export function abrechnungen(ab0: Abrechnungszahlen, ab1: Abrechnungszahlen): Abrechnung[] {
  const zeile = (id: string, bis: string, z: Abrechnungszahlen, von: 'A' | 'B', am: string, ausgeglichen: string, rev: number): Abrechnung => ({
    id,
    von_datum: z.von_datum ?? bis,
    bis_datum: bis,
    anzahl: z.anzahl,
    summe_cent: z.summe_cent,
    bezahlt_a_cent: z.bezahlt_a_cent,
    bezahlt_b_cent: z.bezahlt_b_cent,
    anteil_a_cent: z.anteil_a_cent,
    anteil_b_cent: z.anteil_b_cent,
    saldo_cent: z.saldo_cent,
    abgeschlossen_von: von,
    abgeschlossen_am: am,
    ausgeglichen_am: ausgeglichen,
    status: 'abgeschlossen',
    rev,
  });
  return [zeile('AB0', '2025-12-31', ab0, 'A', '2026-01-02T19:00:00Z', '2026-01-02', 1), zeile('AB1', '2026-08-31', ab1, 'B', '2026-09-02T19:00:00Z', '2026-09-03', 2)];
}

export function pruefstand(): Pruefstand[] {
  return [
    { person: 'A', geprueft_bis: '2026-11-20', geaendert_von: 'A', geaendert_am: '2026-11-21T19:00:00Z', rev: 1 },
    { person: 'B', geprueft_bis: '2026-10-31', geaendert_von: 'B', geaendert_am: '2026-11-02T19:00:00Z', rev: 2 },
  ];
}

export function wiederkehrend(): Vorlage[] {
  return [
    {
      id: 'strom',
      haendler: 'Energie AG',
      betrag_cent: 8900,
      kategorie_id: 'strom',
      bezahlt_von: 'A',
      teil_art: 'V',
      teil_a: 1,
      teil_b: 1,
      zahlungsart_id: 'konto',
      intervall_monate: 1,
      tag_im_monat: 5,
      start_datum: '2026-06-05',
      ende_datum: '',
      aktiv: true,
      notiz: '',
      naechste_faelligkeit: '2026-12-05',
      geaendert_von: 'A',
      geaendert_am: '2026-05-30T18:00:00Z',
      version: 1,
      rev: 1,
    },
  ];
}

/** Standardwerte aus Teil 1, 1.12 (eigene Abschrift), aber Budget an und zwei Avatare gewählt. */
export function einstellungen(): Einstellungen {
  return {
    funktion_budget: 'an',
    funktion_anlaesse: 'an',
    funktion_rueckblick: 'an',
    funktion_fixkosten: 'an',
    funktion_sparpotenzial: 'an',
    richtwerte: 'aus',
    erinnerung_kalender: 'an',
    erinnerung_tag: '3',
    erinnerung_uhrzeit: '18',
    haushalt_personen: '2',
    funktion_erfolge: 'an',
    funktion_belohnungen: 'an',
    avatar_A: 'berg',
    avatar_B: 'initialen',
  };
}

export function budgets(): Budget[] {
  const b = (kategorie_id: string, ab_monat: string, monat_cent: number, rev: number): Budget => ({
    kategorie_id,
    ab_monat,
    monat_cent,
    geaendert_von: 'A',
    geaendert_am: `${ab_monat}-01T08:00:00Z`,
    rev,
  });
  return [b('*', '2026-06', 150000, 1), b('lebensmittel', '2026-06', 60000, 2), b('lebensmittel', '2026-10', 65000, 3), b('restaurant', '2026-09', 15000, 4)];
}

export function anlaesse(): Anlass[] {
  return [
    {
      id: 'an-kaernten-2026',
      name: ANLASS_KAERNTEN,
      von_datum: '2026-08-01',
      bis_datum: '2026-08-15',
      vorschlagen: true,
      abgeschlossen: true,
      geloescht: false,
      geaendert_von: 'B',
      geaendert_am: '2026-08-20T18:00:00Z',
      rev: 1,
    },
  ];
}

export function wuensche(): Wunsch[] {
  const w = (id: string, person: 'A' | 'B', text: string, rev: number): Wunsch => ({ id, person, text, geloescht: false, geaendert_am: '2026-06-15T18:00:00Z', rev });
  return [
    w('wu-a1', 'A', 'Frühstück ans Bett', 1),
    w('wu-a2', 'A', 'Ich such den Film aus', 2),
    w('wu-a3', 'A', 'Eine Runde Rückenmassage', 3),
    w('wu-b1', 'B', 'Lieblingsschokolade', 4),
    w('wu-b2', 'B', 'Ausschlafen am Sonntag', 5),
    w('wu-b3', 'B', 'Spaziergang mit Eis', 6),
  ];
}

export function abzeichen(): AbzeichenZeile[] {
  return [
    {
      id: 'erster_abschluss-A',
      abzeichen_id: 'erster_abschluss',
      empfaenger: 'A',
      team: true,
      erreicht_am: '2026-01-02',
      wunsch_text: 'Frühstück ans Bett',
      status: 'eingeloest',
      eingeloest_am: '2026-01-11',
      geaendert_von: 'A',
      geaendert_am: '2026-01-11T09:00:00Z',
      rev: 1,
    },
    {
      id: 'erster_abschluss-B',
      abzeichen_id: 'erster_abschluss',
      empfaenger: 'B',
      team: true,
      erreicht_am: '2026-01-02',
      wunsch_text: 'Lieblingsschokolade',
      status: 'offen',
      eingeloest_am: '',
      geaendert_von: 'B',
      geaendert_am: '2026-01-03T18:00:00Z',
      rev: 2,
    },
  ];
}
