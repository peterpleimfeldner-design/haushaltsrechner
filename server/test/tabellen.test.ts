/**
 * Tabellenzugriff in `kern/` mit der Umgebung im Speicher (Teil 4: K15, K16, s15, s29).
 */
import { describe, expect, it } from 'vitest';
import type { Eintrag } from '@haushalt/shared/typen';
import { EINSTELLUNGEN_STANDARD, START_KATEGORIEN, START_ZAHLUNGSARTEN } from '@haushalt/shared/typen';
import { AktionsFehler, SPALTEN } from '../src/kern/umgebung';
import {
  aktuelleRev,
  eintragZuZeile,
  ergaenzeStartwerte,
  leseZelle,
  liesBlatt,
  naechsteRev,
  schuetzeText,
  schuetzeZeile,
  spaltenArt,
  START_FILTER,
  zeileZuEintrag,
} from '../src/kern/tabellenzugriff';
import { TestTabellen } from './attrappen/index';

function beispielEintrag(teil: Partial<Eintrag> = {}): Eintrag & { letzte_op_id: string } {
  return {
    id: 's15', datum: '2026-11-12', betrag_cent: 5900, haendler: '@home Möbel', kategorie_id: 'haushalt',
    bezahlt_von: 'A', teil_art: 'V', teil_a: 1, teil_b: 1, anteil_a_cent: 2950, anteil_b_cent: 2950,
    notiz: '-10 % Rabatt', beleg_datei_id: '', quelle: 'hand', wiederkehrend_id: '', korrektur_zu: '',
    kein_duplikat: false, abrechnung_id: '', geloescht: false, erfasst_von: 'A', erfasst_am: '2026-11-12T10:00:00Z',
    geaendert_von: 'A', geaendert_am: '2026-11-12T10:00:00Z', version: 1, rev: 7, zahlungsart_id: 'konto', anlass: '',
    letzte_op_id: 'op-1', ...teil,
  };
}

describe('K15 Formelschutz', () => {
  it.each(['=SUMME(A1)', '+43 664', '-10 % Rabatt', '@home Möbel', "'Zitat"])('schützt %s mit einem Apostroph', (text) => {
    expect(schuetzeText(text)).toBe(`'${text}`);
  });

  it('lässt harmlosen Text und Nicht-Text unverändert', () => {
    expect(schuetzeText('Billa')).toBe('Billa');
    expect(schuetzeText('')).toBe('');
    expect(schuetzeZeile({ a: 5, b: true, c: '=1', d: null })).toEqual({ a: 5, b: true, c: "'=1", d: null });
  });

  it('s15: Text kommt nach Schutz und Rücklesen unverändert zurück', () => {
    const t = new TestTabellen();
    const zeile = schuetzeZeile(eintragZuZeile(beispielEintrag()));
    t.haengeAn('Einträge', [zeile]);
    expect(t.daten.get('Einträge')![0]!.haendler).toBe("'@home Möbel");
    const gelesen = zeileZuEintrag(liesBlatt(t, 'Einträge')[0]!);
    expect(gelesen.haendler).toBe('@home Möbel');
    expect(gelesen.notiz).toBe('-10 % Rabatt');
    expect(gelesen).toEqual(beispielEintrag());
  });

  it('entfernt den Apostroph nur vor einem geschützten Zeichen', () => {
    expect(leseZelle("'=1", 'notiz')).toBe('=1');
    expect(leseZelle("'Zitat", 'notiz')).toBe("'Zitat");
    expect(leseZelle("''Zitat", 'notiz')).toBe("'Zitat");
  });
});

describe('K15 Normalisierung beim Lesen', () => {
  it('wandelt ein Date-Objekt in einer Datumsspalte in den Kalendertag in Wien', () => {
    // 23:30 UTC am 16.12. ist in Wien schon der 17.12.
    expect(leseZelle(new Date('2026-12-16T23:30:00Z'), 'datum')).toBe('2026-12-17');
    const t = new TestTabellen({ 'Einträge': [eintragZuZeile(beispielEintrag())] });
    t.daten.get('Einträge')![0]!.datum = new Date('2026-11-11T23:00:00Z');
    expect(liesBlatt(t, 'Einträge')[0]!.datum).toBe('2026-11-12');
  });

  it('wandelt ein Date in einer Zeitpunkt-Spalte in ISO-Text ohne Millisekunden', () => {
    expect(leseZelle(new Date('2026-12-17T09:12:33.456Z'), 'geaendert_am')).toBe('2026-12-17T09:12:33Z');
    expect(leseZelle(new Date('2026-11-30T23:30:00Z'), 'ab_monat')).toBe('2026-12');
  });

  it('liest Cent-Spalten ganzzahlig und wirft bei Kommazahlen mit Zeilennummer', () => {
    expect(leseZelle(2345, 'betrag_cent')).toBe(2345);
    expect(leseZelle('2345', 'betrag_cent')).toBe(2345);
    expect(leseZelle(2345.0000000001, 'betrag_cent')).toBe(2345);
    const t = new TestTabellen({ 'Einträge': [eintragZuZeile(beispielEintrag()), eintragZuZeile(beispielEintrag({ id: 'x' }))] });
    t.daten.get('Einträge')![1]!.betrag_cent = 23.45;
    let fehler: unknown;
    try {
      liesBlatt(t, 'Einträge');
    } catch (f) {
      fehler = f;
    }
    expect(fehler).toBeInstanceOf(AktionsFehler);
    expect((fehler as AktionsFehler).code).toBe('SERVER');
    expect((fehler as AktionsFehler).message).toMatch(/Zeile 2/);
    expect((fehler as AktionsFehler).message).toMatch(/betrag_cent/);
  });

  it('liest Wahrheitswerte aus TRUE/FALSE und leeren Zellen', () => {
    expect(leseZelle(true, 'geloescht')).toBe(true);
    expect(leseZelle('TRUE', 'geloescht')).toBe(true);
    expect(leseZelle('', 'geloescht')).toBe(false);
    expect(leseZelle(false, 'aktiv')).toBe(false);
  });

  it('s29: leere Zahlungsart wird als konto gelesen', () => {
    expect(leseZelle('', 'zahlungsart_id')).toBe('konto');
    expect(leseZelle(null, 'zahlungsart_id')).toBe('konto');
  });

  it('macht Zahlen in Textspalten zu Text', () => {
    expect(leseZelle(5, 'wert')).toBe('5');
    expect(leseZelle(null, 'haendler')).toBe('');
  });

  it('kennt die Art jeder Spalte', () => {
    expect(spaltenArt('betrag_cent')).toBe('zahl');
    expect(spaltenArt('teil_a')).toBe('zahl');
    expect(spaltenArt('geloescht')).toBe('wahr');
    expect(spaltenArt('id')).toBe('text');
    expect(spaltenArt('datum')).toBe('text');
  });
});

describe('K16 rev', () => {
  it('beginnt bei 0 und steigt je Aufruf um genau 1', () => {
    const t = new TestTabellen();
    expect(aktuelleRev(t)).toBe(0);
    expect(naechsteRev(t)).toBe(1);
    expect(naechsteRev(t)).toBe(2);
    expect(aktuelleRev(t)).toBe(2);
    expect(t.daten.get('Meta')!.filter((z) => z.schluessel === 'rev')).toHaveLength(1);
  });

  it('liest einen vorhandenen Zähler, auch als Text', () => {
    const t = new TestTabellen({ Meta: [{ schluessel: 'schema_version', wert: '1' }, { schluessel: 'rev', wert: '412' }] });
    expect(naechsteRev(t)).toBe(413);
    expect(t.daten.get('Meta')![1]!.wert).toBe(413);
  });
});

describe('Startwerte', () => {
  it('legt Kategorien, Zahlungsarten, Startfilter, Prüfstand, Einstellungen und Meta an', () => {
    const t = new TestTabellen();
    ergaenzeStartwerte(t, '2026-12-17T09:00:00Z');
    const kat = liesBlatt(t, 'Kategorien');
    expect(kat.map((k) => k.id)).toEqual(START_KATEGORIEN.map((k) => k.id));
    expect(kat[0]).toMatchObject({ name: 'Lebensmittel', symbol: 'korb', reihenfolge: 1, aktiv: true, rev: 1 });
    expect(liesBlatt(t, 'Zahlungsarten').map((z) => z.id)).toEqual(START_ZAHLUNGSARTEN.map((z) => z.id));
    const filter = liesBlatt(t, 'Filter');
    expect(filter.map((f) => f.id)).toEqual(['f-monat', 'f-lebensmittel-jahr', 'f-pluxee-jahr']);
    expect(JSON.parse(String(filter[2]!.definition)).zahlungsarten).toEqual(['pluxee']);
    expect(START_FILTER).toHaveLength(3);
    expect(liesBlatt(t, 'Prüfstand').map((p) => p.person)).toEqual(['A', 'B']);
    const einst = liesBlatt(t, 'Einstellungen');
    expect(Object.fromEntries(einst.map((e) => [e.schluessel, e.wert]))).toEqual(EINSTELLUNGEN_STANDARD);
    const meta = Object.fromEntries(liesBlatt(t, 'Meta').map((m) => [m.schluessel, m.wert]));
    expect(meta).toMatchObject({ schema_version: '1', rev: '1', wiederkehrend_lauf: '' });
  });

  it('ist wiederholbar und überschreibt nichts', () => {
    const t = new TestTabellen();
    ergaenzeStartwerte(t, '2026-12-17T09:00:00Z');
    t.daten.get('Kategorien')![0]!.name = 'Essen';
    t.daten.get('Einstellungen')![0]!.wert = 'an';
    const vorher = structuredClone([...t.daten.entries()]);
    ergaenzeStartwerte(t, '2026-12-18T09:00:00Z');
    expect([...t.daten.entries()]).toEqual(vorher);
  });

  it('ergänzt eine fehlende Einstellung', () => {
    const t = new TestTabellen();
    ergaenzeStartwerte(t, '2026-12-17T09:00:00Z');
    t.daten.set('Einstellungen', t.daten.get('Einstellungen')!.filter((z) => z.schluessel !== 'avatar_B'));
    ergaenzeStartwerte(t, '2026-12-18T09:00:00Z');
    expect(liesBlatt(t, 'Einstellungen').find((z) => z.schluessel === 'avatar_B')?.wert).toBe('initialen');
    expect(aktuelleRev(t)).toBe(2);
  });

  it('eintragZuZeile füllt genau die Spalten des Blatts', () => {
    expect(Object.keys(eintragZuZeile(beispielEintrag())).sort()).toEqual([...SPALTEN['Einträge']].sort());
  });
});
