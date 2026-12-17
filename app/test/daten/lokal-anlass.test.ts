/** `anlass_speichern` offline (lokal) wie der Server: Feldname, Vergleich über `normalisiere`, Version und Rev. */
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Eintrag } from '@haushalt/shared/typen';
import { loescheDatenbank, oeffneDb, type LokaleDb } from '../../src/daten/db';
import { wendeLokalAn, type LokalKontext } from '../../src/daten/lokal';
import { beispielEintrag, testUuid } from './quelle.vertrag';

let db: LokaleDb;
let k: LokalKontext;
const name = `anlass-${Math.random().toString(36).slice(2)}`;

beforeEach(async () => {
  db = await oeffneDb(name);
  await db.schreibeMeta('rev', 7);
  k = { db, heute: '2026-12-17', jetztIso: '2026-12-17T20:00:00.000Z', person: 'A' };
});
afterEach(async () => {
  db.schliesse();
  await loescheDatenbank(name);
});

function eintrag(id: string, anlass: string): Eintrag {
  const e = beispielEintrag('2026-08-01', { id, anlass });
  return { ...e, version: 3, rev: 5, geloescht: false, anteil_a_cent: 0, anteil_b_cent: 0, abrechnung_id: '', erfasst_von: 'B', erfasst_am: '', geaendert_von: 'B', geaendert_am: '' } as unknown as Eintrag;
}

describe('anlass_speichern lokal', () => {
  it('benennt Einträge um wie der Server (normalisiere, version und rev steigen, geaenderte_eintraege)', async () => {
    await db.legeAlle('eintraege', [eintrag('e1', 'Urlaub Kärnten'), eintrag('e2', 'urlaub  kärnten'), eintrag('e3', 'Anderes')]);
    const r = await wendeLokalAn(
      'anlass_speichern',
      {
        op_id: testUuid(),
        alter_name: 'Urlaub Kärnten',
        anlass: { id: 'a1', name: 'Urlaub Kärnten 2026', von_datum: '', bis_datum: '', vorschlagen: true, abgeschlossen: false, geloescht: false },
      },
      k,
    );
    expect(r.ergebnis.ok).toBe(true);
    if (!r.ergebnis.ok) return;
    expect(r.ergebnis.daten.geaenderte_eintraege).toBe(2);
    expect('geaendert_eintraege' in r.ergebnis.daten).toBe(false);
    const e1 = await db.hole<Eintrag>('eintraege', 'e1');
    const e2 = await db.hole<Eintrag>('eintraege', 'e2');
    const e3 = await db.hole<Eintrag>('eintraege', 'e3');
    expect(e1?.anlass).toBe('Urlaub Kärnten 2026');
    expect(e2?.anlass).toBe('Urlaub Kärnten 2026');
    expect(e1?.version).toBe(4);
    expect(e1?.rev).toBeGreaterThan(7);
    expect(e3?.anlass).toBe('Anderes');
    expect(e3?.version).toBe(3);
  });
});
