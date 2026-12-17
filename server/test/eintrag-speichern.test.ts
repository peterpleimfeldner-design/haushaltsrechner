/** K4, K5, K19: `eintrag_speichern` (Teil 1, 1.6). */
import { describe, expect, it } from 'vitest';
import { eintragSpeichern } from '../src/kern/aktionen/eintrag_speichern';
import { aktuelleRev } from '../src/kern/tabellenzugriff';
import { eingabe, eintragsZeilen, erwarteFehler, kontext, neueId, umgebungMitStart } from './eintraege-hilfe';

function speichere(u: ReturnType<typeof umgebungMitStart>, e = eingabe(), basis: number | null = null, person: 'A' | 'B' = 'A', op_id = neueId('op')) {
  return eintragSpeichern(kontext(u, person), { op_id, basis_version: basis, eintrag: e });
}

/** Setzt `abrechnung_id` direkt im Blatt (wie nach `abrechnung_abschliessen`). */
function rechneAb(u: ReturnType<typeof umgebungMitStart>, id: string): void {
  const zeilen = u.tabellen.daten.get('Einträge')!;
  zeilen.find((z) => z.id === id)!.abrechnung_id = 'abr-1';
}

describe('K4 eintrag_speichern', () => {
  it('legt einen neuen Eintrag an: Version 1, rev, Protokollfelder, unter der Sperre', () => {
    const u = umgebungMitStart();
    const revVorher = aktuelleRev(u.tabellen);
    const e = eingabe({ betrag_cent: 1001, bezahlt_von: 'B' });
    const antwort = speichere(u, e, null, 'B');
    expect(antwort.rev).toBe(revVorher + 1);
    expect(antwort.eintrag).toMatchObject({
      id: e.id, betrag_cent: 1001, version: 1, rev: revVorher + 1, erfasst_von: 'B', geaendert_von: 'B',
      erfasst_am: '2026-12-01T08:00:00Z', geaendert_am: '2026-12-01T08:00:00Z', abrechnung_id: '', geloescht: false,
      wiederkehrend_id: '', korrektur_zu: '',
    });
    expect(antwort.eintrag).not.toHaveProperty('letzte_op_id');
    expect(eintragsZeilen(u)).toHaveLength(1);
    expect(u.sperre.aufrufe).toBe(1);
    expect(aktuelleRev(u.tabellen)).toBe(revVorher + 1);
  });

  it('dieselbe Anfrage zweimal ergibt eine Zeile und dieselbe Antwort', () => {
    const u = umgebungMitStart();
    const e = eingabe();
    const erste = speichere(u, e, null, 'A', 'op-gleich');
    const schreibVorher = u.tabellen.schreibvorgaenge;
    const zweite = speichere(u, e, null, 'A', 'op-gleich');
    expect(zweite).toEqual(erste);
    expect(eintragsZeilen(u)).toHaveLength(1);
    expect(u.tabellen.schreibvorgaenge).toBe(schreibVorher);
  });

  it('Anlage mit anderer op_id, aber vorhandener ID ergibt KONFLIKT', () => {
    const u = umgebungMitStart();
    const e = eingabe();
    speichere(u, e);
    const f = erwarteFehler(() => speichere(u, e), 'KONFLIKT');
    expect(f.details?.aktuell).toMatchObject({ id: e.id, version: 1 });
  });

  it('Ändern mit richtiger basis_version erhöht die Version', () => {
    const u = umgebungMitStart();
    const e = eingabe();
    speichere(u, e);
    const antwort = speichere(u, { ...e, betrag_cent: 999, haendler: 'Spar' }, 1, 'B');
    expect(antwort.eintrag).toMatchObject({ version: 2, betrag_cent: 999, haendler: 'Spar', erfasst_von: 'A', geaendert_von: 'B' });
    expect(eintragsZeilen(u)).toHaveLength(1);
    expect(eintragsZeilen(u)[0]!.betrag_cent).toBe(999);
  });

  it('Ändern mit falscher basis_version ergibt KONFLIKT mit dem Stand des Servers, nichts geschrieben', () => {
    const u = umgebungMitStart();
    const e = eingabe();
    speichere(u, e);
    speichere(u, { ...e, notiz: 'zweite' }, 1);
    const vorher = u.tabellen.schreibvorgaenge;
    const f = erwarteFehler(() => speichere(u, { ...e, notiz: 'dritte' }, 1), 'KONFLIKT');
    expect(f.details?.aktuell).toMatchObject({ id: e.id, version: 2, notiz: 'zweite' });
    expect(u.tabellen.schreibvorgaenge).toBe(vorher);
  });

  it('ungültige Eingabe ergibt UNGUELTIG mit Feldern, nichts geschrieben', () => {
    const u = umgebungMitStart();
    const f = erwarteFehler(() => speichere(u, eingabe({ betrag_cent: 0, kategorie_id: 'gibtsnicht' })), 'UNGUELTIG');
    expect(f.details?.felder).toEqual(
      expect.arrayContaining([
        { feld: 'betrag_cent', grund: 'kein_betrag' },
        { feld: 'kategorie_id', grund: 'unbekannt' },
      ]),
    );
    expect(eintragsZeilen(u)).toHaveLength(0);
  });

  it('beim Anlegen ist eine abgeschaltete Kategorie nicht erlaubt, beim Ändern schon', () => {
    const u = umgebungMitStart();
    const e = eingabe({ kategorie_id: 'garten' });
    speichere(u, e);
    const kat = u.tabellen.daten.get('Kategorien')!;
    kat.find((k) => k.id === 'garten')!.aktiv = false;
    erwarteFehler(() => speichere(u, eingabe({ kategorie_id: 'garten' })), 'UNGUELTIG');
    expect(speichere(u, { ...e, notiz: 'geht' }, 1).eintrag.version).toBe(2);
  });

  it('fehlende oder kaputte Eingabe ergibt UNGUELTIG statt SERVER', () => {
    const u = umgebungMitStart();
    erwarteFehler(() => eintragSpeichern(kontext(u), { op_id: 'x', basis_version: null } as never), 'UNGUELTIG');
    erwarteFehler(() => speichere(u, eingabe({ id: '' })), 'UNGUELTIG');
    erwarteFehler(() => speichere(u, eingabe({ quelle: 'erfunden' as never })), 'UNGUELTIG');
  });

  it('Anteile rechnet der Server; Werte vom Client werden nicht gelesen', () => {
    const u = umgebungMitStart();
    const e = { ...eingabe({ betrag_cent: 1000, teil_a: 1, teil_b: 2, bezahlt_von: 'A' }), anteil_a_cent: 1, anteil_b_cent: 999 };
    const antwort = speichere(u, e);
    expect(antwort.eintrag.anteil_a_cent).toBe(334);
    expect(antwort.eintrag.anteil_b_cent).toBe(666);
    expect(eintragsZeilen(u)[0]).toMatchObject({ anteil_a_cent: 334, anteil_b_cent: 666 });
  });

  it('moegliche_duplikate: gleicher Betrag ±7 Tage, nicht gelöscht, nicht der Eintrag selbst', () => {
    const u = umgebungMitStart();
    const a = eingabe({ datum: '2026-11-20', betrag_cent: 4711 });
    const b = eingabe({ datum: '2026-11-10', betrag_cent: 4711 });
    const c = eingabe({ datum: '2026-11-25', betrag_cent: 4712 });
    speichere(u, a);
    speichere(u, b);
    speichere(u, c);
    const neu = eingabe({ datum: '2026-11-26', betrag_cent: 4711 });
    expect(speichere(u, neu).moegliche_duplikate).toEqual([a.id]);
    expect(speichere(u, eingabe({ betrag_cent: 1 })).moegliche_duplikate).toEqual([]);
  });
});

describe('K5 abgerechnete Einträge', () => {
  it('Kategorie, Händler, Notiz dürfen sich ändern', () => {
    const u = umgebungMitStart();
    const e = eingabe();
    speichere(u, e);
    rechneAb(u, e.id);
    const antwort = speichere(u, { ...e, kategorie_id: 'haushalt', haendler: 'Hofer', notiz: 'neu' }, 1);
    expect(antwort.eintrag).toMatchObject({ kategorie_id: 'haushalt', haendler: 'Hofer', notiz: 'neu', abrechnung_id: 'abr-1', version: 2 });
  });

  it('Betrag, Datum, Zahler oder Teilung ändern ergibt GESPERRT', () => {
    const u = umgebungMitStart();
    const e = eingabe();
    speichere(u, e);
    rechneAb(u, e.id);
    erwarteFehler(() => speichere(u, { ...e, betrag_cent: 2346 }, 1), 'GESPERRT');
    erwarteFehler(() => speichere(u, { ...e, datum: '2026-11-27' }, 1), 'GESPERRT');
    erwarteFehler(() => speichere(u, { ...e, bezahlt_von: 'B' }, 1), 'GESPERRT');
    erwarteFehler(() => speichere(u, { ...e, teil_a: 2 }, 1), 'GESPERRT');
    expect(eintragsZeilen(u)[0]!.version).toBe(1);
  });
});

describe('K19 Zahlungsart und Anlass am Eintrag', () => {
  it('Speichern ohne zahlungsart_id setzt konto', () => {
    const u = umgebungMitStart();
    const e = eingabe();
    delete e.zahlungsart_id;
    expect(speichere(u, e).eintrag.zahlungsart_id).toBe('konto');
    expect(eintragsZeilen(u)[0]!.zahlungsart_id).toBe('konto');
  });

  it('leere Zahlungsart zählt wie fehlende', () => {
    const u = umgebungMitStart();
    expect(speichere(u, eingabe({ zahlungsart_id: '' })).eintrag.zahlungsart_id).toBe('konto');
  });

  it('unbekannte Zahlungsart ergibt UNGUELTIG', () => {
    const u = umgebungMitStart();
    const f = erwarteFehler(() => speichere(u, eingabe({ zahlungsart_id: 'krypto' })), 'UNGUELTIG');
    expect(f.details?.felder).toContainEqual({ feld: 'zahlungsart_id', grund: 'unbekannt' });
  });

  it('an einem abgerechneten Eintrag lässt sich das Foto nachtragen (beleg_datei_id ist kein Geldfeld)', () => {
    const u = umgebungMitStart();
    const e = eingabe({ beleg_datei_id: '' });
    speichere(u, e);
    rechneAb(u, e.id);
    const antwort = speichere(u, { ...e, beleg_datei_id: 'datei-1' }, 1);
    expect(antwort.eintrag).toMatchObject({ beleg_datei_id: 'datei-1', version: 2, abrechnung_id: 'abr-1' });
    expect(antwort.eintrag.anteil_a_cent + antwort.eintrag.anteil_b_cent).toBe(e.betrag_cent);
  });

  it('an einem abgerechneten Eintrag sind Zahlungsart und Anlass änderbar, der Betrag nicht', () => {
    const u = umgebungMitStart();
    const e = eingabe();
    speichere(u, e);
    rechneAb(u, e.id);
    const antwort = speichere(u, { ...e, zahlungsart_id: 'pluxee', anlass: 'Weihnachten' }, 1);
    expect(antwort.eintrag).toMatchObject({ zahlungsart_id: 'pluxee', anlass: 'Weihnachten', version: 2 });
    erwarteFehler(() => speichere(u, { ...e, zahlungsart_id: 'bar', betrag_cent: 1 }, 2), 'GESPERRT');
  });
});
