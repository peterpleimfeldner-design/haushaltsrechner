/** IndexedDB: Speicher, Bestand, TU4 (Schreibversuch im Vorführmodus wird verweigert). */
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loescheDatenbank, oeffneDb, SPEICHER, type LokaleDb } from '../../src/daten/db';
import { quellenArt } from '../../src/daten/sperre';

let db: LokaleDb;
let nr = 0;
let name: string;

beforeEach(async () => {
  name = `db-${++nr}`;
  db = await oeffneDb(name);
});
afterEach(async () => {
  quellenArt.value = 'echt';
  db.schliesse();
  await loescheDatenbank(name);
});

describe('Speicher', () => {
  it('hat alle Speicher aus Teil 1, 1.10', () => {
    for (const s of ['eintraege', 'kategorien', 'zahlungsarten', 'filter', 'abrechnungen', 'pruefstand', 'wiederkehrend', 'warteschlange', 'beleg_bilder', 'entwurf', 'meta']) {
      expect(SPEICHER).toContain(s);
    }
  });

  it('leerer Bestand ist vollständig (Einstellungen mit Standardwerten)', async () => {
    const b = await db.leseBestand();
    expect(b.eintraege).toEqual([]);
    expect(b.einstellungen.funktion_budget).toBe('aus');
    expect(b.budgets).toEqual([]);
  });

  it('Meta lesen und schreiben', async () => {
    expect(await db.leseMeta('rev')).toBeUndefined();
    await db.schreibeMeta('rev', 12);
    expect(await db.leseMeta('rev')).toBe(12);
  });

  it('ersetzeAlle leert einen Speicher und füllt ihn neu', async () => {
    await db.lege('kategorien', { id: 'a', name: 'A' });
    await db.ersetzeAlle('kategorien', [{ id: 'b', name: 'B' }]);
    expect((await db.alle<{ id: string }>('kategorien')).map((k) => k.id)).toEqual(['b']);
  });
});

describe('TU4 Abschottung im Vorführmodus', () => {
  it('Schreibversuch wird verweigert, Lesen geht', async () => {
    await db.schreibeMeta('rev', 1);
    quellenArt.value = 'vorfuehrung';
    await expect(db.schreibeMeta('rev', 2)).rejects.toThrow(/Vorführ/);
    await expect(db.lege('eintraege', { id: 'x' })).rejects.toThrow(/Vorführ/);
    await expect(db.entferne('meta', 'rev')).rejects.toThrow(/Vorführ/);
    await expect(db.ersetzeAlle('eintraege', [])).rejects.toThrow(/Vorführ/);
    await expect(db.loescheAlles()).rejects.toThrow(/Vorführ/);
    expect(await db.leseMeta('rev')).toBe(1);
  });
});
