/** ZU7 `anlass_speichern`: anlegen, doppelter Name, Umbenennen ändert alle Einträge (auch abgerechnete), Löschen lässt sie. */
import type { AnlassEingabe } from '@haushalt/shared/typen';
import { describe, expect, it } from 'vitest';
import { anlassSpeichern } from '../src/kern/aktionen/anlass_speichern';
import { sync } from '../src/kern/aktionen/sync';
import type { TestUmgebung } from './attrappen/index';
import { eintragZeile, fehlerVon, kontext, rev, schnappschuss, umgebungMitStart } from './hilfen-2b';

const KAERNTEN = 'Urlaub Kärnten 2026';

const eingabe = (teil: Partial<AnlassEingabe> = {}): AnlassEingabe => ({
  id: 'an-1', name: KAERNTEN, von_datum: '2026-08-01', bis_datum: '2026-08-15', vorschlagen: true, abgeschlossen: false, geloescht: false, ...teil,
});

const speichere = (u: TestUmgebung, anlass: AnlassEingabe, op_id = 'op-a', alter_name?: string, person: 'A' | 'B' = 'A') =>
  anlassSpeichern(kontext(u, 'anlass_speichern', person), { op_id, anlass, ...(alter_name !== undefined ? { alter_name } : {}) });

/** s26: vier Einträge mit dem Anlass, drei abgerechnet, einer offen; dazu ein fremder. */
function umgebungS26(): TestUmgebung {
  return umgebungMitStart({
    'Einträge': [
      eintragZeile('s26b', '2026-08-05', 7120, 'A', { kategorie_id: 'tanken', anlass: KAERNTEN, abrechnung_id: 'AB1' }),
      eintragZeile('s13', '2026-08-08', 136800, 'B', { kategorie_id: 'urlaub', anlass: KAERNTEN, abrechnung_id: 'AB1' }),
      eintragZeile('s26c', '2026-08-09', 6450, 'B', { kategorie_id: 'restaurant', anlass: 'urlaub  kärnten 2026', abrechnung_id: 'AB1' }),
      eintragZeile('s26d', '2026-08-10', 2330, 'A', { anlass: KAERNTEN }),
      eintragZeile('x1', '2026-08-11', 1000, 'A', { anlass: 'Weihnachten' }),
    ],
  });
}

describe('ZU7 anlass_speichern', () => {
  it('legt an: vollständiger Anlass mit geaendert_von, geaendert_am und rev; Zeile mit letzte_op_id', () => {
    const u = umgebungMitStart();
    const vorher = rev(u);
    const a = speichere(u, eingabe(), 'op-a', undefined, 'B');
    expect(a).toEqual({
      anlass: { ...eingabe(), geaendert_von: 'B', geaendert_am: '2026-12-01T08:00:00Z', rev: vorher + 1 },
      geaenderte_eintraege: 0,
      rev: vorher + 1,
    });
    const zeilen = u.tabellen.lies('Anlässe');
    expect(zeilen).toHaveLength(1);
    expect(zeilen[0]!.letzte_op_id).toBe('op-a');
  });

  it('kürzt Leerzeichen im Namen', () => {
    const u = umgebungMitStart();
    expect(speichere(u, eingabe({ name: '  Urlaub   Kärnten 2026 ' })).anlass.name).toBe(KAERNTEN);
  });

  it('doppelter Name (ohne Groß/Klein, Umlaute) → UNGUELTIG, nichts geschrieben', () => {
    const u = umgebungMitStart();
    speichere(u, eingabe());
    const vorher = schnappschuss(u);
    const f = fehlerVon(() => speichere(u, eingabe({ id: 'an-2', name: 'URLAUB KÄRNTEN 2026' }), 'op-b'));
    expect(f.code).toBe('UNGUELTIG');
    expect(f.details?.felder).toEqual([{ feld: 'name', grund: 'doppelt' }]);
    expect(schnappschuss(u)).toBe(vorher);
  });

  it('derselbe Name ist frei, wenn der alte Anlass gelöscht ist', () => {
    const u = umgebungMitStart();
    speichere(u, eingabe());
    speichere(u, eingabe({ geloescht: true }), 'op-b');
    expect(speichere(u, eingabe({ id: 'an-2' }), 'op-c').anlass.id).toBe('an-2');
  });

  it('prüft Name, Datum, Reihenfolge von Von und Bis und Wahrheitswerte', () => {
    const u = umgebungMitStart();
    const f = fehlerVon(() =>
      speichere(u, { ...eingabe({ name: 'x'.repeat(41), von_datum: '2026-08-20', bis_datum: '2026-08-01' }), vorschlagen: 'ja' as unknown as boolean }),
    );
    expect(f.code).toBe('UNGUELTIG');
    expect(f.details?.felder).toEqual([
      { feld: 'name', grund: 'zu_lang' },
      { feld: 'bis_datum', grund: 'vor_von' },
      { feld: 'vorschlagen', grund: 'wahrheitswert' },
    ]);
    expect(fehlerVon(() => speichere(u, eingabe({ name: '  ' }))).details?.felder).toEqual([{ feld: 'name', grund: 'leer' }]);
    expect(fehlerVon(() => speichere(u, eingabe({ von_datum: '2026-02-30' as never }))).details?.felder).toEqual([{ feld: 'von_datum', grund: 'datum' }]);
  });

  it('ohne Zeitraum gültig', () => {
    const u = umgebungMitStart();
    expect(speichere(u, eingabe({ von_datum: '', bis_datum: '' })).anlass).toMatchObject({ von_datum: '', bis_datum: '' });
  });

  it('Umbenennen ändert alle Einträge mit dem alten Namen, auch abgerechnete, und zählt sie', () => {
    const u = umgebungS26();
    speichere(u, eingabe());
    const vorher = rev(u);
    const a = speichere(u, eingabe({ name: 'Kärnten im August' }), 'op-b', KAERNTEN);
    expect(a.geaenderte_eintraege).toBe(4);
    expect(a.rev).toBe(vorher + 1);
    const zeilen = u.tabellen.lies('Einträge');
    for (const id of ['s26b', 's13', 's26c', 's26d']) {
      const z = zeilen.find((x) => x.id === id)!;
      expect(z.anlass).toBe('Kärnten im August');
      expect(z.version).toBe(2);
      expect(z.rev).toBe(vorher + 1);
    }
    const fremd = zeilen.find((x) => x.id === 'x1')!;
    expect(fremd).toMatchObject({ anlass: 'Weihnachten', version: 1, rev: 1 });
    // Geld bleibt unverändert, Abrechnung bleibt.
    expect(zeilen.find((x) => x.id === 's13')).toMatchObject({ betrag_cent: 136800, abrechnung_id: 'AB1' });
  });

  it('sync liefert die umbenannten Einträge und den Anlass', () => {
    const u = umgebungS26();
    const vorher = rev(u);
    speichere(u, eingabe({ name: 'Kärnten im August' }), 'op-b', KAERNTEN);
    const s = sync(kontext(u, 'sync'), { seit_rev: vorher });
    expect(s.anlaesse.map((a) => a.name)).toEqual(['Kärnten im August']);
    expect(s.eintraege.map((e) => e.id).sort()).toEqual(['s13', 's26b', 's26c', 's26d']);
  });

  it('nur Groß/Klein geändert: alle Einträge bekommen die neue Schreibweise', () => {
    const u = umgebungS26();
    const a = speichere(u, eingabe({ name: 'urlaub kärnten 2026' }), 'op-b', KAERNTEN);
    expect(a.geaenderte_eintraege).toBe(4);
  });

  it('alter_name gleich name ändert keine Einträge', () => {
    const u = umgebungS26();
    expect(speichere(u, eingabe(), 'op-b', KAERNTEN).geaenderte_eintraege).toBe(0);
  });

  it('Löschen markiert den Anlass und lässt die Einträge', () => {
    const u = umgebungS26();
    speichere(u, eingabe());
    const a = speichere(u, eingabe({ geloescht: true }), 'op-b');
    expect(a.anlass.geloescht).toBe(true);
    expect(a.geaenderte_eintraege).toBe(0);
    expect(u.tabellen.lies('Anlässe')).toHaveLength(1);
    expect(u.tabellen.lies('Einträge').filter((z) => z.anlass === KAERNTEN)).toHaveLength(3);
  });

  it('Wiederholung mit derselben op_id schreibt nicht noch einmal', () => {
    const u = umgebungS26();
    const a = speichere(u, eingabe({ name: 'Kärnten im August' }), 'op-b', KAERNTEN);
    const vorher = schnappschuss(u);
    expect(speichere(u, eingabe({ name: 'Kärnten im August' }), 'op-b', KAERNTEN)).toEqual(a);
    expect(schnappschuss(u)).toBe(vorher);
  });

  it('ohne Anlass oder ohne op_id → UNGUELTIG', () => {
    const u = umgebungMitStart();
    expect(fehlerVon(() => anlassSpeichern(kontext(u, 'anlass_speichern'), { op_id: 'x' } as never)).code).toBe('UNGUELTIG');
    expect(fehlerVon(() => anlassSpeichern(kontext(u, 'anlass_speichern'), { anlass: eingabe() } as never)).code).toBe('UNGUELTIG');
  });
});
