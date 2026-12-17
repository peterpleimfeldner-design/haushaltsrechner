/** B4–B9: Aktionen `beleg_auslesen` und `beleg_holen` (Teil 1, 1.6 und 1.8). */
import type { Anfrage } from '@haushalt/shared/api';
import { heuteWien } from '@haushalt/shared/datum';
import { START_KATEGORIEN } from '@haushalt/shared/typen';
import { describe, expect, it } from 'vitest';
import { belegAuslesen } from '../src/kern/aktionen/beleg_auslesen';
import { belegHolen } from '../src/kern/aktionen/beleg_holen';
import { AktionsFehler, SPALTEN, type AktionsKontext, type Zeile } from '../src/kern/umgebung';
import { erzeugeTestUmgebung, type TestUmgebung, type TestUmgebungOptionen } from './attrappen/index';

const BILD = Buffer.from('erfundenes Bild eines Kassenbons').toString('base64');

function kategorienZeilen(): Zeile[] {
  return START_KATEGORIEN.map((k, i) => ({ id: k.id, name: k.name, symbol: k.symbol, reihenfolge: i + 1, aktiv: true, geaendert_am: '2026-01-01T00:00:00Z', rev: 1 }));
}

function neueUmgebung(opt: TestUmgebungOptionen = {}): TestUmgebung {
  return erzeugeTestUmgebung({ blaetter: { Kategorien: kategorienZeilen() }, ...opt });
}

function kontext(u: TestUmgebung, aktion: 'beleg_auslesen' | 'beleg_holen' = 'beleg_auslesen'): AktionsKontext {
  const jetzt = u.uhr.jetzt();
  return { umgebung: u, aktion, person: 'A', jetzt, jetzt_text: jetzt.toISOString().replace(/\.\d{3}Z$/, 'Z'), heute: heuteWien(jetzt) };
}

function anfrage(aenderung: Partial<Anfrage['beleg_auslesen']> = {}): Anfrage['beleg_auslesen'] {
  return { beleg_id: 'beleg-0001', mime: 'image/jpeg', bild_base64: BILD, auslesen: true, ...aenderung };
}

const GUT = {
  ist_beleg: true, haendler: 'Billa', datum: '2026-11-28', summe_text: '23,45', waehrung: 'EUR',
  kategorie: 'lebensmittel', sicher_summe: true, sicher_datum: false,
};

function geminiAntwort(inhalt: string): { status: number; text: string } {
  return {
    status: 200,
    text: JSON.stringify({
      candidates: [{ content: { parts: [{ text: inhalt }] }, finishReason: 'STOP' }],
      usageMetadata: { promptTokenCount: 1290, candidatesTokenCount: 60, totalTokenCount: 1350 },
    }),
  };
}

function fehlerVon(f: () => unknown): AktionsFehler {
  try {
    f();
  } catch (e) {
    if (e instanceof AktionsFehler) return e;
    throw e;
  }
  throw new Error('kein Fehler geworfen');
}

describe('beleg_auslesen: Ablage', () => {
  it('legt das Foto unter Belege/JJJJ-MM/ mit Datum und beleg_id ab', () => {
    const u = neueUmgebung();
    u.netz.drehbuch.push({ wenn: /generateContent/, antwort: geminiAntwort(JSON.stringify(GUT)) });
    const antwort = belegAuslesen(kontext(u), anfrage());
    const datei = u.ablage.dateien.get(antwort.beleg_datei_id)!;
    expect(datei.ordnerPfad).toEqual(['Belege', '2026-12']);
    expect(datei.name).toBe('2026-12-01_beleg-0001.jpg');
    expect(datei.mime).toBe('image/jpeg');
    expect(datei.base64).toBe(BILD);
    expect(antwort.vorschlag).toEqual({ haendler: 'Billa', datum: '2026-11-28', betrag_cent: 2345, kategorie_id: 'lebensmittel', unsicher: ['datum'] });
    expect(antwort.ki_fehler).toBeNull();
  });

  it('Monat des Hochladens in Wien (Silvester 23:30 UTC ist schon Jänner)', () => {
    const u = neueUmgebung({ uhr: '2026-12-31T23:30:00Z' });
    const antwort = belegAuslesen(kontext(u), anfrage({ auslesen: false, mime: 'image/png' }));
    const datei = u.ablage.dateien.get(antwort.beleg_datei_id)!;
    expect(datei.ordnerPfad).toEqual(['Belege', '2027-01']);
    expect(datei.name).toBe('2027-01-01_beleg-0001.png');
  });

  it('auslesen: false legt nur ab und ruft Gemini nicht', () => {
    const u = neueUmgebung();
    const antwort = belegAuslesen(kontext(u), anfrage({ auslesen: false }));
    expect(antwort).toEqual({ beleg_datei_id: expect.any(String), vorschlag: null, ki_fehler: null });
    expect(u.netz.aufrufe).toHaveLength(0);
    expect(u.tabellen.lies('Kosten')).toHaveLength(0);
  });

  it.each([
    ['beleg_id mit Schrägstrich', { beleg_id: '../x' }],
    ['leere beleg_id', { beleg_id: '' }],
    ['fremder mime', { mime: 'image/gif' as never }],
    ['kein Base64', { bild_base64: 'nicht base64!' }],
    ['leeres Bild', { bild_base64: '' }],
    ['auslesen kein Wahrheitswert', { auslesen: 'ja' as never }],
  ])('%s → UNGUELTIG, nichts abgelegt', (_fall, aenderung) => {
    const u = neueUmgebung();
    expect(fehlerVon(() => belegAuslesen(kontext(u), anfrage(aenderung))).code).toBe('UNGUELTIG');
    expect(u.ablage.dateien.size).toBe(0);
  });
});

describe('B4 Antwort ist kein JSON', () => {
  it('→ ANTWORT_UNLESBAR, Foto bleibt gespeichert', () => {
    const u = neueUmgebung();
    u.netz.drehbuch.push({ wenn: /generateContent/, antwort: { status: 200, text: '<html>Fehler</html>' } });
    const antwort = belegAuslesen(kontext(u), anfrage());
    expect(antwort.vorschlag).toBeNull();
    expect(antwort.ki_fehler).toBe('ANTWORT_UNLESBAR');
    expect(u.ablage.dateien.has(antwort.beleg_datei_id)).toBe(true);
    expect(u.tabellen.lies('Kosten')[0]).toMatchObject({ ergebnis: 'ANTWORT_UNLESBAR', beleg_datei_id: antwort.beleg_datei_id });
  });
});

describe('B5 gleiche beleg_id zweimal', () => {
  it('→ eine Datei, ein Gemini-Aufruf, gleiche Antwort', () => {
    const u = neueUmgebung();
    u.netz.drehbuch.push({ wenn: /generateContent/, antwort: geminiAntwort(JSON.stringify(GUT)) });
    const erste = belegAuslesen(kontext(u), anfrage());
    u.uhr.vorwaerts(5 * 60 * 1000);
    const zweite = belegAuslesen(kontext(u), anfrage());
    expect(zweite).toEqual(erste);
    expect(u.ablage.dateien.size).toBe(1);
    expect(u.netz.aufrufe).toHaveLength(1);
    expect(u.tabellen.lies('Kosten')).toHaveLength(1);
  });

  it('erst ohne, dann mit Auslesen: Datei wiederverwendet', () => {
    const u = neueUmgebung();
    u.netz.drehbuch.push({ wenn: /generateContent/, antwort: geminiAntwort(JSON.stringify(GUT)) });
    const erste = belegAuslesen(kontext(u), anfrage({ auslesen: false }));
    const zweite = belegAuslesen(kontext(u), anfrage());
    expect(zweite.beleg_datei_id).toBe(erste.beleg_datei_id);
    expect(u.ablage.dateien.size).toBe(1);
    expect(zweite.vorschlag).not.toBeNull();
  });

  it('Ablage läuft unter der Sperre', () => {
    const u = neueUmgebung();
    u.sperre.belegt = true;
    expect(fehlerVon(() => belegAuslesen(kontext(u), anfrage({ auslesen: false }))).code).toBe('BELEGT');
    expect(u.ablage.dateien.size).toBe(0);
  });

  it('Fehler der KI werden nicht zwischengespeichert', () => {
    const u = neueUmgebung();
    u.netz.drehbuch.push({ wenn: /generateContent/, antwort: { status: 400, text: '{}' }, einmal: true });
    u.netz.drehbuch.push({ wenn: /generateContent/, antwort: geminiAntwort(JSON.stringify(GUT)) });
    expect(belegAuslesen(kontext(u), anfrage()).ki_fehler).toBe('ANTWORT_UNLESBAR');
    expect(belegAuslesen(kontext(u), anfrage()).ki_fehler).toBeNull();
    expect(u.netz.aufrufe).toHaveLength(2);
  });
});

describe('B6 Zeile in Kosten', () => {
  it('mit Tokenzahlen, Modell, Person und Dauer, ohne Inhalte des Belegs', () => {
    const u = neueUmgebung();
    u.netz.drehbuch.push({ wenn: /generateContent/, antwort: () => { u.uhr.vorwaerts(1800); return geminiAntwort(JSON.stringify(GUT)); } });
    const antwort = belegAuslesen(kontext(u), anfrage());
    const zeilen = u.tabellen.lies('Kosten');
    expect(zeilen).toHaveLength(1);
    expect(zeilen[0]).toEqual({
      zeit: '2026-12-01T08:00:00Z',
      person: 'A',
      modell: 'test-modell',
      prompt_tokens: 1290,
      antwort_tokens: 60,
      gesamt_tokens: 1350,
      dauer_ms: 1800,
      ergebnis: 'ok',
      beleg_datei_id: antwort.beleg_datei_id,
    });
    expect(Object.keys(zeilen[0]!).sort()).toEqual([...SPALTEN.Kosten].sort());
    const text = JSON.stringify(zeilen);
    for (const inhalt of ['Billa', '23,45', 'lebensmittel', BILD]) expect(text).not.toContain(inhalt);
  });

  it('kein Beleg → Zeile mit KEIN_BELEG', () => {
    const u = neueUmgebung();
    u.netz.drehbuch.push({ wenn: /generateContent/, antwort: geminiAntwort(JSON.stringify({ ...GUT, ist_beleg: false })) });
    expect(belegAuslesen(kontext(u), anfrage()).ki_fehler).toBe('KEIN_BELEG');
    expect(u.tabellen.lies('Kosten')[0]).toMatchObject({ ergebnis: 'KEIN_BELEG', prompt_tokens: 1290 });
  });
});

describe('B7 zu großes Bild', () => {
  it('→ ZU_GROSS, nichts abgelegt, kein Aufruf', () => {
    const u = neueUmgebung();
    const gross = 'A'.repeat(3_000_004);
    expect(fehlerVon(() => belegAuslesen(kontext(u), anfrage({ bild_base64: gross }))).code).toBe('ZU_GROSS');
    expect(u.ablage.dateien.size).toBe(0);
    expect(u.netz.aufrufe).toHaveLength(0);
  });

  it('genau 3 000 000 Zeichen sind erlaubt', () => {
    const u = neueUmgebung();
    expect(belegAuslesen(kontext(u), anfrage({ bild_base64: 'A'.repeat(3_000_000), auslesen: false })).beleg_datei_id).toBeTruthy();
  });
});

describe('B8 beleg_holen', () => {
  it('liefert ein Foto aus Belege', () => {
    const u = neueUmgebung();
    const { beleg_datei_id } = belegAuslesen(kontext(u), anfrage({ auslesen: false }));
    expect(belegHolen(kontext(u, 'beleg_holen'), { beleg_datei_id })).toEqual({ mime: 'image/jpeg', bild_base64: BILD });
  });

  it('verweigert Dateien außerhalb von Belege', () => {
    const u = neueUmgebung();
    const fremd = u.ablage.lege(['Privat'], 'geheim.jpg', 'image/jpeg', BILD);
    expect(fehlerVon(() => belegHolen(kontext(u, 'beleg_holen'), { beleg_datei_id: fremd })).code).toBe('NICHT_GEFUNDEN');
  });

  it.each(['unbekannt', '', 42 as never])('ID %j → NICHT_GEFUNDEN oder UNGUELTIG', (id) => {
    const u = neueUmgebung();
    expect(['NICHT_GEFUNDEN', 'UNGUELTIG']).toContain(fehlerVon(() => belegHolen(kontext(u, 'beleg_holen'), { beleg_datei_id: id })).code);
  });

  it('Ausnahme der Ablage (unbekannte Drive-ID) → NICHT_GEFUNDEN', () => {
    const u = neueUmgebung();
    u.ablage.hole = () => { throw new Error('No item with the given ID could be found'); };
    expect(fehlerVon(() => belegHolen(kontext(u, 'beleg_holen'), { beleg_datei_id: 'x' })).code).toBe('NICHT_GEFUNDEN');
  });
});

describe('B9 fehlender Schlüssel', () => {
  it('→ KEIN_SCHLUESSEL, Foto gespeichert, keine Kosten', () => {
    const u = neueUmgebung({ eigenschaften: { GEMINI_KEY: null } });
    const antwort = belegAuslesen(kontext(u), anfrage());
    expect(antwort.vorschlag).toBeNull();
    expect(antwort.ki_fehler).toBe('KEIN_SCHLUESSEL');
    expect(u.ablage.dateien.has(antwort.beleg_datei_id)).toBe(true);
    expect(u.netz.aufrufe).toHaveLength(0);
    expect(u.tabellen.lies('Kosten')).toHaveLength(0);
  });
});
