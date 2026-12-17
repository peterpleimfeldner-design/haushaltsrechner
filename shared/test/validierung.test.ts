import { describe, expect, it } from 'vitest';
import {
  pruefeEintrag,
  pruefeGespeichertenFilter,
  pruefeKategorie,
  pruefeVorlage,
  pruefeZahlungsart,
} from '../src/validierung';
import type {
  EintragEingabe,
  GespeicherterFilterEingabe,
  Kategorie,
  KategorieEingabe,
  VorlageEingabe,
  Zahlungsart,
  ZahlungsartEingabe,
} from '../src/typen';

const HEUTE = '2026-12-17';

const kategorien: Kategorie[] = [
  { id: 'lebensmittel', name: 'Lebensmittel', symbol: 'korb', reihenfolge: 1, aktiv: true, geaendert_am: '', rev: 1 },
  { id: 'sonstiges', name: 'Sonstiges', symbol: 'punkt', reihenfolge: 11, aktiv: true, geaendert_am: '', rev: 1 },
  { id: 'haustier', name: 'Haustier', symbol: 'pfote', reihenfolge: 12, aktiv: false, geaendert_am: '', rev: 1 },
];

const zahlungsarten: Zahlungsart[] = [
  { id: 'konto', name: 'Konto/Karte', symbol: 'karte', reihenfolge: 1, aktiv: true, geaendert_am: '', rev: 1 },
  { id: 'bar', name: 'Bar', symbol: 'muenzen', reihenfolge: 2, aktiv: true, geaendert_am: '', rev: 1 },
  { id: 'pluxee', name: 'Pluxee-Gutschein', symbol: 'gutschein', reihenfolge: 3, aktiv: true, geaendert_am: '', rev: 1 },
  { id: 'za-lagerhaus', name: 'Gutschein Lagerhaus', symbol: 'gutschein', reihenfolge: 4, aktiv: false, geaendert_am: '', rev: 1 },
];

function gueltig(teil: Partial<EintragEingabe> = {}): EintragEingabe {
  return {
    id: 'e1',
    datum: '2026-12-10',
    betrag_cent: 2345,
    haendler: 'Billa',
    kategorie_id: 'lebensmittel',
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
    ...teil,
  };
}

const pruefe = (teil: Partial<EintragEingabe>, neu = false) =>
  pruefeEintrag(gueltig(teil), kategorien, zahlungsarten, HEUTE, { neu });

describe('V1 je Regel aus 2.11 ein gültiger und ein ungültiger Fall', () => {
  it('Grundfall ist gültig', () => {
    expect(pruefe({})).toEqual([]);
    expect(pruefe({}, true)).toEqual([]);
  });

  it('datum: gültiger Kalendertag', () => {
    expect(pruefe({ datum: '2024-02-29' }, true)).toEqual([]);
    expect(pruefe({ datum: '2026-02-30' })).toEqual([{ feld: 'datum', grund: 'kein_datum' }]);
    expect(pruefe({ datum: '17.12.2026' })).toEqual([{ feld: 'datum', grund: 'kein_datum' }]);
  });

  it('datum: höchstens heute + 1 Tag', () => {
    expect(pruefe({ datum: '2026-12-18' })).toEqual([]);
    expect(pruefe({ datum: '2026-12-19' })).toEqual([{ feld: 'datum', grund: 'zukunft' }]);
  });

  it('datum: nicht vor 2000-01-01', () => {
    expect(pruefe({ datum: '2000-01-01' })).toEqual([]);
    expect(pruefe({ datum: '1999-12-31' })).toEqual([{ feld: 'datum', grund: 'zu_alt' }]);
  });

  it('betrag_cent: ganze Zahl, ≠ 0', () => {
    expect(pruefe({ betrag_cent: -1 })).toEqual([]);
    expect(pruefe({ betrag_cent: 0 })).toEqual([{ feld: 'betrag_cent', grund: 'kein_betrag' }]);
    expect(pruefe({ betrag_cent: 12.5 })).toEqual([{ feld: 'betrag_cent', grund: 'kein_betrag' }]);
    expect(pruefe({ betrag_cent: Number.NaN })).toEqual([{ feld: 'betrag_cent', grund: 'kein_betrag' }]);
  });

  it('betrag_cent: höchstens 9 999 999 ohne Vorzeichen', () => {
    expect(pruefe({ betrag_cent: 9_999_999 })).toEqual([]);
    expect(pruefe({ betrag_cent: -9_999_999 })).toEqual([]);
    expect(pruefe({ betrag_cent: 10_000_000 })).toEqual([{ feld: 'betrag_cent', grund: 'zu_gross' }]);
    expect(pruefe({ betrag_cent: -10_000_000 })).toEqual([{ feld: 'betrag_cent', grund: 'zu_gross' }]);
  });

  it('kategorie_id: vorhanden', () => {
    expect(pruefe({ kategorie_id: 'sonstiges' })).toEqual([]);
    expect(pruefe({ kategorie_id: 'gibtsnicht' })).toEqual([{ feld: 'kategorie_id', grund: 'unbekannt' }]);
  });

  it('bezahlt_von: A oder B', () => {
    expect(pruefe({ bezahlt_von: 'B' })).toEqual([]);
    expect(pruefe({ bezahlt_von: 'C' as never })).toEqual([{ feld: 'bezahlt_von', grund: 'ungueltig' }]);
  });

  it('Teilung V: ganze Zahlen 0–10 000, Summe ≥ 1', () => {
    expect(pruefe({ teil_a: 0, teil_b: 10_000 })).toEqual([]);
    expect(pruefe({ teil_a: 0, teil_b: 0 })).toEqual([{ feld: 'teilung', grund: 'teilung' }]);
    expect(pruefe({ teil_a: 10_001, teil_b: 1 })).toEqual([{ feld: 'teilung', grund: 'teilung' }]);
    expect(pruefe({ teil_a: -1, teil_b: 3 })).toEqual([{ feld: 'teilung', grund: 'teilung' }]);
    expect(pruefe({ teil_a: 1.5, teil_b: 1 })).toEqual([{ feld: 'teilung', grund: 'teilung' }]);
  });

  it('Teilung B: ganze Zahlen ≥ 0, Summe = Betrag ohne Vorzeichen', () => {
    expect(pruefe({ teil_art: 'B', betrag_cent: 8750, teil_a: 5000, teil_b: 3750 })).toEqual([]);
    expect(pruefe({ teil_art: 'B', betrag_cent: -2501, teil_a: 1251, teil_b: 1250 })).toEqual([]);
    expect(pruefe({ teil_art: 'B', betrag_cent: 8750, teil_a: 5000, teil_b: 3000 })).toEqual([
      { feld: 'teilung', grund: 'teilung_summe' },
    ]);
    expect(pruefe({ teil_art: 'B', betrag_cent: 100, teil_a: -50, teil_b: 150 })).toEqual([
      { feld: 'teilung', grund: 'teilung_summe' },
    ]);
  });

  it('teil_art: nur V oder B', () => {
    expect(pruefe({ teil_art: 'X' as never })).toEqual([{ feld: 'teil_art', grund: 'ungueltig' }]);
  });

  it('haendler: höchstens 80 Zeichen, keine Zeilenumbrüche', () => {
    expect(pruefe({ haendler: 'ä'.repeat(80) })).toEqual([]);
    expect(pruefe({ haendler: '' })).toEqual([]);
    expect(pruefe({ haendler: 'x'.repeat(81) })).toEqual([{ feld: 'haendler', grund: 'zu_lang' }]);
    expect(pruefe({ haendler: 'Billa\nPlus' })).toEqual([{ feld: 'haendler', grund: 'zu_lang' }]);
  });

  it('notiz: höchstens 200 Zeichen (Zeilenumbrüche erlaubt)', () => {
    expect(pruefe({ notiz: 'a\nb'.padEnd(200, 'x') })).toEqual([]);
    expect(pruefe({ notiz: 'x'.repeat(201) })).toEqual([{ feld: 'notiz', grund: 'zu_lang' }]);
  });

  it('mehrere Fehler auf einmal werden alle gemeldet', () => {
    const fehler = pruefe({ datum: 'x', betrag_cent: 0, haendler: 'x'.repeat(81) });
    expect(fehler).toHaveLength(3);
  });
});

describe('V2 inaktive Kategorie', () => {
  it('ist beim Ändern erlaubt', () => {
    expect(pruefe({ kategorie_id: 'haustier' }, false)).toEqual([]);
  });
  it('ist beim Neuanlegen nicht erlaubt', () => {
    expect(pruefe({ kategorie_id: 'haustier' }, true)).toEqual([{ feld: 'kategorie_id', grund: 'unbekannt' }]);
  });
  it('ohne Optionen gilt der Eintrag als bestehend', () => {
    expect(pruefeEintrag(gueltig({ kategorie_id: 'haustier' }), kategorien, zahlungsarten, HEUTE)).toEqual([]);
  });
});

describe('V3 Zahlungsart', () => {
  it('unbekannte Zahlungsart', () => {
    expect(pruefe({ zahlungsart_id: 'kreditkarte' })).toEqual([{ feld: 'zahlungsart_id', grund: 'unbekannt' }]);
  });
  it('abgeschaltete: beim Ändern erlaubt, beim Neuanlegen nicht', () => {
    expect(pruefe({ zahlungsart_id: 'za-lagerhaus' }, false)).toEqual([]);
    expect(pruefe({ zahlungsart_id: 'za-lagerhaus' }, true)).toEqual([{ feld: 'zahlungsart_id', grund: 'unbekannt' }]);
  });
  it('leer oder fehlend wird als konto gelesen', () => {
    expect(pruefe({ zahlungsart_id: '' }, true)).toEqual([]);
    const ohne = gueltig();
    delete ohne.zahlungsart_id;
    expect(pruefeEintrag(ohne, kategorien, zahlungsarten, HEUTE, { neu: true })).toEqual([]);
  });
  it('Pluxee und Bar sind gültig', () => {
    expect(pruefe({ zahlungsart_id: 'pluxee' }, true)).toEqual([]);
    expect(pruefe({ zahlungsart_id: 'bar' }, true)).toEqual([]);
  });
});

describe('V4 Anlass', () => {
  it('bis 40 Zeichen gültig', () => {
    expect(pruefe({ anlass: 'Urlaub Kroatien 2026' })).toEqual([]);
    expect(pruefe({ anlass: 'x'.repeat(40) })).toEqual([]);
  });
  it('zu lang', () => {
    expect(pruefe({ anlass: 'x'.repeat(41) })).toEqual([{ feld: 'anlass', grund: 'zu_lang' }]);
  });
  it('mit Zeilenumbruch', () => {
    expect(pruefe({ anlass: 'Urlaub\nKroatien' })).toEqual([{ feld: 'anlass', grund: 'zu_lang' }]);
    expect(pruefe({ anlass: 'Urlaub\r' })).toEqual([{ feld: 'anlass', grund: 'zu_lang' }]);
  });
});

describe('V5 pruefeZahlungsart', () => {
  const alle: ZahlungsartEingabe[] = zahlungsarten.map(({ id, name, symbol, reihenfolge, aktiv }) => ({ id, name, symbol, reihenfolge, aktiv }));

  it('neue Zahlungsart mit eigenem Namen ist gültig', () => {
    const neu: ZahlungsartEingabe = { id: 'za-neu', name: 'Essensbon', symbol: 'gutschein', reihenfolge: 5, aktiv: true };
    expect(pruefeZahlungsart(neu, [...alle, neu])).toEqual([]);
  });
  it('doppelter Name unter den aktiven (ohne Groß/Klein)', () => {
    const neu: ZahlungsartEingabe = { id: 'za-neu', name: '  bar ', symbol: 'muenzen', reihenfolge: 5, aktiv: true };
    expect(pruefeZahlungsart(neu, [...alle, neu])).toEqual([{ feld: 'name', grund: 'doppelt' }]);
  });
  it('gleicher Name wie eine abgeschaltete ist erlaubt', () => {
    const neu: ZahlungsartEingabe = { id: 'za-neu', name: 'gutschein lagerhaus', symbol: 'gutschein', reihenfolge: 5, aktiv: true };
    expect(pruefeZahlungsart(neu, [...alle, neu])).toEqual([]);
  });
  it('konto abschalten ist nicht erlaubt', () => {
    const konto: ZahlungsartEingabe = { ...alle[0]!, aktiv: false };
    expect(pruefeZahlungsart(konto, alle)).toEqual([{ feld: 'aktiv', grund: 'konto_bleibt_aktiv' }]);
  });
  it('Name leer oder über 30 Zeichen', () => {
    expect(pruefeZahlungsart({ ...alle[1]!, name: '   ' }, alle)).toEqual([{ feld: 'name', grund: 'leer' }]);
    expect(pruefeZahlungsart({ ...alle[1]!, name: 'x'.repeat(31) }, alle)).toEqual([{ feld: 'name', grund: 'zu_lang' }]);
    expect(pruefeZahlungsart({ ...alle[1]!, name: 'x'.repeat(30) }, alle)).toEqual([]);
  });
});

describe('pruefeKategorie (Teil 1, Blatt Kategorien)', () => {
  const alle: KategorieEingabe[] = kategorien.map(({ id, name, symbol, reihenfolge, aktiv }) => ({ id, name, symbol, reihenfolge, aktiv }));
  it('gültig, doppelt, sonstiges abschalten, Länge', () => {
    expect(pruefeKategorie(alle[0]!, alle)).toEqual([]);
    const doppelt: KategorieEingabe = { id: 'k-neu', name: 'LEBENSMITTEL', symbol: 'korb', reihenfolge: 13, aktiv: true };
    expect(pruefeKategorie(doppelt, [...alle, doppelt])).toEqual([{ feld: 'name', grund: 'doppelt' }]);
    expect(pruefeKategorie({ ...alle[1]!, aktiv: false }, alle)).toEqual([{ feld: 'aktiv', grund: 'sonstiges_bleibt_aktiv' }]);
    expect(pruefeKategorie({ ...alle[0]!, name: 'x'.repeat(31) }, alle)).toEqual([{ feld: 'name', grund: 'zu_lang' }]);
    expect(pruefeKategorie({ ...alle[0]!, name: '' }, alle)).toEqual([{ feld: 'name', grund: 'leer' }]);
  });
  it('abgeschaltete Kategorie mit Namen einer aktiven ist erlaubt', () => {
    const alt: KategorieEingabe = { id: 'k-alt', name: 'Lebensmittel', symbol: 'korb', reihenfolge: 14, aktiv: false };
    expect(pruefeKategorie(alt, [...alle, alt])).toEqual([]);
  });
});

describe('pruefeVorlage (wiederkehrend)', () => {
  const vorlage = (teil: Partial<VorlageEingabe> = {}): VorlageEingabe => ({
    id: 'v1',
    haendler: 'Energie AG',
    betrag_cent: 8900,
    kategorie_id: 'lebensmittel',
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
    ...teil,
  });
  const pv = (teil: Partial<VorlageEingabe>) => pruefeVorlage(vorlage(teil), kategorien, zahlungsarten);

  it('gültige Vorlage', () => {
    expect(pv({})).toEqual([]);
    expect(pv({ ende_datum: '2027-06-05', intervall_monate: 12, tag_im_monat: 31 })).toEqual([]);
  });
  it('Betrag muss positiv sein', () => {
    expect(pv({ betrag_cent: -100 })).toEqual([{ feld: 'betrag_cent', grund: 'kein_betrag' }]);
    expect(pv({ betrag_cent: 10_000_000 })).toEqual([{ feld: 'betrag_cent', grund: 'zu_gross' }]);
  });
  it('Zahlungsart wie bei Einträgen', () => {
    expect(pv({ zahlungsart_id: 'kreditkarte' })).toEqual([{ feld: 'zahlungsart_id', grund: 'unbekannt' }]);
    expect(pv({ zahlungsart_id: '' })).toEqual([]);
  });
  it('Intervall, Tag, Datum, Ende', () => {
    expect(pv({ intervall_monate: 4 as never })).toEqual([{ feld: 'intervall_monate', grund: 'ungueltig' }]);
    expect(pv({ tag_im_monat: 32 })).toEqual([{ feld: 'tag_im_monat', grund: 'ungueltig' }]);
    expect(pv({ tag_im_monat: 0 })).toEqual([{ feld: 'tag_im_monat', grund: 'ungueltig' }]);
    expect(pv({ start_datum: '2026-13-01' })).toEqual([{ feld: 'start_datum', grund: 'kein_datum' }]);
    expect(pv({ ende_datum: '2026-01-01' })).toEqual([{ feld: 'ende_datum', grund: 'vor_start' }]);
    expect(pv({ ende_datum: 'morgen' })).toEqual([{ feld: 'ende_datum', grund: 'kein_datum' }]);
  });
  it('Teilung und Kategorie', () => {
    expect(pv({ teil_a: 0, teil_b: 0 })).toEqual([{ feld: 'teilung', grund: 'teilung' }]);
    expect(pv({ kategorie_id: 'x' })).toEqual([{ feld: 'kategorie_id', grund: 'unbekannt' }]);
  });
});

describe('V6 pruefeGespeichertenFilter', () => {
  const definition = JSON.stringify({ zeitraum: { art: 'relativ', was: 'dieses_jahr' }, kategorien: ['lebensmittel'], zahlungsarten: ['pluxee'] });
  const filter = (teil: Partial<GespeicherterFilterEingabe> = {}): GespeicherterFilterEingabe => ({
    id: 'f1',
    name: 'Lebensmittel dieses Jahr',
    definition,
    ansicht: 'kategorien',
    reihenfolge: 1,
    geloescht: false,
    ...teil,
  });

  it('gültiger Filter, auch mit jeder Art von Zeitraum', () => {
    expect(pruefeGespeichertenFilter(filter())).toEqual([]);
    for (const zeitraum of [
      { art: 'monat', jahr: 2026, monat: 11 },
      { art: 'quartal', jahr: 2026, quartal: 4 },
      { art: 'jahr', jahr: 2026 },
      { art: 'bereich', von: '2026-11-10', bis: '2026-11-20' },
    ]) {
      expect(pruefeGespeichertenFilter(filter({ definition: JSON.stringify({ zeitraum }) }))).toEqual([]);
    }
  });
  it('Name leer', () => {
    expect(pruefeGespeichertenFilter(filter({ name: '' }))).toEqual([{ feld: 'name', grund: 'leer' }]);
    expect(pruefeGespeichertenFilter(filter({ name: '  ' }))).toEqual([{ feld: 'name', grund: 'leer' }]);
  });
  it('Name über 40 Zeichen', () => {
    expect(pruefeGespeichertenFilter(filter({ name: 'x'.repeat(40) }))).toEqual([]);
    expect(pruefeGespeichertenFilter(filter({ name: 'x'.repeat(41) }))).toEqual([{ feld: 'name', grund: 'zu_lang' }]);
  });
  it('Definition ist kein JSON', () => {
    expect(pruefeGespeichertenFilter(filter({ definition: '{kaputt' }))).toEqual([{ feld: 'definition', grund: 'kein_json' }]);
    expect(pruefeGespeichertenFilter(filter({ definition: '[1,2]' }))).toEqual([{ feld: 'definition', grund: 'kein_json' }]);
  });
  it('Definition über 2000 Zeichen', () => {
    const lang = JSON.stringify({ zeitraum: { art: 'jahr', jahr: 2026 }, text: 'x'.repeat(2000) });
    expect(pruefeGespeichertenFilter(filter({ definition: lang }))).toEqual([{ feld: 'definition', grund: 'zu_lang' }]);
  });
  it('unlesbarer Zeitraum', () => {
    for (const zeitraum of [
      undefined,
      'dieses_jahr',
      { art: 'monat', jahr: 2026, monat: 13 },
      { art: 'quartal', jahr: 2026, quartal: 5 },
      { art: 'jahr', jahr: 'zweitausend' },
      { art: 'bereich', von: '2026-11-20', bis: '2026-11-10' },
      { art: 'bereich', von: '2026-02-30', bis: '2026-03-10' },
      { art: 'relativ', was: 'naechstes_jahr' },
      { art: 'woche' },
    ]) {
      expect(pruefeGespeichertenFilter(filter({ definition: JSON.stringify({ zeitraum }) }))).toEqual([
        { feld: 'definition', grund: 'zeitraum' },
      ]);
    }
  });
});
