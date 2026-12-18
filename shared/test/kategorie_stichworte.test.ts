/** Zusatzkategorien und Stichworte (Peter, 18.12.2026), mit den echten Fällen aus „Sonstiges“. */
import { describe, expect, it } from 'vitest';
import {
  erkenneZusatzKategorie,
  fehlendeZusatzKategorien,
  listeMitZusatz,
  stichwortKategorie,
  umbuchVorschlaege,
  ZUSATZ_KATEGORIEN,
} from '../src/kategorie_stichworte';
import type { KategorieEingabe } from '../src/typen';
import { eintrag } from './suchen-hilfe';

const START: KategorieEingabe[] = [
  { id: 'lebensmittel', name: 'Lebensmittel', symbol: 'korb', reihenfolge: 1, aktiv: true },
  { id: 'geschenke', name: 'Geschenke', symbol: 'geschenk', reihenfolge: 2, aktiv: true },
  { id: 'sonstiges', name: 'Sonstiges', symbol: 'punkt', reihenfolge: 3, aktiv: true },
];
const MIT_ZUSATZ = listeMitZusatz(START, ZUSATZ_KATEGORIEN);

describe('erkenneZusatzKategorie', () => {
  it('erkennt Stichworte in Händler und Notiz', () => {
    expect(erkenneZusatzKategorie('Amazon', 'Baum', '2026-12-01')?.kategorie.id).toBe('weihnachten');
    expect(erkenneZusatzKategorie('Amazon Baum', '', '2026-12-01')?.kategorie.id).toBe('weihnachten');
    expect(erkenneZusatzKategorie('Kuba Spende', '', '2026-12-10')?.kategorie.id).toBe('spenden');
    expect(erkenneZusatzKategorie('Fasching', '', '2026-12-07')?.kategorie.id).toBe('freizeit');
    expect(erkenneZusatzKategorie('Ö-Ticket', '', '2026-05-07')?.kategorie.id).toBe('freizeit');
    expect(erkenneZusatzKategorie('Hofer', 'Weihnachtsdeko', '2026-12-07')).toMatchObject({ sicherheit: 'sicher' });
  });

  it('Saison-Händler nur im November und Dezember, und nur „vielleicht“', () => {
    expect(erkenneZusatzKategorie('Action', '', '2026-12-09')).toMatchObject({ sicherheit: 'vielleicht', kategorie: { id: 'weihnachten' } });
    expect(erkenneZusatzKategorie('Tedi', '', '2026-07-09')).toBeNull();
  });

  it('kurze Stichworte nur als ganzes Wort', () => {
    expect(erkenneZusatzKategorie('Ballett Schuhe', '', '2026-05-01')).toBeNull();
    expect(erkenneZusatzKategorie('Feuerwehr', 'Ball', '2026-02-01')?.kategorie.id).toBe('freizeit');
    expect(erkenneZusatzKategorie('Billa', '', '2026-12-01')).toBeNull();
  });
});

describe('Kategorienliste', () => {
  it('neue Kategorien kommen vor „Sonstiges“', () => {
    expect(MIT_ZUSATZ.map((k) => k.id)).toEqual(['lebensmittel', 'geschenke', 'weihnachten', 'spenden', 'freizeit', 'sonstiges']);
    expect(MIT_ZUSATZ.map((k) => k.reihenfolge)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('erkennt schon vorhandene Kategorien auch am Namen', () => {
    expect(fehlendeZusatzKategorien(MIT_ZUSATZ)).toEqual([]);
    const eigene = [...START, { id: 'x1', name: 'spenden', symbol: 'punkt', reihenfolge: 9, aktiv: true }];
    expect(fehlendeZusatzKategorien(eigene).map((k) => k.id)).toEqual(['weihnachten', 'freizeit']);
    expect(stichwortKategorie('Caritas', '', '2026-12-01', eigene)).toBe('x1');
  });

  it('ohne passende Kategorie kein Vorschlag beim Erfassen', () => {
    expect(stichwortKategorie('Kuba Spende', '', '2026-12-01', START)).toBeNull();
  });
});

describe('umbuchVorschlaege', () => {
  it('nur Einträge aus „Sonstiges“, Geschenke bleiben', () => {
    const v = umbuchVorschlaege([
      eintrag({ haendler: 'Amazon', notiz: 'Baum', kategorie_id: 'sonstiges', datum: '2026-12-01' }),
      eintrag({ haendler: 'Kuba Spende', kategorie_id: 'sonstiges', datum: '2026-12-10' }),
      eintrag({ haendler: 'Action', kategorie_id: 'sonstiges', datum: '2026-12-09' }),
      eintrag({ haendler: 'Ö-Ticket', kategorie_id: 'geschenke', datum: '2026-12-07' }),
      eintrag({ haendler: 'Amazon', kategorie_id: 'sonstiges', datum: '2026-12-18' }),
    ]);
    expect(v.map((x) => [x.eintrag.haendler, x.kategorie.id, x.sicherheit])).toEqual([
      ['Kuba Spende', 'spenden', 'sicher'],
      ['Action', 'weihnachten', 'vielleicht'],
      ['Amazon', 'weihnachten', 'sicher'],
    ]);
  });
});
