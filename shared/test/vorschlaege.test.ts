import { describe, expect, it } from 'vitest';
import type { Eintrag, Kategorie, Zahlungsart } from '../src/typen';
import {
  anlassVorschlaege,
  betragVorschlaege,
  haendlerVorschlaege,
  normalisiere,
  notizVorschlaege,
  punkteFuerDatum,
  schnellvorlagen,
  vorbelegungFuerHaendler,
} from '../src/vorschlaege';

/** Feste Uhr der Tests (Teil 4, 4.1). */
const HEUTE = '2026-12-01';

let laufnummer = 0;

/** Baut einen vollständigen Eintrag; nur die genannten Felder weichen vom Grundwert ab. */
function e(teil: Partial<Eintrag> & { datum: string }): Eintrag {
  laufnummer += 1;
  const betrag = teil.betrag_cent ?? 1000;
  return {
    id: `e${laufnummer}`,
    betrag_cent: betrag,
    haendler: '',
    kategorie_id: 'sonstiges',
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
    anteil_a_cent: Math.floor(betrag / 2),
    anteil_b_cent: betrag - Math.floor(betrag / 2),
    wiederkehrend_id: '',
    korrektur_zu: '',
    abrechnung_id: '',
    geloescht: false,
    erfasst_von: teil.bezahlt_von ?? 'A',
    erfasst_am: `${teil.datum}T10:00:00Z`,
    geaendert_von: teil.bezahlt_von ?? 'A',
    geaendert_am: `${teil.datum}T10:00:00Z`,
    version: 1,
    rev: laufnummer,
    ...teil,
  };
}

/** `n` gleiche Einträge an aufeinanderfolgenden Tagen ab `datum` rückwärts. */
function reihe(n: number, ab: string, teil: Partial<Eintrag>): Eintrag[] {
  const t0 = Date.UTC(Number(ab.slice(0, 4)), Number(ab.slice(5, 7)) - 1, Number(ab.slice(8, 10)));
  return Array.from({ length: n }, (_, i) => e({ ...teil, datum: new Date(t0 - i * 86_400_000).toISOString().slice(0, 10) }));
}

// ───────── Sonderfälle aus Teil 4, von Hand abgetippt ─────────

/** s24a–f: Bäckerei Brandl, Lebensmittel, 4,80 €, A zahlt und erfasst, 1:1, bar. */
const S24: Eintrag[] = ['2026-10-02', '2026-10-16', '2026-10-30', '2026-11-06', '2026-11-13', '2026-11-27'].map((datum) =>
  e({ datum, haendler: 'Bäckerei Brandl', kategorie_id: 'lebensmittel', betrag_cent: 480, bezahlt_von: 'A', erfasst_von: 'A', zahlungsart_id: 'bar' }),
);

/** s25a–e: Drogerie Maier, Drogerie, B zahlt und erfasst; Gewohnheit ändert sich. */
const S25: Eintrag[] = [
  e({ datum: '2026-06-10', betrag_cent: 1240, teil_a: 1, teil_b: 1, zahlungsart_id: 'konto' }),
  e({ datum: '2026-07-08', betrag_cent: 890, teil_a: 1, teil_b: 1, zahlungsart_id: 'konto' }),
  e({ datum: '2026-08-12', betrag_cent: 2110, teil_a: 1, teil_b: 1, zahlungsart_id: 'konto' }),
  e({ datum: '2026-10-14', betrag_cent: 1560, teil_a: 0, teil_b: 1, zahlungsart_id: 'bar' }),
  e({ datum: '2026-11-11', betrag_cent: 995, teil_a: 0, teil_b: 1, zahlungsart_id: 'bar' }),
].map((x) => ({ ...x, haendler: 'Drogerie Maier', kategorie_id: 'drogerie', bezahlt_von: 'B' as const, erfasst_von: 'B' as const }));

/** s27a–c: Freitext in der Notiz. */
const S27: Eintrag[] = [
  e({ datum: '2026-09-12', haendler: 'Blumen Rosenstock', betrag_cent: 3400, kategorie_id: 'geschenke', notiz: 'Geburtstag Oma' }),
  e({ datum: '2026-09-14', haendler: 'Thalia', betrag_cent: 2290, kategorie_id: 'geschenke', notiz: 'Geburtstag Oma' }),
  e({ datum: '2026-09-20', haendler: 'Gasthaus Zur Linde', betrag_cent: 11800, kategorie_id: 'restaurant', notiz: 'Essen Geburtstag Oma' }),
];

/** s16 und s30: zwei Schreibweisen eines Händlers. */
const S16 = e({ datum: '2026-06-06', haendler: 'Gärtnerei Öhlinger', betrag_cent: 4320, kategorie_id: 'garten' });
const S30 = e({ datum: '2026-06-02', haendler: 'gärtnerei öhlinger', betrag_cent: 1200, kategorie_id: 'garten' });

const LEER = { kategorie_id: null, teil_art: null, teil_a: null, teil_b: null, zahlungsart_id: null, betrag_cent: null };

describe('VO1 normalisiere', () => {
  it.each([
    ['Gärtnerei Öhlinger', 'gartnerei ohlinger'],
    ['GÄRTNEREI', 'gartnerei'],
    ['Süß', 'suss'],
    ['Straße', 'strasse'],
    ['Café René', 'cafe rene'],
    ['  Billa   Plus  ', 'billa plus'],
    ['Ünterwegs\tim  Wald', 'unterwegs im wald'],
    ['', ''],
  ])('%j → %j', (roh, soll) => {
    expect(normalisiere(roh)).toBe(soll);
  });
});

describe('VO2 Punkte', () => {
  it.each([
    ['2026-12-01', 8],
    ['2026-11-01', 8], // 30 Tage
    ['2026-10-31', 4], // 31 Tage
    ['2026-09-02', 4], // 90 Tage
    ['2026-09-01', 2], // 91 Tage
    ['2025-12-01', 2], // 365 Tage
    ['2025-11-30', 1], // 366 Tage
    ['2020-01-01', 1],
    ['2026-12-24', 8], // Zukunft zählt wie heute
  ])('%s → %i', (datum, soll) => {
    expect(punkteFuerDatum(datum, HEUTE)).toBe(soll);
  });

  it('s24 ergibt 36 Punkte, s25 ergibt 18 Punkte', () => {
    expect(haendlerVorschlaege(S24, 'bä', HEUTE)[0]).toMatchObject({ haendler: 'Bäckerei Brandl', punkte: 36 });
    expect(haendlerVorschlaege(S25, 'dro', HEUTE)[0]).toMatchObject({ haendler: 'Drogerie Maier', punkte: 18 });
  });
});

describe('VO3 Rangfolge', () => {
  it('Trefferstufe geht vor Punkten', () => {
    const daten = [
      ...reihe(5, '2026-11-30', { haendler: 'Gasthaus Zur Linde' }),
      e({ datum: '2025-01-01', haendler: 'Lidl' }),
    ];
    expect(haendlerVorschlaege(daten, 'li', HEUTE).map((v) => v.haendler)).toEqual(['Lidl', 'Gasthaus Zur Linde']);
  });

  it('Punkte gehen vor Datum, Datum vor Text', () => {
    const daten = [
      ...reihe(2, '2026-11-01', { haendler: 'Billa' }), // 8 + 4 = 12 Punkte, jüngstes 01.11.
      e({ datum: '2026-11-30', haendler: 'Bipa' }), // 8 Punkte, jünger
      e({ datum: '2026-11-20', haendler: 'Bio-Laden' }), // 8 Punkte, älter
      e({ datum: '2026-11-20', haendler: 'Bauhaus' }), // gleich: Text entscheidet
    ];
    expect(haendlerVorschlaege(daten, 'b', HEUTE).map((v) => v.haendler)).toEqual(['Billa', 'Bipa', 'Bauhaus', 'Bio-Laden']);
  });

  it('findet den Anfang eines späteren Worts, aber nichts mitten im Wort', () => {
    const daten = [e({ datum: '2026-11-01', haendler: 'Gasthaus Zur Linde' }), e({ datum: '2026-11-01', haendler: 'Billa' })];
    expect(haendlerVorschlaege(daten, 'li', HEUTE).map((v) => v.haendler)).toEqual(['Gasthaus Zur Linde']);
    expect(haendlerVorschlaege(daten, 'zur li', HEUTE).map((v) => v.haendler)).toEqual(['Gasthaus Zur Linde']);
    expect(haendlerVorschlaege(daten, 'ill', HEUTE)).toEqual([]);
    expect(haendlerVorschlaege(daten, 'thaus', HEUTE)).toEqual([]);
  });

  it('ein Vorschlag erscheint ab dem ersten Zeichen', () => {
    expect(haendlerVorschlaege(S24, 'b', HEUTE).map((v) => v.haendler)).toEqual(['Bäckerei Brandl']);
    expect(haendlerVorschlaege(S24, 'B', HEUTE).map((v) => v.haendler)).toEqual(['Bäckerei Brandl']);
  });
});

describe('VO4 Händlervorschläge', () => {
  const viele = [
    ...reihe(7, '2026-11-30', { haendler: 'Billa', kategorie_id: 'lebensmittel' }),
    ...reihe(6, '2026-11-30', { haendler: 'Spar', kategorie_id: 'lebensmittel' }),
    ...reihe(5, '2026-11-30', { haendler: 'Bipa', kategorie_id: 'drogerie' }),
    ...reihe(4, '2026-11-30', { haendler: 'Hofer', kategorie_id: 'lebensmittel' }),
    ...reihe(3, '2026-11-30', { haendler: 'OMV', kategorie_id: 'tanken' }),
    ...reihe(2, '2026-11-30', { haendler: 'Lagerhaus', kategorie_id: 'garten' }),
    ...reihe(1, '2026-11-30', { haendler: 'Bauhaus', kategorie_id: 'haushalt' }),
  ];

  it('liefert höchstens 5 und bei leerem Anfang die häufigsten', () => {
    const v = haendlerVorschlaege(viele, '', HEUTE);
    expect(v.map((x) => x.haendler)).toEqual(['Billa', 'Spar', 'Bipa', 'Hofer', 'OMV']);
    expect(v.map((x) => x.punkte)).toEqual([56, 48, 40, 32, 24]);
    expect(haendlerVorschlaege(viele, 'b', HEUTE).length).toBeLessThanOrEqual(5);
  });

  it('mit Kategorie nur deren Händler', () => {
    expect(haendlerVorschlaege(viele, '', HEUTE, { kategorie_id: 'lebensmittel' }).map((x) => x.haendler)).toEqual(['Billa', 'Spar', 'Hofer']);
    expect(haendlerVorschlaege(viele, 'b', HEUTE, { kategorie_id: 'lebensmittel' }).map((x) => x.haendler)).toEqual(['Billa']);
  });

  it('gelöschte, wiederkehrende und Korrekturen zählen nicht', () => {
    const daten = [
      e({ datum: '2026-11-30', haendler: 'Weg', geloescht: true }),
      e({ datum: '2026-11-30', haendler: 'Wien Energie', quelle: 'wiederkehrend' }),
      e({ datum: '2026-11-30', haendler: 'Wiener Linien', quelle: 'korrektur' }),
      e({ datum: '2026-11-30', haendler: 'Wühlkiste', quelle: 'foto' }),
      e({ datum: '2026-11-29', haendler: 'Weinhof', quelle: 'nachtrag' }),
    ];
    expect(haendlerVorschlaege(daten, 'w', HEUTE).map((x) => x.haendler)).toEqual(['Wühlkiste', 'Weinhof']);
    expect(haendlerVorschlaege(daten, '', HEUTE).map((x) => x.haendler)).toEqual(['Wühlkiste', 'Weinhof']);
  });

  it('Einträge ohne Händler ergeben keinen Vorschlag', () => {
    expect(haendlerVorschlaege([e({ datum: '2026-11-30', haendler: '  ' })], '', HEUTE)).toEqual([]);
  });

  it('jeder Vorschlag bringt seine Vorbelegung mit', () => {
    expect(haendlerVorschlaege([...S24, ...S25], 'bä', HEUTE)[0]?.vorbelegung).toEqual(vorbelegungFuerHaendler(S24, 'Bäckerei Brandl', HEUTE));
  });
});

describe('VO5 zwei Schreibweisen (s30)', () => {
  it('sind ein Vorschlag in der jüngeren Schreibweise, gefunden mit „ga“ und „gä“', () => {
    for (const anfang of ['ga', 'gä', 'GÄ', 'oh']) {
      const v = haendlerVorschlaege([S30, S16], anfang, HEUTE);
      expect(v).toHaveLength(1);
      expect(v[0]?.haendler).toBe('Gärtnerei Öhlinger');
      expect(v[0]?.punkte).toBe(4); // 2 + 2
    }
  });

  it('bei gleichem Datum entscheidet die spätere Erfassung', () => {
    const a = e({ datum: '2026-11-01', haendler: 'billa', erfasst_am: '2026-11-01T08:00:00Z' });
    const b = e({ datum: '2026-11-01', haendler: 'BILLA', erfasst_am: '2026-11-01T09:00:00Z' });
    expect(haendlerVorschlaege([b, a], 'bi', HEUTE)[0]?.haendler).toBe('BILLA');
  });
});

describe('VO6 vorbelegungFuerHaendler', () => {
  it('s25: jüngste Teilung, jüngste Zahlungsart, kein Betrag', () => {
    expect(vorbelegungFuerHaendler(S25, 'Drogerie Maier', HEUTE)).toEqual({
      kategorie_id: 'drogerie',
      teil_art: 'V',
      teil_a: 0,
      teil_b: 1,
      zahlungsart_id: 'bar',
      betrag_cent: null,
    });
  });

  it('s24: Betrag 480', () => {
    expect(vorbelegungFuerHaendler(S24, 'bäckerei brandl', HEUTE)).toEqual({
      kategorie_id: 'lebensmittel',
      teil_art: 'V',
      teil_a: 1,
      teil_b: 1,
      zahlungsart_id: 'bar',
      betrag_cent: 480,
    });
  });

  it('unbekannter Händler → alles null', () => {
    expect(vorbelegungFuerHaendler(S24, 'Unbekannt', HEUTE)).toEqual(LEER);
    expect(vorbelegungFuerHaendler(S24, '', HEUTE)).toEqual(LEER);
  });

  it('häufigste Kategorie unter den letzten 10, bei Gleichstand die jüngere', () => {
    const daten = [
      ...reihe(3, '2026-11-10', { haendler: 'Billa', kategorie_id: 'haushalt' }),
      ...reihe(3, '2026-11-20', { haendler: 'Billa', kategorie_id: 'lebensmittel', teil_a: 2, teil_b: 1 }),
      e({ datum: '2026-11-30', haendler: 'Billa', kategorie_id: 'drogerie' }),
    ];
    const v = vorbelegungFuerHaendler(daten, 'Billa', HEUTE);
    expect(v.kategorie_id).toBe('lebensmittel');
    // Teilung: die des jüngsten Eintrags mit dieser Kategorie.
    expect([v.teil_art, v.teil_a, v.teil_b]).toEqual(['V', 2, 1]);
  });

  it('zählt nur die letzten 10 Einträge für die Kategorie', () => {
    const daten = [
      ...reihe(8, '2026-05-30', { haendler: 'Billa', kategorie_id: 'haushalt' }),
      ...reihe(4, '2026-11-30', { haendler: 'Billa', kategorie_id: 'lebensmittel' }),
    ];
    // Letzte 10: 4 × Lebensmittel, 6 × Haushalt.
    expect(vorbelegungFuerHaendler(daten, 'Billa', HEUTE).kategorie_id).toBe('haushalt');
    const mehr = [...daten, ...reihe(2, '2026-11-24', { haendler: 'Billa', kategorie_id: 'lebensmittel' })];
    // Letzte 10: 6 × Lebensmittel, 4 × Haushalt.
    expect(vorbelegungFuerHaendler(mehr, 'Billa', HEUTE).kategorie_id).toBe('lebensmittel');
  });

  it('abgeschaltete Kategorie und abgeschaltete Zahlungsart → null', () => {
    const kategorien = [{ id: 'drogerie', aktiv: false }] as Kategorie[];
    const zahlungsarten = [{ id: 'bar', aktiv: false }] as Zahlungsart[];
    const v = vorbelegungFuerHaendler(S25, 'Drogerie Maier', HEUTE, { kategorien, zahlungsarten });
    expect(v.kategorie_id).toBeNull();
    expect(v.zahlungsart_id).toBeNull();
    // Die Teilung bleibt die Gewohnheit.
    expect([v.teil_art, v.teil_a, v.teil_b]).toEqual(['V', 0, 1]);
  });

  it('aktive Stammdaten ändern nichts', () => {
    const kategorien = [{ id: 'drogerie', aktiv: true }] as Kategorie[];
    const zahlungsarten = [{ id: 'bar', aktiv: true }] as Zahlungsart[];
    expect(vorbelegungFuerHaendler(S25, 'Drogerie Maier', HEUTE, { kategorien, zahlungsarten })).toEqual(
      vorbelegungFuerHaendler(S25, 'Drogerie Maier', HEUTE),
    );
  });

  it('fester Betrag (teil_art = B) → 1:1', () => {
    const daten = [e({ datum: '2026-11-30', haendler: 'Hofer', betrag_cent: 3000, teil_art: 'B', teil_a: 1000, teil_b: 2000 })];
    const v = vorbelegungFuerHaendler(daten, 'Hofer', HEUTE);
    expect([v.teil_art, v.teil_a, v.teil_b]).toEqual(['V', 1, 1]);
  });

  it('gelöschte Einträge zählen nicht', () => {
    const daten = [e({ datum: '2026-11-30', haendler: 'Hofer', geloescht: true })];
    expect(vorbelegungFuerHaendler(daten, 'Hofer', HEUTE)).toEqual(LEER);
  });
});

describe('VO7 „oft derselbe Betrag“', () => {
  const betraege = (liste: number[]) =>
    liste.map((betrag_cent, i) => e({ datum: `2026-11-${String(10 + i).padStart(2, '0')}`, haendler: 'Billa', betrag_cent }));

  it('3 von 5 ja', () => {
    expect(vorbelegungFuerHaendler(betraege([100, 999, 200, 999, 999]), 'Billa', HEUTE).betrag_cent).toBe(999);
  });

  it('2 von 5 nein', () => {
    expect(vorbelegungFuerHaendler(betraege([100, 999, 200, 999, 300]), 'Billa', HEUTE).betrag_cent).toBeNull();
  });

  it('nur die letzten 5 zählen', () => {
    // Die ältesten drei 999 liegen außerhalb der letzten 5.
    expect(vorbelegungFuerHaendler(betraege([999, 999, 999, 1, 2, 3, 4, 5]), 'Billa', HEUTE).betrag_cent).toBeNull();
  });

  it('weniger als 3 Einträge nein', () => {
    expect(vorbelegungFuerHaendler(betraege([999, 999]), 'Billa', HEUTE).betrag_cent).toBeNull();
  });

  it('3 gleiche bei nur 3 Einträgen ja', () => {
    expect(vorbelegungFuerHaendler(betraege([999, 999, 999]), 'Billa', HEUTE).betrag_cent).toBe(999);
  });

  it('Gutschrift nie', () => {
    expect(vorbelegungFuerHaendler(betraege([-500, -500, -500, 100]), 'Billa', HEUTE).betrag_cent).toBeNull();
  });
});

describe('VO8 Notizvorschläge (s27)', () => {
  const daten = [...S27, e({ datum: '2026-11-01', haendler: 'Billa', kategorie_id: 'lebensmittel', notiz: 'Wocheneinkauf' })];

  it('„geb“ → „Geburtstag Oma“ zuerst, dann der Wortanfang im zweiten Wort', () => {
    expect(notizVorschlaege(daten, 'geb', HEUTE)).toEqual(['Geburtstag Oma', 'Essen Geburtstag Oma']);
  });

  it('kein Treffer mitten im Wort', () => {
    expect(notizVorschlaege(daten, 'burt', HEUTE)).toEqual([]);
  });

  it('leerer Anfang ohne Händler und Kategorie → leer', () => {
    expect(notizVorschlaege(daten, '', HEUTE)).toEqual([]);
    expect(notizVorschlaege(daten, '  ', HEUTE)).toEqual([]);
  });

  it('leerer Anfang mit Händler oder Kategorie → deren Notizen, Händler vor Kategorie', () => {
    expect(notizVorschlaege(daten, '', HEUTE, { haendler: 'thalia' })).toEqual(['Geburtstag Oma']);
    expect(notizVorschlaege(daten, '', HEUTE, { kategorie_id: 'restaurant' })).toEqual(['Essen Geburtstag Oma']);
    expect(notizVorschlaege(daten, '', HEUTE, { haendler: 'Billa', kategorie_id: 'geschenke' })).toEqual([
      'Wocheneinkauf',
      'Geburtstag Oma',
    ]);
  });

  it('leere Notizen erscheinen nie, höchstens 5', () => {
    const viele = Array.from({ length: 8 }, (_, i) => e({ datum: '2026-11-01', haendler: 'Billa', notiz: `Notiz ${i}` }));
    const v = notizVorschlaege([...viele, e({ datum: '2026-11-01', haendler: 'Billa' })], 'n', HEUTE);
    expect(v).toHaveLength(5);
    expect(v).not.toContain('');
  });
});

describe('VO9 Anlassvorschläge', () => {
  const daten = [
    ...reihe(6, '2026-07-20', { anlass: 'Urlaub Kroatien 2026' }), // viele Punkte, aber alt
    e({ datum: '2026-11-25', anlass: 'Weihnachten' }),
    e({ datum: '2026-11-20', anlass: 'Umzug' }),
    e({ datum: '2025-12-20', anlass: 'weihnachten' }),
  ];

  it('leerer Anfang: Anlässe der letzten 30 Tage zuerst', () => {
    expect(anlassVorschlaege(daten, '', HEUTE)).toEqual(['Weihnachten', 'Umzug', 'Urlaub Kroatien 2026']);
  });

  it('mit Anfang: Trefferstufe und Punkte', () => {
    expect(anlassVorschlaege(daten, 'u', HEUTE)).toEqual(['Urlaub Kroatien 2026', 'Umzug']);
    expect(anlassVorschlaege(daten, 'kro', HEUTE)).toEqual(['Urlaub Kroatien 2026']);
    expect(anlassVorschlaege(daten, 'WEIH', HEUTE)).toEqual(['Weihnachten']);
  });
});

describe('VO10 Betragsvorschläge', () => {
  const daten = [
    ...S24,
    ...reihe(2, '2026-11-20', { haendler: 'Spar', kategorie_id: 'lebensmittel', betrag_cent: 4780 }),
    e({ datum: '2026-11-10', haendler: 'Spar', kategorie_id: 'lebensmittel', betrag_cent: 1234 }),
    ...reihe(2, '2025-10-01', { haendler: 'Spar', kategorie_id: 'lebensmittel', betrag_cent: 999 }), // älter als 365 Tage
    ...reihe(2, '2026-11-01', { haendler: 'Spar', kategorie_id: 'lebensmittel', betrag_cent: -4780 }), // Gutschriften
  ];

  it('s24: [480] für den Händler', () => {
    expect(betragVorschlaege(S24, '', HEUTE, { haendler: 'Bäckerei Brandl' })).toEqual([480]);
  });

  it('nur Beträge, die mindestens zweimal in den letzten 365 Tagen vorkamen', () => {
    expect(betragVorschlaege(daten, '', HEUTE, { haendler: 'Spar' })).toEqual([4780]);
  });

  it('ohne Händler gilt die Kategorie', () => {
    expect(betragVorschlaege(daten, '', HEUTE, { kategorie_id: 'lebensmittel' })).toEqual([480, 4780]);
  });

  it('Filter nach getippten Ziffern: „4“ → 4,80 und 47,80', () => {
    expect(betragVorschlaege(daten, '4', HEUTE, { kategorie_id: 'lebensmittel' })).toEqual([480, 4780]);
    expect(betragVorschlaege(daten, '4,', HEUTE, { kategorie_id: 'lebensmittel' })).toEqual([480]);
    expect(betragVorschlaege(daten, '47', HEUTE, { kategorie_id: 'lebensmittel' })).toEqual([4780]);
    expect(betragVorschlaege(daten, '5', HEUTE, { kategorie_id: 'lebensmittel' })).toEqual([]);
  });

  it('ohne Händler und ohne Kategorie leer', () => {
    expect(betragVorschlaege(daten, '', HEUTE)).toEqual([]);
    expect(betragVorschlaege(daten, '4', HEUTE, { haendler: '' })).toEqual([]);
  });

  it('höchstens 3', () => {
    const viele = [1, 2, 3, 4, 5].flatMap((k) => reihe(2, '2026-11-20', { haendler: 'Billa', betrag_cent: k * 100 }));
    expect(betragVorschlaege(viele, '', HEUTE, { haendler: 'Billa' })).toHaveLength(3);
  });
});

describe('VO11 Schnellvorlagen', () => {
  it('s24 für A mit üblichem Betrag, nicht für B', () => {
    const a = schnellvorlagen([...S24, ...S25], 'A', HEUTE);
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({
      haendler: 'Bäckerei Brandl',
      text: 'Bäckerei Brandl',
      vorbelegung: { kategorie_id: 'lebensmittel', teil_art: 'V', teil_a: 1, teil_b: 1, zahlungsart_id: 'bar', betrag_cent: 480 },
    });
    expect(schnellvorlagen([...S24], 'B', HEUTE)).toEqual([]);
  });

  it('s25 für B: Kombinationen mit weniger als 3 Einträgen fallen weg', () => {
    const b = schnellvorlagen(S25, 'B', HEUTE);
    expect(b.map((v) => [v.vorbelegung.teil_a, v.vorbelegung.zahlungsart_id])).toEqual([[1, 'konto']]);
  });

  it('nur selbst erfasst und selbst bezahlt, nur die letzten 180 Tage', () => {
    const daten = [
      ...reihe(3, '2026-11-30', { haendler: 'Hofer', bezahlt_von: 'A', erfasst_von: 'B' }),
      ...reihe(3, '2026-11-30', { haendler: 'Spar', bezahlt_von: 'B', erfasst_von: 'A' }),
      ...reihe(3, '2026-05-01', { haendler: 'Lidl', bezahlt_von: 'A', erfasst_von: 'A' }),
    ];
    expect(schnellvorlagen(daten, 'A', HEUTE)).toEqual([]);
  });

  it('höchstens 4, höchstens 2 je Händler, Text mit Kategorie bei gleichem Händler', () => {
    const kategorien = [
      { id: 'lebensmittel', name: 'Lebensmittel', aktiv: true },
      { id: 'drogerie', name: 'Drogerie', aktiv: true },
      { id: 'haushalt', name: 'Haushalt', aktiv: true },
    ] as Kategorie[];
    const daten = [
      ...reihe(9, '2026-11-30', { haendler: 'Billa', kategorie_id: 'lebensmittel' }),
      ...reihe(8, '2026-11-30', { haendler: 'Billa', kategorie_id: 'drogerie' }),
      ...reihe(7, '2026-11-30', { haendler: 'Billa', kategorie_id: 'haushalt' }),
      ...reihe(6, '2026-11-30', { haendler: 'Spar' }),
      ...reihe(5, '2026-11-30', { haendler: 'Hofer' }),
      ...reihe(4, '2026-11-30', { haendler: 'OMV' }),
    ];
    const v = schnellvorlagen(daten, 'A', HEUTE, { kategorien });
    expect(v.map((x) => x.text)).toEqual(['Billa, Lebensmittel', 'Billa, Drogerie', 'Spar', 'Hofer']);
    expect(new Set(v.map((x) => x.schluessel)).size).toBe(4);
  });

  it('ohne Stammdaten steht die Kategorie-ID im Text', () => {
    const daten = [
      ...reihe(3, '2026-11-30', { haendler: 'Billa', kategorie_id: 'lebensmittel' }),
      ...reihe(3, '2026-11-30', { haendler: 'Billa', kategorie_id: 'drogerie' }),
    ];
    expect(schnellvorlagen(daten, 'A', HEUTE).map((x) => x.text)).toEqual(['Billa, drogerie', 'Billa, lebensmittel']);
  });
});

describe('VO12 Leistung', () => {
  it('haendlerVorschlaege auf 5 000 Einträgen unter 5 ms (Mittel aus 100 Läufen)', () => {
    const namen = Array.from({ length: 120 }, (_, i) => `Händler ${String.fromCharCode(65 + (i % 26))}${i} Straße`);
    const kategorien = ['lebensmittel', 'drogerie', 'garten', 'haushalt', 'restaurant'];
    let zufall = 42;
    const naechste = () => (zufall = (zufall * 1_103_515_245 + 12_345) % 2_147_483_648);
    const daten: Eintrag[] = Array.from({ length: 5000 }, () => {
      const tag = naechste() % 700;
      return e({
        datum: new Date(Date.UTC(2026, 11, 1) - tag * 86_400_000).toISOString().slice(0, 10),
        haendler: namen[naechste() % namen.length] ?? '',
        kategorie_id: kategorien[naechste() % kategorien.length] ?? 'sonstiges',
        betrag_cent: 100 + (naechste() % 9000),
        notiz: `Notiz ${naechste() % 50}`,
      });
    });
    const anfaenge = ['', 'h', 'hä', 'ha', 'str', 'x'];
    // Aufwärmen
    for (const a of anfaenge) haendlerVorschlaege(daten, a, HEUTE);
    const start = Date.now();
    for (let i = 0; i < 100; i += 1) haendlerVorschlaege(daten, anfaenge[i % anfaenge.length] ?? '', HEUTE);
    const mittel = (Date.now() - start) / 100;
    expect(haendlerVorschlaege(daten, 'h', HEUTE)).toHaveLength(5);
    expect(mittel).toBeLessThan((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI ? 15 : 5);
  });
});
