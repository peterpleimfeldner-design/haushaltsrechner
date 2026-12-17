/** ZU33 `wunsch_speichern`: eigene Liste ja, fremde Liste → UNGUELTIG, Text zu lang, mehr als 30. */
import type { WunschEingabe } from '@haushalt/shared/typen';
import { describe, expect, it } from 'vitest';
import { wunschSpeichern } from '../src/kern/aktionen/wunsch_speichern';
import type { TestUmgebung } from './attrappen/index';
import { fehlerVon, kontext, rev, schnappschuss, umgebungMitStart } from './hilfen-2b';

const w = (teil: Partial<WunschEingabe> = {}): WunschEingabe => ({ id: 'w-1', person: 'A', text: 'Frühstück ans Bett', geloescht: false, ...teil });
const speichere = (u: TestUmgebung, wunsch: WunschEingabe, op_id = 'op-a', person: 'A' | 'B' = 'A') =>
  wunschSpeichern(kontext(u, 'wunsch_speichern', person), { op_id, wunsch });

describe('ZU33 wunsch_speichern', () => {
  it('legt einen Wunsch auf der eigenen Liste an', () => {
    const u = umgebungMitStart();
    const vorher = rev(u);
    expect(speichere(u, w({ text: '  Ich such   den Film aus ' }))).toEqual({
      wunsch: { id: 'w-1', person: 'A', text: 'Ich such den Film aus', geloescht: false, geaendert_am: '2026-12-01T08:00:00Z', rev: vorher + 1 },
      rev: vorher + 1,
    });
    expect(u.tabellen.lies('Wünsche')[0]!.letzte_op_id).toBe('op-a');
  });

  it('ändert und löscht (Markierung) den eigenen Wunsch', () => {
    const u = umgebungMitStart();
    speichere(u, w());
    expect(speichere(u, w({ text: 'Lieblingsschokolade' }), 'op-b').wunsch.text).toBe('Lieblingsschokolade');
    expect(speichere(u, w({ text: 'Lieblingsschokolade', geloescht: true }), 'op-c').wunsch.geloescht).toBe(true);
    expect(u.tabellen.lies('Wünsche')).toHaveLength(1);
  });

  it('fremde Liste → UNGUELTIG, nichts geschrieben', () => {
    const u = umgebungMitStart();
    const vorher = schnappschuss(u);
    const f = fehlerVon(() => speichere(u, w({ person: 'B' }), 'op-a', 'A'));
    expect(f.code).toBe('UNGUELTIG');
    expect(f.details?.felder).toEqual([{ feld: 'person', grund: 'fremd' }]);
    expect(schnappschuss(u)).toBe(vorher);
  });

  it('einen Wunsch des Partners mit derselben ID überschreiben → UNGUELTIG', () => {
    const u = umgebungMitStart();
    speichere(u, w({ id: 'w-b', person: 'B' }), 'op-a', 'B');
    const f = fehlerVon(() => speichere(u, w({ id: 'w-b', person: 'A' }), 'op-b', 'A'));
    expect(f.details?.felder).toEqual([{ feld: 'id', grund: 'fremd' }]);
  });

  it('Text leer oder länger als 60 Zeichen → UNGUELTIG', () => {
    const u = umgebungMitStart();
    expect(fehlerVon(() => speichere(u, w({ text: '   ' }))).details?.felder).toEqual([{ feld: 'text', grund: 'leer' }]);
    expect(fehlerVon(() => speichere(u, w({ text: 'x'.repeat(61) }))).details?.felder).toEqual([{ feld: 'text', grund: 'zu_lang' }]);
    expect(speichere(u, w({ text: 'x'.repeat(60) })).wunsch.text).toHaveLength(60);
  });

  it('höchstens 30 aktive Wünsche je Person; gelöschte zählen nicht', () => {
    const u = umgebungMitStart();
    for (let i = 0; i < 30; i++) speichere(u, w({ id: `w${i}`, text: `Wunsch ${i}` }), `op${i}`);
    const f = fehlerVon(() => speichere(u, w({ id: 'w30', text: 'Noch einer' }), 'op30'));
    expect(f.details?.felder).toEqual([{ feld: 'wunsch', grund: 'zu_viele' }]);
    // Ändern eines vorhandenen geht weiter, ebenso ein Wunsch der anderen Person.
    expect(speichere(u, w({ id: 'w0', text: 'Anders' }), 'op-x').wunsch.text).toBe('Anders');
    expect(speichere(u, w({ id: 'b1', person: 'B' }), 'op-y', 'B').wunsch.person).toBe('B');
    speichere(u, w({ id: 'w1', text: 'Wunsch 1', geloescht: true }), 'op-z');
    expect(speichere(u, w({ id: 'w30', text: 'Jetzt passt er' }), 'op-31').wunsch.id).toBe('w30');
  });

  it('Wiederholung mit gleicher op_id schreibt nichts', () => {
    const u = umgebungMitStart();
    const r = speichere(u, w());
    const vorher = schnappschuss(u);
    expect(speichere(u, w())).toEqual(r);
    expect(schnappschuss(u)).toBe(vorher);
  });

  it('fehlende Felder → UNGUELTIG', () => {
    const u = umgebungMitStart();
    expect(fehlerVon(() => wunschSpeichern(kontext(u, 'wunsch_speichern'), { op_id: 'x' } as never)).code).toBe('UNGUELTIG');
    const f = fehlerVon(() => speichere(u, { id: '', person: 'A', text: 'a', geloescht: 'nein' as unknown as boolean }));
    expect(f.details?.felder).toEqual([
      { feld: 'id', grund: 'fehlt' },
      { feld: 'geloescht', grund: 'wahrheitswert' },
    ]);
  });
});
