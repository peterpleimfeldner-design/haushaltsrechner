/**
 * ZU34 `belohnung_speichern` und E41 als Ablauf ohne Browser (zwei Personen gegen dieselbe Umgebung):
 * Wunsch wählen nur durch den Empfänger und nur in `wunsch_fehlt`, fremder Wunsch abgelehnt, `zufall` zieht
 * nur aus ziehbaren Wünschen, leere Liste → `keine_wuensche`, Einlösen nur durch den Empfänger aus `offen`.
 */
import type { WunschEingabe } from '@haushalt/shared/typen';
import { describe, expect, it } from 'vitest';
import { abrechnungAbschliessen } from '../src/kern/aktionen/abrechnung_abschliessen';
import { abzeichenPruefen } from '../src/kern/aktionen/abzeichen_pruefen';
import { belohnungSpeichern } from '../src/kern/aktionen/belohnung_speichern';
import { eintragSpeichern } from '../src/kern/aktionen/eintrag_speichern';
import { sync } from '../src/kern/aktionen/sync';
import { wunschSpeichern } from '../src/kern/aktionen/wunsch_speichern';
import type { TestUmgebung } from './attrappen/index';
import { eintraegeVon, setzeSchalter } from './abzeichen-hilfen';
import { fehlerVon, kontext, schnappschuss, umgebungMitStart } from './hilfen-2b';

let op = 0;
const neueOp = () => `op-${++op}`;

function wunsch(u: TestUmgebung, person: 'A' | 'B', id: string, text: string) {
  const eingabe: WunschEingabe = { id, person, text, geloescht: false };
  return wunschSpeichern(kontext(u, 'wunsch_speichern', person), { op_id: neueOp(), wunsch: eingabe });
}
const waehle = (u: TestUmgebung, person: 'A' | 'B', id: string, wunsch_id: string, op_id = neueOp()) =>
  belohnungSpeichern(kontext(u, 'belohnung_speichern', person), { op_id, id, schritt: 'wunsch', wunsch_id });
const loeseEin = (u: TestUmgebung, person: 'A' | 'B', id: string, op_id = neueOp()) =>
  belohnungSpeichern(kontext(u, 'belohnung_speichern', person), { op_id, id, schritt: 'eingeloest' });

/** A hat 50 Einträge und damit `eintraege_50-A`; beide haben Wünsche. */
function mitAbzeichen(): TestUmgebung {
  const u = umgebungMitStart({ 'Einträge': eintraegeVon('A', 50) });
  wunsch(u, 'A', 'wa1', 'Frühstück ans Bett');
  wunsch(u, 'A', 'wa2', 'Lieblingskuchen');
  wunsch(u, 'A', 'wa3', 'Eine Stunde Ruhe');
  wunsch(u, 'B', 'wb1', 'Kinoabend');
  abzeichenPruefen(kontext(u, 'abzeichen_pruefen', 'A'), { op_id: neueOp() });
  return u;
}

describe('ZU34 belohnung_speichern', () => {
  it('der Empfänger wählt einen eigenen Wunsch: Text wird kopiert, Status offen', () => {
    const u = mitAbzeichen();
    const r = waehle(u, 'A', 'eintraege_50-A', 'wa1');
    expect(r.abzeichen).toMatchObject({ id: 'eintraege_50-A', wunsch_text: 'Frühstück ans Bett', status: 'offen', geaendert_von: 'A' });
    expect(r.abzeichen.rev).toBe(r.rev);
  });

  it('nur der Empfänger darf wählen; nichts geschrieben', () => {
    const u = mitAbzeichen();
    const vorher = schnappschuss(u);
    const f = fehlerVon(() => waehle(u, 'B', 'eintraege_50-A', 'wa1'));
    expect(f.code).toBe('UNGUELTIG');
    expect(f.details?.felder).toEqual([{ feld: 'id', grund: 'nicht_empfaenger' }]);
    expect(schnappschuss(u)).toBe(vorher);
  });

  it('fremder oder gelöschter Wunsch wird abgelehnt', () => {
    const u = mitAbzeichen();
    expect(fehlerVon(() => waehle(u, 'A', 'eintraege_50-A', 'wb1')).details?.felder).toEqual([{ feld: 'wunsch_id', grund: 'unbekannt' }]);
    wunschSpeichern(kontext(u, 'wunsch_speichern', 'A'), { op_id: neueOp(), wunsch: { id: 'wa3', person: 'A', text: 'Eine Stunde Ruhe', geloescht: true } });
    expect(fehlerVon(() => waehle(u, 'A', 'eintraege_50-A', 'wa3')).details?.felder).toEqual([{ feld: 'wunsch_id', grund: 'unbekannt' }]);
  });

  it('wählen nur im Status wunsch_fehlt', () => {
    const u = mitAbzeichen();
    waehle(u, 'A', 'eintraege_50-A', 'wa1');
    expect(fehlerVon(() => waehle(u, 'A', 'eintraege_50-A', 'wa2')).details?.felder).toEqual([{ feld: 'schritt', grund: 'status' }]);
  });

  it('zufall zieht nur aus ziehbaren Wünschen (Zufall über die Attrappe festgelegt)', () => {
    const u = umgebungMitStart({
      'Einträge': [...eintraegeVon('A', 50), ...eintraegeVon('A', 1, { beleg_datei_id: 'd1', erfasst_am: '2026-11-20T08:00:00Z' }, 'F')],
    });
    wunsch(u, 'A', 'wa1', 'Frühstück ans Bett');
    wunsch(u, 'A', 'wa2', 'Lieblingskuchen');
    abzeichenPruefen(kontext(u, 'abzeichen_pruefen', 'A'), { op_id: neueOp() });
    waehle(u, 'A', 'erstes_foto-A', 'wa1');
    // Offen steckt „Frühstück ans Bett“; ziehbar ist nur noch „Lieblingskuchen“ (Index 0 von 1).
    u.krypto.legeZufallFest([0]);
    expect(waehle(u, 'A', 'eintraege_50-A', 'zufall').abzeichen.wunsch_text).toBe('Lieblingskuchen');
  });

  it('zufall mit leerer Liste → UNGUELTIG mit Grund keine_wuensche', () => {
    const u = umgebungMitStart({ 'Einträge': eintraegeVon('B', 50) });
    abzeichenPruefen(kontext(u, 'abzeichen_pruefen', 'B'), { op_id: neueOp() });
    const f = fehlerVon(() => waehle(u, 'B', 'eintraege_50-B', 'zufall'));
    expect(f.code).toBe('UNGUELTIG');
    expect(f.details?.felder).toEqual([{ feld: 'wunsch_id', grund: 'keine_wuensche' }]);
  });

  it('einlösen nur durch den Empfänger und nur aus offen', () => {
    const u = mitAbzeichen();
    expect(fehlerVon(() => loeseEin(u, 'A', 'eintraege_50-A')).details?.felder).toEqual([{ feld: 'schritt', grund: 'status' }]);
    waehle(u, 'A', 'eintraege_50-A', 'wa1');
    expect(fehlerVon(() => loeseEin(u, 'B', 'eintraege_50-A')).details?.felder).toEqual([{ feld: 'id', grund: 'nicht_empfaenger' }]);
    expect(loeseEin(u, 'A', 'eintraege_50-A').abzeichen).toMatchObject({ status: 'eingeloest', eingeloest_am: '2026-12-01' });
    expect(fehlerVon(() => loeseEin(u, 'A', 'eintraege_50-A')).details?.felder).toEqual([{ feld: 'schritt', grund: 'status' }]);
  });

  it('Wiederholung mit gleicher op_id liefert dieselbe Antwort ohne zu schreiben', () => {
    const u = mitAbzeichen();
    const r = waehle(u, 'A', 'eintraege_50-A', 'wa1', 'op-fest');
    const vorher = schnappschuss(u);
    expect(waehle(u, 'A', 'eintraege_50-A', 'wa1', 'op-fest')).toEqual(r);
    expect(schnappschuss(u)).toBe(vorher);
  });

  it('unbekanntes Abzeichen → NICHT_GEFUNDEN; Status ohne und ausgeschaltete Belohnungen → UNGUELTIG', () => {
    const u = mitAbzeichen();
    expect(fehlerVon(() => waehle(u, 'A', 'serie_6-A', 'wa1')).code).toBe('NICHT_GEFUNDEN');
    setzeSchalter(u, 'funktion_belohnungen', 'aus');
    expect(fehlerVon(() => waehle(u, 'A', 'eintraege_50-A', 'wa1')).details?.felder).toEqual([{ feld: 'schritt', grund: 'aus' }]);
  });

  it('ungültige Form → UNGUELTIG', () => {
    const u = mitAbzeichen();
    const f = fehlerVon(() => belohnungSpeichern(kontext(u, 'belohnung_speichern', 'A'), { op_id: 'x', id: '', schritt: 'tanzen' } as never));
    expect(f.details?.felder).toEqual([
      { feld: 'id', grund: 'fehlt' },
      { feld: 'schritt', grund: 'ungueltig' },
    ]);
  });
});

describe('E41 Abzeichen und Aufmerksamkeit (Ablauf ohne Browser)', () => {
  it('50. Beleg → Wunsch wählen → B sieht ihn → nur A löst ein → Team-Ziel beim Abschluss, eine Aufmerksamkeit in jede Richtung', () => {
    const u = umgebungMitStart({ 'Einträge': eintraegeVon('A', 49) });
    wunsch(u, 'A', 'wa1', 'Frühstück ans Bett');
    wunsch(u, 'B', 'wb1', 'Kinoabend');

    // Noch keins: Die App ruft vergeblich auf.
    expect(abzeichenPruefen(kontext(u, 'abzeichen_pruefen', 'A'), { op_id: neueOp() }).neu).toEqual([]);

    // A trägt den 50. Beleg ein.
    eintragSpeichern(kontext(u, 'eintrag_speichern', 'A'), {
      op_id: neueOp(), basis_version: null,
      eintrag: {
        id: 'e50', datum: '2026-11-30', betrag_cent: 2345, haendler: 'Billa', kategorie_id: 'lebensmittel', bezahlt_von: 'A', teil_art: 'V',
        teil_a: 1, teil_b: 1, anlass: '', notiz: '', beleg_datei_id: '', quelle: 'hand', kein_duplikat: true,
      },
    });
    const neu = abzeichenPruefen(kontext(u, 'abzeichen_pruefen', 'A'), { op_id: neueOp() }).neu;
    expect(neu.map((z) => z.id)).toEqual(['eintraege_50-A']);

    // A wählt einen Wunsch; B sieht ihn über sync.
    waehle(u, 'A', 'eintraege_50-A', 'wa1');
    const beiB = sync(kontext(u, 'sync', 'B'), { seit_rev: 0 }).abzeichen.find((z) => z.id === 'eintraege_50-A')!;
    expect(beiB).toMatchObject({ empfaenger: 'A', wunsch_text: 'Frühstück ans Bett', status: 'offen' });

    // Nur A kann einlösen.
    expect(fehlerVon(() => loeseEin(u, 'B', 'eintraege_50-A')).code).toBe('UNGUELTIG');
    expect(loeseEin(u, 'A', 'eintraege_50-A').abzeichen.status).toBe('eingeloest');

    // Abschluss → Team-Ziel mit zwei Zeilen, eine in jede Richtung.
    const s = sync(kontext(u, 'sync', 'B'), { seit_rev: 0 });
    const offen = s.eintraege.filter((e) => e.abrechnung_id === '' && !e.geloescht);
    const summe = offen.reduce((x, e) => x + e.betrag_cent, 0);
    const saldo = offen.reduce((x, e) => x + (e.bezahlt_von === 'A' ? e.betrag_cent : 0) - e.anteil_a_cent, 0);
    abrechnungAbschliessen(kontext(u, 'abrechnung_abschliessen', 'B'), {
      op_id: neueOp(), id: 'AB-E41', bis_datum: '2026-11-30', erwartet: { anzahl: offen.length, summe_cent: summe, saldo_cent: saldo },
    } as never);
    const team = abzeichenPruefen(kontext(u, 'abzeichen_pruefen', 'B'), { op_id: neueOp() }).neu;
    expect(team.map((z) => `${z.id}:${z.status}`)).toEqual(['erster_abschluss-A:wunsch_fehlt', 'erster_abschluss-B:wunsch_fehlt']);
    expect(waehle(u, 'B', 'erster_abschluss-B', 'wb1').abzeichen.wunsch_text).toBe('Kinoabend');
    expect(waehle(u, 'A', 'erster_abschluss-A', 'zufall').abzeichen.wunsch_text).toBe('Frühstück ans Bett');
  });
});
