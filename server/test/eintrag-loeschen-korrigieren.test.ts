/** K6, K7, K20 (Storno): `eintrag_loeschen` und `eintrag_korrigieren` (Teil 1, 1.6). */
import { describe, expect, it } from 'vitest';
import { eintragKorrigieren } from '../src/kern/aktionen/eintrag_korrigieren';
import { eintragLoeschen } from '../src/kern/aktionen/eintrag_loeschen';
import { eintragSpeichern } from '../src/kern/aktionen/eintrag_speichern';
import { aktuelleRev } from '../src/kern/tabellenzugriff';
import { eingabe, eintragsZeilen, erwarteFehler, kontext, neueId, umgebungMitStart } from './eintraege-hilfe';

type U = ReturnType<typeof umgebungMitStart>;

function lege(u: U, teil: Parameters<typeof eingabe>[0] = {}) {
  const e = eingabe(teil);
  eintragSpeichern(kontext(u), { op_id: neueId('op'), basis_version: null, eintrag: e });
  return e;
}

function rechneAb(u: U, id: string): void {
  u.tabellen.daten.get('Einträge')!.find((z) => z.id === id)!.abrechnung_id = 'abr-1';
}

function loesche(u: U, id: string, basis: number, geloescht = true, op_id = neueId('op')) {
  return eintragLoeschen(kontext(u, 'B'), { op_id, id, basis_version: basis, geloescht });
}

describe('K6 eintrag_loeschen', () => {
  it('Löschen setzt nur die Markierung, erhöht Version und rev', () => {
    const u = umgebungMitStart();
    const e = lege(u);
    const rev = aktuelleRev(u.tabellen);
    const antwort = loesche(u, e.id, 1);
    expect(antwort.rev).toBe(rev + 1);
    expect(antwort.eintrag).toMatchObject({ id: e.id, geloescht: true, version: 2, rev: rev + 1, geaendert_von: 'B' });
    expect(eintragsZeilen(u)).toHaveLength(1);
    expect(eintragsZeilen(u)[0]!.geloescht).toBe(true);
  });

  it('Wiederherstellen nimmt die Markierung zurück', () => {
    const u = umgebungMitStart();
    const e = lege(u);
    loesche(u, e.id, 1);
    const antwort = loesche(u, e.id, 2, false);
    expect(antwort.eintrag).toMatchObject({ geloescht: false, version: 3 });
  });

  it('Wiederholung mit gleicher op_id schreibt nicht erneut', () => {
    const u = umgebungMitStart();
    const e = lege(u);
    const erste = loesche(u, e.id, 1, true, 'op-x');
    const vorher = u.tabellen.schreibvorgaenge;
    expect(loesche(u, e.id, 1, true, 'op-x')).toEqual(erste);
    expect(u.tabellen.schreibvorgaenge).toBe(vorher);
  });

  it('abgerechnet ergibt GESPERRT', () => {
    const u = umgebungMitStart();
    const e = lege(u);
    rechneAb(u, e.id);
    erwarteFehler(() => loesche(u, e.id, 1), 'GESPERRT');
    expect(eintragsZeilen(u)[0]!.geloescht).toBe(false);
  });

  it('falsche Version ergibt KONFLIKT, unbekannte ID NICHT_GEFUNDEN', () => {
    const u = umgebungMitStart();
    const e = lege(u);
    expect(erwarteFehler(() => loesche(u, e.id, 5), 'KONFLIKT').details?.aktuell).toMatchObject({ id: e.id });
    erwarteFehler(() => loesche(u, 'gibts-nicht', 1), 'NICHT_GEFUNDEN');
  });
});

function korrigiere(u: U, original_id: string, neu: ReturnType<typeof eingabe> | null, op_id = neueId('op'), storno_id = neueId('s')) {
  return eintragKorrigieren(kontext(u, 'B'), { op_id, original_id, storno_id, neu });
}

describe('K7 eintrag_korrigieren', () => {
  it('Storno und Neu in einem Schritt mit einer rev; Original bleibt unverändert', () => {
    const u = umgebungMitStart({ uhr: '2026-12-17T09:00:00Z' });
    const o = lege(u, { betrag_cent: 1000, teil_a: 1, teil_b: 2 });
    rechneAb(u, o.id);
    const originalZeile = { ...eintragsZeilen(u)[0]! };
    const rev = aktuelleRev(u.tabellen);
    const neu = eingabe({ betrag_cent: 1200, datum: '2026-11-28', quelle: 'hand', kein_duplikat: false });
    const antwort = korrigiere(u, o.id, neu);
    expect(antwort.rev).toBe(rev + 1);
    expect(antwort.storno).toMatchObject({
      betrag_cent: -1000, anteil_a_cent: -334, anteil_b_cent: -666, datum: '2026-12-17', quelle: 'korrektur',
      korrektur_zu: o.id, kein_duplikat: true, abrechnung_id: '', geloescht: false, version: 1, rev: rev + 1,
      haendler: o.haendler, kategorie_id: o.kategorie_id, bezahlt_von: 'A', teil_a: 1, teil_b: 2, erfasst_von: 'B',
    });
    expect(antwort.neu).toMatchObject({
      id: neu.id, betrag_cent: 1200, quelle: 'korrektur', korrektur_zu: o.id, kein_duplikat: true, version: 1, rev: rev + 1,
    });
    expect(eintragsZeilen(u)).toHaveLength(3);
    expect(eintragsZeilen(u)[0]).toEqual(originalZeile);
    expect(u.sperre.aufrufe).toBeGreaterThanOrEqual(1);
  });

  it('nur stornieren (neu = null)', () => {
    const u = umgebungMitStart();
    const o = lege(u);
    rechneAb(u, o.id);
    const antwort = korrigiere(u, o.id, null);
    expect(antwort.neu).toBeNull();
    expect(antwort.storno.betrag_cent).toBe(-o.betrag_cent);
    expect(eintragsZeilen(u)).toHaveLength(2);
  });

  it('Wiederholung mit gleicher op_id liefert dieselbe Antwort ohne Schreiben', () => {
    const u = umgebungMitStart();
    const o = lege(u);
    rechneAb(u, o.id);
    const neu = eingabe({ betrag_cent: 3000 });
    const erste = korrigiere(u, o.id, neu, 'op-k', 'storno-k');
    const vorher = u.tabellen.schreibvorgaenge;
    expect(korrigiere(u, o.id, neu, 'op-k', 'storno-k')).toEqual(erste);
    expect(u.tabellen.schreibvorgaenge).toBe(vorher);
    expect(eintragsZeilen(u)).toHaveLength(3);
  });

  it('zweiter Storno wird abgelehnt', () => {
    const u = umgebungMitStart();
    const o = lege(u);
    rechneAb(u, o.id);
    korrigiere(u, o.id, null);
    const f = erwarteFehler(() => korrigiere(u, o.id, null), 'UNGUELTIG');
    expect(f.details?.felder).toContainEqual({ feld: 'original_id', grund: 'schon_storniert' });
    expect(eintragsZeilen(u)).toHaveLength(2);
  });

  it('nicht abgerechnetes Original ergibt UNGUELTIG, unbekanntes NICHT_GEFUNDEN', () => {
    const u = umgebungMitStart();
    const o = lege(u);
    const f = erwarteFehler(() => korrigiere(u, o.id, null), 'UNGUELTIG');
    expect(f.details?.felder).toContainEqual({ feld: 'original_id', grund: 'nicht_abgerechnet' });
    erwarteFehler(() => korrigiere(u, 'gibts-nicht', null), 'NICHT_GEFUNDEN');
  });

  it('ungültiger neuer Eintrag ergibt UNGUELTIG, kein Storno geschrieben', () => {
    const u = umgebungMitStart();
    const o = lege(u);
    rechneAb(u, o.id);
    erwarteFehler(() => korrigiere(u, o.id, eingabe({ betrag_cent: 0 })), 'UNGUELTIG');
    expect(eintragsZeilen(u)).toHaveLength(1);
  });

  it('vorhandene storno_id oder neue ID ergibt KONFLIKT', () => {
    const u = umgebungMitStart();
    const o = lege(u);
    const anderer = lege(u);
    rechneAb(u, o.id);
    erwarteFehler(() => korrigiere(u, o.id, null, neueId('op'), anderer.id), 'KONFLIKT');
    erwarteFehler(() => korrigiere(u, o.id, eingabe({ id: anderer.id })), 'KONFLIKT');
    expect(eintragsZeilen(u)).toHaveLength(2);
  });
});

describe('K20 Storno übernimmt Zahlungsart und Anlass', () => {
  it('Kopie des Originals einschließlich zahlungsart_id und anlass', () => {
    const u = umgebungMitStart();
    const o = lege(u, { zahlungsart_id: 'pluxee', anlass: 'Urlaub Kroatien 2026' });
    rechneAb(u, o.id);
    const antwort = korrigiere(u, o.id, null);
    expect(antwort.storno).toMatchObject({ zahlungsart_id: 'pluxee', anlass: 'Urlaub Kroatien 2026' });
  });
});
