/** ZU8 Übersicht der Anlässe und ZU9 Vorbelegung im Zeitraum; dazu ZU30 für die Erweiterung „Anlässe“. */
import type { Bestand } from '@haushalt/shared/bestand';
import { EINSTELLUNGEN_STANDARD, type Anlass, type Eintrag, type Kategorie, type Zahlungsart } from '@haushalt/shared/typen';
import { describe, expect, it } from 'vitest';
import anlaesseJson from '../../../../testdaten/erzeugt/anlaesse.json';
import eintraegeJson from '../../../../testdaten/erzeugt/eintraege.json';
import kategorienJson from '../../../../testdaten/erzeugt/kategorien.json';
import zahlungsartenJson from '../../../../testdaten/erzeugt/zahlungsarten.json';
import { anlaesse as erweiterung } from '../../../src/erweiterungen/anlaesse/index';
import { anlassDetail, anlassListe, auswertungsFilter, dateinameAnlass, nebenText, zeitraumText } from '../../../src/erweiterungen/anlaesse/uebersicht';
import { anlassHinweis, anlassVorbelegung, vorgeschlagenerAnlass } from '../../../src/erweiterungen/anlaesse/vorbelegung';
import { aktiveErweiterungen } from '../../../src/erweiterungen/index';

const KAERNTEN = 'Urlaub Kärnten 2026';

function bestand(teil: Partial<Bestand> = {}): Bestand {
  return {
    eintraege: structuredClone(eintraegeJson) as unknown as Eintrag[],
    kategorien: kategorienJson as unknown as Kategorie[],
    zahlungsarten: zahlungsartenJson as unknown as Zahlungsart[],
    filter: [],
    abrechnungen: [],
    pruefstand: [],
    wiederkehrend: [],
    einstellungen: { ...EINSTELLUNGEN_STANDARD },
    budgets: [],
    anlaesse: structuredClone(anlaesseJson) as unknown as Anlass[],
    abzeichen: [],
    wuensche: [],
    namen: { A: 'Peter', B: 'Sabine' },
    person: 'A',
    ...teil,
  };
}

const anlass = (teil: Partial<Anlass>): Anlass => ({
  id: 'an-x', name: 'Ausflug', von_datum: '', bis_datum: '', vorschlagen: true, abgeschlossen: false, geloescht: false,
  geaendert_von: 'A', geaendert_am: '2026-08-01T08:00:00Z', rev: 1, ...teil,
});

describe('ZU8 Übersicht der Anlässe', () => {
  it('s26: „Urlaub Kärnten 2026“ hat 4 Einträge und 152 700 Cent über vier Kategorien', () => {
    const b = bestand();
    const z = anlassListe(b).find((x) => x.name === KAERNTEN)!;
    expect(z).toMatchObject({ anzahl: 4, summe_cent: 152700, von: '2026-08-01', bis: '2026-08-15', abgeschlossen: true, param: 'an-kaernten-2026' });
    const d = anlassDetail(b, 'an-kaernten-2026')!;
    expect(d.eintraege.map((e) => e.id).sort()).toEqual(['s13', 's26b', 's26c', 's26d']);
    expect(d.kategorien.map((k) => [k.schluessel, k.betrag_cent])).toEqual([
      ['urlaub', 136800],
      ['tanken', 7120],
      ['restaurant', 6450],
      ['lebensmittel', 2330],
    ]);
    expect(d.bezahlt.a + d.bezahlt.b).toBe(152700);
    expect(d.getragen.a + d.getragen.b).toBe(152700);
    expect(d.zahlungsarten).toEqual([{ schluessel: 'konto', name: expect.any(String), betrag_cent: 152700 }]);
  });

  it('ein Anlass nur als Text an Einträgen erscheint trotzdem, mit dem Zeitraum seiner Einträge', () => {
    const b = bestand({ anlaesse: [] });
    const z = anlassListe(b).find((x) => x.name === KAERNTEN)!;
    expect(z).toMatchObject({ anlass: null, param: KAERNTEN, anzahl: 4, summe_cent: 152700, von: '2026-08-05', bis: '2026-08-10' });
    expect(anlassDetail(b, KAERNTEN)!.anzahl).toBe(4);
    expect(anlassDetail(b, 'urlaub karnten 2026')!.anzahl).toBe(4);
  });

  it('Schreibweisen werden zusammengeführt, gelöschte Einträge zählen nicht', () => {
    const e = structuredClone(eintraegeJson) as unknown as Eintrag[];
    e.find((x) => x.id === 's26c')!.anlass = 'urlaub  KÄRNTEN 2026';
    e.find((x) => x.id === 's26d')!.geloescht = true;
    const z = anlassListe(bestand({ eintraege: e })).filter((x) => x.schluessel === 'urlaub karnten 2026');
    expect(z).toHaveLength(1);
    expect(z[0]).toMatchObject({ name: KAERNTEN, anzahl: 3, summe_cent: 152700 - 2330 });
  });

  it('Anlass ohne Einträge steht mit 0 € in der Liste; gelöschte Anlässe fehlen', () => {
    const b = bestand({
      anlaesse: [
        ...(anlaesseJson as unknown as Anlass[]),
        anlass({ id: 'an-w', name: 'Weihnachten 2026', von_datum: '2026-12-20', bis_datum: '2026-12-26' }),
        anlass({ id: 'an-weg', name: 'Gelöscht', geloescht: true }),
      ],
    });
    const liste = anlassListe(b);
    expect(liste.map((x) => x.name)).toEqual(['Weihnachten 2026', KAERNTEN]);
    expect(liste[0]).toMatchObject({ anzahl: 0, summe_cent: 0 });
    expect(anlassDetail(b, 'an-weg')).toBeNull();
  });

  it('Auswertung: Filter mit genau diesem Anlass im Zeitraum seiner Einträge', () => {
    const f = auswertungsFilter({ name: KAERNTEN, erstes: '2026-08-05', letztes: '2026-08-10' });
    expect(f.anlaesse).toEqual([KAERNTEN]);
    expect(f.zeitraum).toEqual({ art: 'bereich', von: '2026-08-05', bis: '2026-08-10' });
    expect(auswertungsFilter({ name: 'X', erstes: '', letztes: '' }).zeitraum).toEqual({ art: 'relativ', was: 'alles' });
  });

  it('Texte: Zeitraum, Nebentext, Dateiname', () => {
    expect(zeitraumText('2026-08-01', '2026-08-15')).toBe('01.08. bis 15.08.2026');
    expect(zeitraumText('2025-12-28', '2026-01-03')).toBe('28.12.2025 bis 03.01.2026');
    expect(zeitraumText('2026-08-01', '')).toBe('ab 01.08.2026');
    expect(zeitraumText('', '')).toBe('');
    expect(nebenText({ von: '2026-08-01', bis: '2026-08-15', anzahl: 4, abgeschlossen: true })).toBe('01.08. bis 15.08.2026, 4 Einträge, abgeschlossen');
    expect(nebenText({ von: '', bis: '', anzahl: 1, abgeschlossen: false })).toBe('1 Eintrag');
    expect(dateinameAnlass(KAERNTEN)).toBe('Anlass_urlaub_karnten_2026.csv');
  });
});

describe('ZU9 Vorbelegung im Zeitraum', () => {
  const b = bestand();

  it('Datum im Zeitraum und „vorschlagen“ an → Anlass gesetzt (auch wenn abgeschlossen)', () => {
    expect(anlassVorbelegung({ datum: '2026-08-07', anlass: '' }, b)).toEqual({ anlass: KAERNTEN });
    expect(anlassVorbelegung({ datum: '2026-08-01' }, b)).toEqual({ anlass: KAERNTEN });
    expect(anlassVorbelegung({ datum: '2026-08-15' }, b)).toEqual({ anlass: KAERNTEN });
  });

  it('außerhalb, ohne Datum, „vorschlagen“ aus oder gelöscht → nichts', () => {
    expect(anlassVorbelegung({ datum: '2026-08-16', anlass: '' }, b)).toEqual({});
    expect(anlassVorbelegung({}, b)).toEqual({});
    const aus = bestand({ anlaesse: [anlass({ name: KAERNTEN, von_datum: '2026-08-01', bis_datum: '2026-08-15', vorschlagen: false })] });
    expect(anlassVorbelegung({ datum: '2026-08-07' }, aus)).toEqual({});
    const weg = bestand({ anlaesse: [anlass({ name: KAERNTEN, von_datum: '2026-08-01', bis_datum: '2026-08-15', geloescht: true })] });
    expect(anlassVorbelegung({ datum: '2026-08-07' }, weg)).toEqual({});
  });

  it('ohne Von und Bis nie; nur Von oder nur Bis ist eine offene Seite', () => {
    expect(vorgeschlagenerAnlass([anlass({})], '2026-08-07')).toBeNull();
    expect(vorgeschlagenerAnlass([anlass({ von_datum: '2026-08-01' })], '2027-01-01')?.name).toBe('Ausflug');
    expect(vorgeschlagenerAnlass([anlass({ bis_datum: '2026-08-01' })], '2026-08-02')).toBeNull();
  });

  it('mehrere passen: der mit dem spätesten Beginn gewinnt', () => {
    const liste = [
      ...(anlaesseJson as unknown as Anlass[]),
      anlass({ id: 'an-a', name: 'Ausflug Pyramidenkogel', von_datum: '2026-08-07', bis_datum: '2026-08-07' }),
    ];
    expect(vorgeschlagenerAnlass(liste, '2026-08-07')?.name).toBe('Ausflug Pyramidenkogel');
    expect(vorgeschlagenerAnlass(liste, '2026-08-08')?.name).toBe(KAERNTEN);
  });

  it('entfernbar: Datum verlässt den Zeitraum → der vorbelegte Anlass wird wieder leer; fremder Text bleibt', () => {
    expect(anlassVorbelegung({ datum: '2026-09-01', anlass: KAERNTEN }, b)).toEqual({ anlass: '' });
    expect(anlassVorbelegung({ datum: '2026-09-01', anlass: 'Hochzeit Lisa' }, b)).toEqual({});
  });

  it('Hinweis unter dem Betrag nur, solange der vorgeschlagene Anlass gesetzt ist', () => {
    expect(anlassHinweis({ datum: '2026-08-07', anlass: KAERNTEN }, b)).toBe('Anlass „Urlaub Kärnten 2026“ ist gesetzt. Unter „mehr“ lässt er sich entfernen.');
    expect(anlassHinweis({ datum: '2026-08-07', anlass: '' }, b)).toBeNull();
    expect(anlassHinweis({ datum: '2026-09-07', anlass: KAERNTEN }, b)).toBeNull();
  });
});

describe('ZU30 Anlässe ausgeschaltet', () => {
  it('liefert keine Route, keinen Eintrag unter „Mehr“ und keine Vorbelegung', () => {
    expect(aktiveErweiterungen([erweiterung], { ...EINSTELLUNGEN_STANDARD, funktion_anlaesse: 'aus' } as unknown as Record<string, string>)).toEqual([]);
    const an = aktiveErweiterungen([erweiterung], { ...EINSTELLUNGEN_STANDARD } as unknown as Record<string, string>);
    expect(an).toHaveLength(1);
    expect(an[0]!.routen!.map((r) => r.pfad)).toEqual(['/anlaesse', '/anlass/:id']);
    expect(an[0]!.mehrEintraege).toEqual([{ text: 'Anlässe', symbol: 'koffer', pfad: '/anlaesse' }]);
  });
});
