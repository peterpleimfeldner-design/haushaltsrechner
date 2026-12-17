/** Warteschlange: W1, W2, W3, W5, W6, W7. */
import 'fake-indexeddb/auto';
import type { Ergebnis } from '@haushalt/shared/api';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loescheDatenbank, oeffneDb, type LokaleDb } from '../../src/daten/db';
import { abstandFuer, Warteschlange, type RufeFn } from '../../src/daten/warteschlange';

let name: string;
let db: LokaleDb;
let zeit: number;
let antworten: ((aktion: string, daten: unknown) => Ergebnis<unknown>)[];
let gesendet: { aktion: string; daten: Record<string, unknown> }[];
let erfolge: unknown[];

const rufe: RufeFn = async (aktion, daten) => {
  gesendet.push({ aktion, daten: daten as Record<string, unknown> });
  const naechste = antworten.shift();
  return (naechste ? naechste(aktion, daten) : { ok: true, daten: { rev: 1 } }) as never;
};

function baue(): Warteschlange {
  return new Warteschlange({
    db,
    rufe,
    jetzt: () => zeit,
    beiErfolg: async (_a, antwort) => {
      erfolge.push(antwort);
    },
  });
}

let nr = 0;
beforeEach(async () => {
  name = `ws-${++nr}`;
  db = await oeffneDb(name);
  zeit = Date.parse('2026-12-17T10:00:00Z');
  antworten = [];
  gesendet = [];
  erfolge = [];
});

afterEach(async () => {
  db.schliesse();
  await loescheDatenbank(name);
});

const speichern = (id: string, betrag: number, basis: number | null = null) => ({
  op_id: `op-${id}-${betrag}`,
  basis_version: basis,
  eintrag: { id, betrag_cent: betrag },
});

describe('W1 Reihenfolge', () => {
  it('sendet in der Reihenfolge des Einreihens, eine nach der anderen', async () => {
    const ws = baue();
    await ws.lade();
    await ws.reiheEin('eintrag_speichern', speichern('a', 1), 'eintrag:a');
    zeit += 1;
    await ws.reiheEin('eintrag_speichern', speichern('b', 2), 'eintrag:b');
    zeit += 1;
    await ws.reiheEin('kategorien_speichern', { op_id: 'op-k', kategorien: [] }, 'kategorien');
    await ws.sende();
    expect(gesendet.map((g) => g.aktion)).toEqual(['eintrag_speichern', 'eintrag_speichern', 'kategorien_speichern']);
    expect(gesendet.map((g) => g.daten['op_id'])).toEqual(['op-a-1', 'op-b-2', 'op-k']);
    expect(ws.wartende.value).toEqual([]);
    expect(erfolge).toHaveLength(3);
  });

  it('gleiche Zeit: Reihenfolge bleibt die des Einreihens', async () => {
    const ws = baue();
    await ws.lade();
    for (const id of ['c', 'a', 'b']) await ws.reiheEin('eintrag_speichern', speichern(id, 1), `eintrag:${id}`);
    await ws.sende();
    expect(gesendet.map((g) => (g.daten['eintrag'] as { id: string }).id)).toEqual(['c', 'a', 'b']);
  });
});

describe('W2 Zusammenfassen', () => {
  it('zweimal Ändern desselben Eintrags offline → eine Aktion, basis_version der alten bleibt', async () => {
    const ws = baue();
    await ws.lade();
    await ws.reiheEin('eintrag_speichern', speichern('a', 100, 3), 'eintrag:a');
    await ws.reiheEin('eintrag_speichern', speichern('a', 200, 4), 'eintrag:a');
    expect(ws.wartende.value).toHaveLength(1);
    const w = ws.wartende.value[0]!;
    expect((w.daten as { basis_version: number }).basis_version).toBe(3);
    expect((w.daten as { eintrag: { betrag_cent: number } }).eintrag.betrag_cent).toBe(200);
  });

  it('nach einem gescheiterten Versuch wird nicht mehr zusammengefasst: die alte Aktion bleibt, die neue folgt (Review R1)', async () => {
    // Der Server kann die erste Aktion schon ausgeführt haben (Antwort verloren). Zusammenfassen mit neuer op_id
    // ergäbe dann einen Konflikt mit der eigenen Änderung.
    const ws = baue();
    await ws.lade();
    antworten.push(() => ({ ok: false, code: 'NETZ' }));
    await ws.reiheEin('eintrag_speichern', speichern('a', 100, 3), 'eintrag:a');
    await ws.sende();
    await ws.reiheEin('eintrag_speichern', speichern('a', 200, 4), 'eintrag:a');
    await ws.reiheEin('eintrag_speichern', speichern('a', 300, 5), 'eintrag:a');
    expect(ws.wartende.value.map((w) => w.op_id)).toEqual(['op-a-100', 'op-a-300']);
    expect(ws.wartende.value.map((w) => (w.daten as { basis_version: number }).basis_version)).toEqual([3, 4]);
    zeit += 120_000;
    await ws.sende();
    expect(gesendet.map((g) => g.daten['op_id'])).toEqual(['op-a-100', 'op-a-100', 'op-a-300']);
    expect(ws.wartende.value).toEqual([]);
  });

  it('nach einem Neustart mitten im Senden gilt die Aktion als schon unterwegs gewesen', async () => {
    const ws = baue();
    await ws.lade();
    const w = await ws.reiheEin('eintrag_speichern', speichern('a', 100, 3), 'eintrag:a');
    await db.lege('warteschlange', { ...w, zustand: 'laeuft' });
    const neu = baue();
    await neu.lade();
    await neu.reiheEin('eintrag_speichern', speichern('a', 200, 4), 'eintrag:a');
    expect(neu.wartende.value.map((x) => x.op_id)).toEqual(['op-a-100', 'op-a-200']);
  });

  it('verschiedene Aktionen zum selben Bezug werden nicht zusammengefasst', async () => {
    const ws = baue();
    await ws.lade();
    await ws.reiheEin('eintrag_speichern', speichern('a', 100), 'eintrag:a');
    await ws.reiheEin('eintrag_loeschen', { op_id: 'op-l', id: 'a', basis_version: 1, geloescht: true }, 'eintrag:a');
    expect(ws.wartende.value).toHaveLength(2);
  });

  it('Listen (Kategorien) werden je ID vereinigt, die neuere gewinnt', async () => {
    const ws = baue();
    await ws.lade();
    await ws.reiheEin('kategorien_speichern', { op_id: '1', kategorien: [{ id: 'x', name: 'X' }, { id: 'y', name: 'Y' }] }, 'kategorien');
    await ws.reiheEin('kategorien_speichern', { op_id: '2', kategorien: [{ id: 'y', name: 'Y2' }, { id: 'z', name: 'Z' }] }, 'kategorien');
    const daten = ws.wartende.value[0]!.daten as { kategorien: { id: string; name: string }[] };
    expect(daten.kategorien.map((k) => `${k.id}=${k.name}`)).toEqual(['x=X', 'y=Y2', 'z=Z']);
  });
});

describe('W3 Netzfehler', () => {
  it('bleibt liegen, der Abstand wächst (2 s, 5 s, 15 s, 60 s)', async () => {
    expect([1, 2, 3, 4, 9].map(abstandFuer)).toEqual([2000, 5000, 15000, 60000, 60000]);
    const ws = baue();
    await ws.lade();
    await ws.reiheEin('eintrag_speichern', speichern('a', 1), 'eintrag:a');
    for (const code of ['NETZ', 'SERVER', 'BELEGT'] as const) antworten.push(() => ({ ok: false, code }));
    await ws.sende();
    const w = ws.wartende.value[0]!;
    expect(w).toMatchObject({ zustand: 'wartet', versuche: 1 });
    expect(ws.naechsterVersuch(w.op_id)).toBe(zeit + 2000);
    // vor Ablauf: kein neuer Versuch
    await ws.sende();
    expect(gesendet).toHaveLength(1);
    zeit += 2000;
    await ws.sende();
    expect(ws.naechsterVersuch(w.op_id)).toBe(zeit + 5000);
    zeit += 5000;
    await ws.sende();
    expect(ws.wartende.value[0]!.versuche).toBe(3);
    expect(ws.naechsterVersuch(w.op_id)).toBe(zeit + 15000);
    zeit += 15000;
    await ws.sende();
    expect(ws.wartende.value).toEqual([]);
  });

  it('eine wartende Aktion hält die späteren an (Reihenfolge)', async () => {
    const ws = baue();
    await ws.lade();
    antworten.push(() => ({ ok: false, code: 'NETZ' }));
    await ws.reiheEin('eintrag_speichern', speichern('a', 1), 'eintrag:a');
    await ws.reiheEin('eintrag_speichern', speichern('b', 1), 'eintrag:b');
    await ws.sende();
    expect(gesendet).toHaveLength(1);
    expect(ws.wartende.value).toHaveLength(2);
  });
});

describe('W5 Fehler einer Aktion', () => {
  it('KONFLIKT → Zustand fehler mit Details, die nächste Aktion läuft', async () => {
    const ws = baue();
    await ws.lade();
    antworten.push(() => ({ ok: false, code: 'KONFLIKT', text: 'geändert', details: { aktuell: { id: 'a', version: 5 } } }));
    await ws.reiheEin('eintrag_speichern', speichern('a', 1, 3), 'eintrag:a');
    await ws.reiheEin('eintrag_speichern', speichern('b', 1), 'eintrag:b');
    await ws.sende();
    expect(gesendet).toHaveLength(2);
    expect(ws.wartende.value).toHaveLength(1);
    expect(ws.wartende.value[0]).toMatchObject({ zustand: 'fehler', fehler: { code: 'KONFLIKT', text: 'geändert', details: { aktuell: { version: 5 } } } });
    // eine Aktion im Fehler wird nicht mehr gesendet und nicht zusammengefasst
    await ws.reiheEin('eintrag_speichern', speichern('a', 2, 3), 'eintrag:a');
    expect(ws.wartende.value).toHaveLength(2);
  });

  it('Verwerfen entfernt eine Aktion, Erneut setzt sie auf wartet', async () => {
    const ws = baue();
    await ws.lade();
    antworten.push(() => ({ ok: false, code: 'UNGUELTIG', text: 'x' }));
    const a = await ws.reiheEin('eintrag_speichern', speichern('a', 1), 'eintrag:a');
    await ws.sende();
    await ws.setzeZurueck(a.op_id, speichern('a', 5));
    expect(ws.wartende.value[0]).toMatchObject({ zustand: 'wartet', versuche: 0 });
    expect(ws.wartende.value[0]!.fehler).toBeUndefined();
    await ws.verwerfe(ws.wartende.value[0]!.op_id);
    expect(ws.wartende.value).toEqual([]);
    expect(await db.alle('warteschlange')).toEqual([]);
  });
});

describe('W6 NICHT_ANGEMELDET in der Schlange', () => {
  it('scheitert auch die stille Anmeldung (im Klient), bleibt alles liegen', async () => {
    const ws = baue();
    await ws.lade();
    antworten.push(() => ({ ok: false, code: 'NICHT_ANGEMELDET' }));
    await ws.reiheEin('eintrag_speichern', speichern('a', 1), 'eintrag:a');
    await ws.reiheEin('eintrag_speichern', speichern('b', 1), 'eintrag:b');
    await ws.sende();
    expect(ws.wartende.value.map((w) => w.zustand)).toEqual(['wartet', 'wartet']);
    expect(ws.anmeldungNoetig.value).toBe(true);
    expect(gesendet).toHaveLength(1);
    // nach der Anmeldung geht es weiter
    ws.anmeldungNoetig.value = false;
    await ws.sende();
    expect(ws.wartende.value).toEqual([]);
  });
});

describe('W7 Neustart', () => {
  it('die Warteschlange ist nach einem Neustart noch da, laufende werden wieder wartend', async () => {
    const ws = baue();
    await ws.lade();
    await ws.reiheEin('eintrag_speichern', speichern('a', 1), 'eintrag:a');
    await ws.reiheEin('eintrag_speichern', speichern('b', 1), 'eintrag:b');
    // „abgestürzt“ mitten im Senden
    const roh = await db.alle<{ op_id: string; zustand: string }>('warteschlange');
    await db.lege('warteschlange', { ...roh[0]!, zustand: 'laeuft' });
    db.schliesse();

    db = await oeffneDb(name);
    const neu = baue();
    await neu.lade();
    expect(neu.wartende.value.map((w) => [w.op_id, w.zustand])).toEqual([
      ['op-a-1', 'wartet'],
      ['op-b-1', 'wartet'],
    ]);
    await neu.sende();
    expect(gesendet.map((g) => g.daten['op_id'])).toEqual(['op-a-1', 'op-b-1']);
  });
});
