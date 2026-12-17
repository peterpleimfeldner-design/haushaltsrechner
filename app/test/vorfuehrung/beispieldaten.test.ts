/** TU2: Beispieldaten der Vorführung (Teil 4; Teil 3, 3.11). */
import { berechneAbrechnung } from '@haushalt/shared/abrechnung';
import { plusTage } from '@haushalt/shared/datum';
import { moeglicheDoppelte, findeDuplikate } from '@haushalt/shared/duplikat';
import { pruefeGespeichertenFilter, pruefeEintrag } from '@haushalt/shared/validierung';
import { schnellvorlagen } from '@haushalt/shared/vorschlaege';
import { describe, expect, it } from 'vitest';
import {
  ANZAHL_BEISPIEL_EINTRAEGE,
  BEISPIELBON,
  PRUEF_BETRAG_CENT,
  beispielBestand,
} from '../../src/vorfuehrung/beispieldaten';

const TAGE = ['2026-12-17', '2026-12-01', '2027-01-31', '2026-03-04', '2028-02-29'];
const NAMEN = { A: 'Max', B: 'Anna' };

describe('TU2 Beispieldaten', () => {
  it('feste Anzahl, unabhängig vom Datum', () => {
    expect(ANZAHL_BEISPIEL_EINTRAEGE).toBe(60);
    for (const heute of TAGE) {
      expect(beispielBestand(heute, { namen: NAMEN, person: 'A' }).eintraege).toHaveLength(60);
    }
  });

  it('gleiche Daten bei gleichem Datum', () => {
    const a = beispielBestand('2026-12-17', { namen: NAMEN, person: 'A' });
    const b = beispielBestand('2026-12-17', { namen: NAMEN, person: 'A' });
    expect(b).toEqual(a);
    expect(b.eintraege).not.toBe(a.eintraege);
  });

  it('alle Einträge bestehen pruefeEintrag und haben stimmige Anteile', () => {
    for (const heute of TAGE) {
      const b = beispielBestand(heute, { namen: NAMEN, person: 'B' });
      for (const e of b.eintraege) {
        expect(pruefeEintrag(e, b.kategorien, b.zahlungsarten, heute, { neu: true }), `${heute} ${e.id}`).toEqual([]);
        expect(e.anteil_a_cent + e.anteil_b_cent).toBe(e.betrag_cent);
        expect(e.datum <= heute).toBe(true);
        expect(e.datum >= plusTage(heute, -100)).toBe(true);
      }
      expect(new Set(b.eintraege.map((e) => e.id)).size).toBe(60);
    }
  });

  it('enthält Pluxee, Bar, einen Anlass, eine wiederkehrende Stromrechnung und die Startlisten', () => {
    const b = beispielBestand('2026-12-17', { namen: NAMEN, person: 'A' });
    expect(b.eintraege.some((e) => e.zahlungsart_id === 'pluxee')).toBe(true);
    expect(b.eintraege.some((e) => e.zahlungsart_id === 'bar')).toBe(true);
    const mitAnlass = b.eintraege.filter((e) => e.anlass !== '');
    expect(mitAnlass.length).toBeGreaterThanOrEqual(3);
    expect(b.anlaesse).toHaveLength(1);
    expect(mitAnlass.every((e) => e.anlass === b.anlaesse[0]!.name)).toBe(true);
    expect(b.wiederkehrend).toHaveLength(1);
    expect(b.wiederkehrend[0]!.kategorie_id).toBe('strom');
    const strom = b.eintraege.filter((e) => e.quelle === 'wiederkehrend');
    expect(strom).toHaveLength(3);
    expect(strom.every((e) => e.id === `w-${b.wiederkehrend[0]!.id}-${e.datum}`)).toBe(true);
    expect(b.kategorien.some((k) => k.id === 'sonstiges')).toBe(true);
    expect(b.zahlungsarten.map((z) => z.id)).toEqual(['konto', 'bar', 'pluxee']);
    expect(b.filter.map((f) => f.id)).toContain('f-lebensmittel-jahr');
    for (const f of b.filter) expect(pruefeGespeichertenFilter(f)).toEqual([]);
    expect(b.pruefstand.map((p) => p.person)).toEqual(['A', 'B']);
    expect(b.namen).toEqual(NAMEN);
  });

  it('enthält eine frühere Abrechnung, deren Zahlen zu den abgerechneten Einträgen passen', () => {
    for (const heute of TAGE) {
      const b = beispielBestand(heute, { namen: NAMEN, person: 'A' });
      expect(b.abrechnungen).toHaveLength(1);
      const abr = b.abrechnungen[0]!;
      expect(abr.status).toBe('abgeschlossen');
      const drin = b.eintraege.filter((e) => e.abrechnung_id === abr.id);
      expect(drin.length).toBe(abr.anzahl);
      expect(drin.length).toBeGreaterThan(10);
      const zahlen = berechneAbrechnung(
        drin.map((e) => ({ ...e, abrechnung_id: '' })),
        abr.bis_datum,
      );
      expect(zahlen.summe_cent).toBe(abr.summe_cent);
      expect(zahlen.saldo_cent).toBe(abr.saldo_cent);
      expect(zahlen.von_datum).toBe(abr.von_datum);
      // Alles bis zum Stichtag ist abgerechnet, danach ist alles offen.
      for (const e of b.eintraege) expect(e.abrechnung_id !== '').toBe(e.datum <= abr.bis_datum);
      // Es bleibt ein offener Zeitraum zum Abrechnen.
      expect(b.eintraege.filter((e) => e.abrechnung_id === '').length).toBeGreaterThan(5);
    }
  });

  it('das Duplikat-Gegenstück zum Beispielbon: gleicher Betrag, vor zwei Tagen, von der anderen Person', () => {
    for (const person of ['A', 'B'] as const) {
      const heute = '2026-12-17';
      const b = beispielBestand(heute, { namen: NAMEN, person });
      const treffer = findeDuplikate({ id: 'neu', datum: heute, betrag_cent: BEISPIELBON.betrag_cent }, b.eintraege);
      expect(treffer).toHaveLength(1);
      expect(treffer[0]!.datum).toBe(plusTage(heute, -2));
      expect(treffer[0]!.haendler).toBe(BEISPIELBON.haendler);
      expect(treffer[0]!.erfasst_von).toBe(person === 'A' ? 'B' : 'A');
    }
  });

  it('ohne Bon gibt es keine Doppelten in den Beispieldaten', () => {
    for (const heute of TAGE) expect(moeglicheDoppelte(beispielBestand(heute, { namen: NAMEN, person: 'A' }).eintraege)).toEqual([]);
  });

  it('der Betrag für den Schritt „Schon erfasst?“ steht genau einmal offen im Buch', () => {
    const b = beispielBestand('2026-12-17', { namen: NAMEN, person: 'A' });
    const treffer = b.eintraege.filter((e) => e.betrag_cent === PRUEF_BETRAG_CENT);
    expect(PRUEF_BETRAG_CENT).toBe(6437);
    expect(treffer).toHaveLength(1);
    expect(treffer[0]!.abrechnung_id).toBe('');
  });

  it('mindestens eine Schnellvorlage für jede Person', () => {
    for (const person of ['A', 'B'] as const) {
      const heute = '2026-12-17';
      const b = beispielBestand(heute, { namen: NAMEN, person });
      expect(schnellvorlagen(b.eintraege, person, heute, b).length).toBeGreaterThanOrEqual(1);
    }
    const b = beispielBestand('2026-12-17', { namen: NAMEN, person: 'A' });
    expect(schnellvorlagen(b.eintraege, 'A', '2026-12-17').map((v) => v.haendler)).toContain('Billa');
  });

  it('die angemeldete Person steht im Bestand', () => {
    expect(beispielBestand('2026-12-17', { namen: NAMEN, person: 'B' }).person).toBe('B');
  });
});
