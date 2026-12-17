/** K10, K11, K13: Abrechnung abschließen, ausgleichen, zurücknehmen (Teil 1, 1.6). */
import { describe, expect, it } from 'vitest';
import { abrechnungAbschliessen } from '../src/kern/aktionen/abrechnung_abschliessen';
import { abrechnungAusgeglichen } from '../src/kern/aktionen/abrechnung_ausgeglichen';
import { abrechnungZuruecknehmen } from '../src/kern/aktionen/abrechnung_zuruecknehmen';
import { eintragZeile, fehlerVon, kontext, rev, schnappschuss, umgebungMitStart } from './hilfen-2b';

/** Drei offene Einträge bis 30.11., einer danach, ein gelöschter und ein schon abgerechneter. */
function umgebung() {
  return umgebungMitStart({
    'Einträge': [
      eintragZeile('e1', '2026-11-03', 4000, 'A'),
      eintragZeile('e2', '2026-11-10', 1000, 'B'),
      eintragZeile('e3', '2026-11-30', 2000, 'A'),
      eintragZeile('e4', '2026-12-01', 6000, 'A'),
      eintragZeile('e5', '2026-11-05', 8000, 'A', { geloescht: true }),
      eintragZeile('e6', '2026-10-05', 500, 'B', { abrechnung_id: 'alt' }),
    ],
  });
}

// Saldo: A zahlt 4000 + 2000 → +2000 + 1000; B zahlt 1000 → −500. Summe 7000, Saldo 2500.
const ERWARTET = { anzahl: 3, summe_cent: 7000, saldo_cent: 2500 };

function abschliessen(u: ReturnType<typeof umgebung>, op_id = 'op-1', erwartet = ERWARTET, id = 'abr-1', bis_datum = '2026-11-30') {
  return abrechnungAbschliessen(kontext(u, 'abrechnung_abschliessen', 'B'), { op_id, id, bis_datum, erwartet });
}

function abrechnungIds(u: ReturnType<typeof umgebung>): Record<string, unknown> {
  return Object.fromEntries(u.tabellen.lies('Einträge').map((z) => [z.id, z.abrechnung_id]));
}

describe('K10 abrechnung_abschliessen', () => {
  it('Erfolg: schreibt die Abrechnung und setzt abrechnung_id in allen enthaltenen Einträgen', () => {
    const u = umgebung();
    const vorher = rev(u);
    const antwort = abschliessen(u);
    expect(antwort.rev).toBe(vorher + 1);
    expect(antwort.abrechnung).toEqual({
      id: 'abr-1', von_datum: '2026-11-03', bis_datum: '2026-11-30', anzahl: 3, summe_cent: 7000,
      bezahlt_a_cent: 6000, bezahlt_b_cent: 1000, anteil_a_cent: 3500, anteil_b_cent: 3500, saldo_cent: 2500,
      abgeschlossen_von: 'B', abgeschlossen_am: '2026-12-01T08:00:00Z', ausgeglichen_am: '', status: 'abgeschlossen', rev: vorher + 1,
    });
    expect(abrechnungIds(u)).toEqual({ e1: 'abr-1', e2: 'abr-1', e3: 'abr-1', e4: '', e5: '', e6: 'alt' });
    // Geänderte Einträge bekommen die neue rev, damit `sync` sie liefert.
    const zeilen = u.tabellen.lies('Einträge');
    expect(zeilen.filter((z) => z.abrechnung_id === 'abr-1').every((z) => z.rev === vorher + 1)).toBe(true);
    expect(zeilen.find((z) => z.id === 'e4')!.rev).toBe(1);
    const blatt = u.tabellen.lies('Abrechnungen');
    expect(blatt).toHaveLength(1);
    expect(blatt[0]!.letzte_op_id).toBe('op-1');
  });

  it('ABWEICHUNG schreibt nichts und nennt die Zahlen des Servers', () => {
    const u = umgebung();
    const vorher = schnappschuss(u);
    const f = fehlerVon(() => abschliessen(u, 'op-1', { anzahl: 3, summe_cent: 7000, saldo_cent: 2400 }));
    expect(f.code).toBe('ABWEICHUNG');
    expect(f.details).toEqual({ anzahl: 3, summe_cent: 7000, saldo_cent: 2500 });
    expect(schnappschuss(u)).toBe(vorher);
  });

  it('Wiederholung mit gleicher op_id liefert dieselbe Antwort und schreibt nicht erneut', () => {
    const u = umgebung();
    const erste = abschliessen(u);
    const schreibvorgaenge = u.tabellen.schreibvorgaenge;
    const zweite = abschliessen(u);
    expect(zweite).toEqual(erste);
    expect(u.tabellen.schreibvorgaenge).toBe(schreibvorgaenge);
    expect(u.tabellen.lies('Abrechnungen')).toHaveLength(1);
  });

  it('Wiederholung wirkt auch, wenn der Zwischenspeicher leer ist (über letzte_op_id)', () => {
    const u = umgebung();
    const erste = abschliessen(u);
    u.uhr.vorwaerts(7 * 3600 * 1000);
    expect(abschliessen(u)).toEqual(erste);
    expect(u.tabellen.lies('Abrechnungen')).toHaveLength(1);
  });

  it('leere Menge → UNGUELTIG, nichts geschrieben', () => {
    const u = umgebung();
    const vorher = schnappschuss(u);
    const f = fehlerVon(() => abschliessen(u, 'op-1', { anzahl: 0, summe_cent: 0, saldo_cent: 0 }, 'abr-1', '2026-10-31'));
    expect(f.code).toBe('UNGUELTIG');
    expect(schnappschuss(u)).toBe(vorher);
  });

  it('ungültiges Datum und vorhandene ID → UNGUELTIG', () => {
    const u = umgebung();
    expect(fehlerVon(() => abschliessen(u, 'op-1', ERWARTET, 'abr-1', '2026-11-31')).code).toBe('UNGUELTIG');
    abschliessen(u);
    u.tabellen.lies('Einträge');
    expect(fehlerVon(() => abschliessen(u, 'op-2', ERWARTET, 'abr-1', '2026-12-31')).code).toBe('UNGUELTIG');
  });
});

describe('abrechnung_ausgeglichen', () => {
  it('setzt und leert ausgeglichen_am, wiederholbar', () => {
    const u = umgebung();
    abschliessen(u);
    const k = kontext(u, 'abrechnung_ausgeglichen');
    const a = abrechnungAusgeglichen(k, { op_id: 'op-2', id: 'abr-1', ausgeglichen_am: '2026-12-02' });
    expect(a.abrechnung.ausgeglichen_am).toBe('2026-12-02');
    expect(a.abrechnung.rev).toBe(a.rev);
    const n = u.tabellen.schreibvorgaenge;
    expect(abrechnungAusgeglichen(k, { op_id: 'op-2', id: 'abr-1', ausgeglichen_am: '2026-12-02' })).toEqual(a);
    expect(u.tabellen.schreibvorgaenge).toBe(n);
    const b = abrechnungAusgeglichen(k, { op_id: 'op-3', id: 'abr-1', ausgeglichen_am: '' });
    expect(b.abrechnung.ausgeglichen_am).toBe('');
    expect(u.tabellen.lies('Abrechnungen')[0]!.ausgeglichen_am).toBe('');
  });

  it('unbekannte ID → NICHT_GEFUNDEN, ungültiges Datum → UNGUELTIG', () => {
    const u = umgebung();
    abschliessen(u);
    const k = kontext(u, 'abrechnung_ausgeglichen');
    expect(fehlerVon(() => abrechnungAusgeglichen(k, { op_id: 'x', id: 'gibt-es-nicht', ausgeglichen_am: '2026-12-02' })).code).toBe('NICHT_GEFUNDEN');
    expect(fehlerVon(() => abrechnungAusgeglichen(k, { op_id: 'y', id: 'abr-1', ausgeglichen_am: '2.12.2026' })).code).toBe('UNGUELTIG');
  });
});

describe('K11 abrechnung_zuruecknehmen', () => {
  function zwei() {
    const u = umgebung();
    abschliessen(u, 'op-1', { anzahl: 2, summe_cent: 5000, saldo_cent: 1500 }, 'abr-1', '2026-11-10');
    abschliessen(u, 'op-2', { anzahl: 2, summe_cent: 8000, saldo_cent: 4000 }, 'abr-2', '2026-12-01');
    return u;
  }

  it('nimmt die jüngste zurück: leert abrechnung_id ihrer Einträge, Status zurueckgenommen', () => {
    const u = zwei();
    const vorher = rev(u);
    const a = abrechnungZuruecknehmen(kontext(u, 'abrechnung_zuruecknehmen'), { op_id: 'op-3', id: 'abr-2' });
    expect(a.rev).toBe(vorher + 1);
    expect(a.abrechnung.status).toBe('zurueckgenommen');
    expect(abrechnungIds(u)).toEqual({ e1: 'abr-1', e2: 'abr-1', e3: '', e4: '', e5: '', e6: 'alt' });
    const e3 = u.tabellen.lies('Einträge').find((z) => z.id === 'e3')!;
    expect(e3.rev).toBe(vorher + 1);
    // Wiederholung
    const n = u.tabellen.schreibvorgaenge;
    expect(abrechnungZuruecknehmen(kontext(u, 'abrechnung_zuruecknehmen'), { op_id: 'op-3', id: 'abr-2' })).toEqual(a);
    expect(u.tabellen.schreibvorgaenge).toBe(n);
  });

  it('nicht die jüngste → UNGUELTIG, nichts geschrieben', () => {
    const u = zwei();
    const vorher = schnappschuss(u);
    expect(fehlerVon(() => abrechnungZuruecknehmen(kontext(u, 'abrechnung_zuruecknehmen'), { op_id: 'op-3', id: 'abr-1' })).code).toBe('UNGUELTIG');
    expect(schnappschuss(u)).toBe(vorher);
  });

  it('nach dem Zurücknehmen der jüngsten ist die vorige wieder die jüngste', () => {
    const u = zwei();
    abrechnungZuruecknehmen(kontext(u, 'abrechnung_zuruecknehmen'), { op_id: 'op-3', id: 'abr-2' });
    const a = abrechnungZuruecknehmen(kontext(u, 'abrechnung_zuruecknehmen'), { op_id: 'op-4', id: 'abr-1' });
    expect(a.abrechnung.status).toBe('zurueckgenommen');
    expect(abrechnungIds(u)).toEqual({ e1: '', e2: '', e3: '', e4: '', e5: '', e6: 'alt' });
  });

  it('ausgeglichene → UNGUELTIG, nichts geschrieben', () => {
    const u = zwei();
    abrechnungAusgeglichen(kontext(u, 'abrechnung_ausgeglichen'), { op_id: 'op-3', id: 'abr-2', ausgeglichen_am: '2026-12-01' });
    const vorher = schnappschuss(u);
    expect(fehlerVon(() => abrechnungZuruecknehmen(kontext(u, 'abrechnung_zuruecknehmen'), { op_id: 'op-4', id: 'abr-2' })).code).toBe('UNGUELTIG');
    expect(schnappschuss(u)).toBe(vorher);
  });

  it('unbekannte ID → NICHT_GEFUNDEN', () => {
    const u = zwei();
    expect(fehlerVon(() => abrechnungZuruecknehmen(kontext(u, 'abrechnung_zuruecknehmen'), { op_id: 'op-3', id: 'nein' })).code).toBe('NICHT_GEFUNDEN');
  });
});

describe('K13 Sperre nicht bekommen → BELEGT, nichts geschrieben', () => {
  it.each([
    ['abschliessen', (u: ReturnType<typeof umgebung>) => abschliessen(u)],
    ['ausgeglichen', (u: ReturnType<typeof umgebung>) => abrechnungAusgeglichen(kontext(u, 'abrechnung_ausgeglichen'), { op_id: 'o', id: 'abr-1', ausgeglichen_am: '' })],
    ['zuruecknehmen', (u: ReturnType<typeof umgebung>) => abrechnungZuruecknehmen(kontext(u, 'abrechnung_zuruecknehmen'), { op_id: 'o', id: 'abr-1' })],
  ])('%s', (_name, aufruf) => {
    const u = umgebung();
    u.sperre.belegt = true;
    const vorher = schnappschuss(u);
    expect(fehlerVon(() => aufruf(u)).code).toBe('BELEGT');
    expect(schnappschuss(u)).toBe(vorher);
  });
});
