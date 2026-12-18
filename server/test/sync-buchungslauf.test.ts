/** K8, K9, K19 (s29), K20 (Buchungslauf), `wiederkehrend_speichern` (Teil 1, 1.6 und 1.7). */
import { API_VERSION } from '@haushalt/shared/api';
import { EINSTELLUNGEN_STANDARD } from '@haushalt/shared/typen';
import { describe, expect, it } from 'vitest';
import { eintragLoeschen } from '../src/kern/aktionen/eintrag_loeschen';
import { eintragSpeichern } from '../src/kern/aktionen/eintrag_speichern';
import { sync } from '../src/kern/aktionen/sync';
import { wiederkehrendSpeichern } from '../src/kern/aktionen/wiederkehrend_speichern';
import { buchungslauf } from '../src/kern/buchungslauf';
import { verarbeiteAnfrage } from '../src/kern/router';
import { stelleSitzungAus } from '../src/kern/sitzung';
import { aktuelleRev } from '../src/kern/tabellenzugriff';
import { META } from '../src/kern/umgebung';
import { eingabe, eintragsZeilen, erwarteFehler, kontext, neueId, umgebungMitStart, vorlageEingabe } from './eintraege-hilfe';

type U = ReturnType<typeof umgebungMitStart>;

function lege(u: U, teil: Parameters<typeof eingabe>[0] = {}) {
  const e = eingabe(teil);
  eintragSpeichern(kontext(u), { op_id: neueId('op'), basis_version: null, eintrag: e });
  return e;
}

function metaWert(u: U, schluessel: string): unknown {
  return u.tabellen.lies('Meta').find((z) => z.schluessel === schluessel)?.wert;
}

/** Legt eine Vorlage direkt im Blatt an (ohne sofortige Buchung). */
function vorlageImBlatt(u: U, teil: Record<string, unknown> = {}) {
  const v = { ...vorlageEingabe(), naechste_faelligkeit: '2026-09-05', geaendert_von: 'A', geaendert_am: '2026-09-01T00:00:00Z', version: 1, rev: 1, letzte_op_id: '', ...teil };
  u.tabellen.haengeAn('Wiederkehrend', [v as never]);
  return v;
}

describe('K8 sync', () => {
  it('voll bei seit_rev 0: alle Zeilen aller Blätter, Einstellungen vollständig', () => {
    const u = umgebungMitStart();
    const e = lege(u);
    const antwort = sync(kontext(u), { seit_rev: 0 });
    expect(antwort.voll).toBe(true);
    expect(antwort.rev).toBe(aktuelleRev(u.tabellen));
    expect(antwort.eintraege.map((x) => x.id)).toEqual([e.id]);
    expect(antwort.eintraege[0]).not.toHaveProperty('letzte_op_id');
    expect(antwort.kategorien).toHaveLength(11);
    expect(antwort.zahlungsarten.map((z) => z.id)).toEqual(['konto', 'bar', 'pluxee']);
    expect(antwort.filter.map((f) => f.id)).toEqual(['f-monat', 'f-lebensmittel-jahr', 'f-pluxee-jahr']);
    expect(antwort.filter[0]).not.toHaveProperty('letzte_op_id');
    expect(antwort.pruefstand.map((p) => p.person)).toEqual(['A', 'B']);
    expect(antwort.einstellungen).toEqual(EINSTELLUNGEN_STANDARD);
    for (const feld of ['abrechnungen', 'wiederkehrend', 'budgets', 'anlaesse', 'abzeichen', 'wuensche', 'neu_gebucht'] as const) {
      expect(antwort[feld]).toEqual([]);
    }
  });

  it('liefert Budgets, Anlässe, Abzeichen und Wünsche mit Typen aus dem Blatt', () => {
    const u = umgebungMitStart();
    u.tabellen.haengeAn('Budgets', [{ kategorie_id: '*', ab_monat: '2026-12', monat_cent: '60000', geaendert_von: 'A', geaendert_am: 'x', rev: 1, letzte_op_id: 'o' }]);
    u.tabellen.haengeAn('Anlässe', [{ id: 'an1', name: 'Weihnachten', von_datum: '', bis_datum: '', vorschlagen: 'TRUE', abgeschlossen: false, geloescht: false, geaendert_von: 'B', geaendert_am: 'x', rev: 1, letzte_op_id: 'o' }]);
    u.tabellen.haengeAn('Abzeichen', [{ id: 'erstes_foto-A', abzeichen_id: 'erstes_foto', empfaenger: 'A', team: false, erreicht_am: '2026-11-02', wunsch_text: '', status: 'wunsch_fehlt', eingeloest_am: '', geaendert_von: 'B', geaendert_am: 'x', rev: 1, letzte_op_id: 'o' }]);
    u.tabellen.haengeAn('Wünsche', [{ id: 'w1', person: 'B', text: 'Frühstück ans Bett', geloescht: false, geaendert_am: 'x', rev: 1, letzte_op_id: 'o' }]);
    const antwort = sync(kontext(u), { seit_rev: 0 });
    expect(antwort.budgets).toEqual([{ kategorie_id: '*', ab_monat: '2026-12', monat_cent: 60000, geaendert_von: 'A', geaendert_am: 'x', rev: 1 }]);
    expect(antwort.anlaesse[0]).toMatchObject({ id: 'an1', vorschlagen: true });
    expect(antwort.anlaesse[0]).not.toHaveProperty('letzte_op_id');
    expect(antwort.abzeichen[0]).toMatchObject({ id: 'erstes_foto-A', team: false, status: 'wunsch_fehlt' });
    expect(antwort.wuensche[0]).toMatchObject({ id: 'w1', text: 'Frühstück ans Bett' });
  });

  it('Einstellungen aus dem Blatt überschreiben die Standardwerte, fehlende werden ergänzt', () => {
    const u = umgebungMitStart();
    const zeilen = u.tabellen.daten.get('Einstellungen')!;
    zeilen.find((z) => z.schluessel === 'funktion_budget')!.wert = 'an';
    zeilen.splice(zeilen.findIndex((z) => z.schluessel === 'avatar_B'), 1);
    const antwort = sync(kontext(u), { seit_rev: 999 });
    expect(antwort.einstellungen).toEqual({ ...EINSTELLUNGEN_STANDARD, funktion_budget: 'an' });
  });

  it('ein von Hand verstellter, ungültiger Wert im Blatt Einstellungen fällt auf den Standard zurück', () => {
    const u = umgebungMitStart();
    const zeilen = u.tabellen.daten.get('Einstellungen')!;
    zeilen.find((z) => z.schluessel === 'funktion_budget')!.wert = 'vielleicht';
    zeilen.find((z) => z.schluessel === 'erinnerung_tag')!.wert = '31';
    expect(sync(kontext(u), { seit_rev: 0 }).einstellungen).toEqual(EINSTELLUNGEN_STANDARD);
  });

  it('nur Neueres bei seit_rev; Einstellungen trotzdem vollständig', () => {
    const u = umgebungMitStart();
    lege(u);
    const seit = aktuelleRev(u.tabellen);
    const zwei = lege(u);
    const antwort = sync(kontext(u), { seit_rev: seit });
    expect(antwort.voll).toBe(false);
    expect(antwort.eintraege.map((x) => x.id)).toEqual([zwei.id]);
    expect(antwort.kategorien).toEqual([]);
    expect(antwort.filter).toEqual([]);
    expect(antwort.einstellungen).toEqual(EINSTELLUNGEN_STANDARD);
  });

  it('voll: true und alle Zeilen bei zu großem seit_rev', () => {
    const u = umgebungMitStart();
    lege(u);
    const antwort = sync(kontext(u), { seit_rev: aktuelleRev(u.tabellen) + 50 });
    expect(antwort.voll).toBe(true);
    expect(antwort.eintraege).toHaveLength(1);
    expect(antwort.kategorien).toHaveLength(11);
  });

  it('gelöschte Einträge werden mitgeliefert', () => {
    const u = umgebungMitStart();
    const e = lege(u);
    eintragLoeschen(kontext(u), { op_id: neueId('op'), id: e.id, basis_version: 1, geloescht: true });
    const antwort = sync(kontext(u), { seit_rev: 0 });
    expect(antwort.eintraege).toEqual([expect.objectContaining({ id: e.id, geloescht: true })]);
  });

  it('liest alles unter der Sperre (kein halber Stand eines gleichzeitigen Schreibers) und nimmt sie nur einmal', () => {
    const u = umgebungMitStart();
    vorlageImBlatt(u);
    const lies = u.tabellen.lies.bind(u.tabellen);
    const ohneSperre: string[] = [];
    u.tabellen.lies = (blatt) => {
      if (!u.sperre.gehalten) ohneSperre.push(blatt);
      return lies(blatt);
    };
    const vorher = u.sperre.aufrufe;
    const antwort = sync(kontext(u), { seit_rev: 0 });
    expect(antwort.neu_gebucht).toHaveLength(3);
    expect(ohneSperre).toEqual([]);
    // Die Sperre von Apps Script ist nicht schachtelbar: Eine innere Freigabe gäbe auch die äußere frei.
    expect(u.sperre.aufrufe).toBe(vorher + 1);
  });

  it('ungültiges seit_rev ergibt UNGUELTIG', () => {
    const u = umgebungMitStart();
    erwarteFehler(() => sync(kontext(u), { seit_rev: -1 }), 'UNGUELTIG');
    erwarteFehler(() => sync(kontext(u), { seit_rev: 'x' } as never), 'UNGUELTIG');
  });

  it('läuft durch den Router', () => {
    const u = umgebungMitStart();
    const sitzung = stelleSitzungAus(u, 'A').sitzung;
    const antwort = verarbeiteAnfrage(u, JSON.stringify({ v: API_VERSION, aktion: 'sync', sitzung, daten: { seit_rev: 0 } }));
    expect(antwort.ok).toBe(true);
  });
});

describe('K19 leere Zahlungsart (s29)', () => {
  it('leere Zelle wird als konto geliefert', () => {
    const u = umgebungMitStart();
    const e = lege(u, { zahlungsart_id: 'bar' });
    u.tabellen.daten.get('Einträge')!.find((z) => z.id === e.id)!.zahlungsart_id = '';
    expect(sync(kontext(u), { seit_rev: 0 }).eintraege[0]!.zahlungsart_id).toBe('konto');
  });
});

describe('K9 Buchungslauf', () => {
  it('Aufholen: bucht alle fälligen Termine bis heute und schaltet weiter', () => {
    const u = umgebungMitStart(); // heute 2026-12-01
    const v = vorlageImBlatt(u, { naechste_faelligkeit: '2026-09-05', tag_im_monat: 5 });
    const ids = buchungslauf(u.tabellen, '2026-12-05', '2026-12-05T08:00:00Z', 'B');
    expect(ids).toEqual([`w-${v.id}-2026-09-05`, `w-${v.id}-2026-10-05`, `w-${v.id}-2026-11-05`, `w-${v.id}-2026-12-05`]);
    const vorlage = u.tabellen.lies('Wiederkehrend')[0]!;
    expect(vorlage.naechste_faelligkeit).toBe('2027-01-05');
    expect(vorlage.version).toBe(1);
    const zeilen = eintragsZeilen(u);
    expect(zeilen).toHaveLength(4);
    expect(zeilen[0]).toMatchObject({
      id: `w-${v.id}-2026-09-05`, datum: '2026-09-05', betrag_cent: 8900, anteil_a_cent: 4450, anteil_b_cent: 4450,
      quelle: 'wiederkehrend', wiederkehrend_id: v.id, erfasst_von: 'A', kein_duplikat: true, anlass: '', geloescht: false,
      abrechnung_id: '', version: 1,
    });
    // Eine gemeinsame rev für den ganzen Lauf, auch an der Vorlage.
    expect(new Set(zeilen.map((z) => z.rev))).toEqual(new Set([vorlage.rev]));
  });

  it('zwei Läufe buchen nicht doppelt; vorhandene ID wird übersprungen', () => {
    const u = umgebungMitStart();
    const v = vorlageImBlatt(u);
    buchungslauf(u.tabellen, '2026-12-01', '2026-12-01T08:00:00Z', 'A');
    expect(buchungslauf(u.tabellen, '2026-12-01', '2026-12-01T08:00:00Z', 'A')).toEqual([]);
    expect(eintragsZeilen(u)).toHaveLength(3);
    // gelöschter Termin bleibt gelöscht und wird nicht neu gebucht
    const u2 = umgebungMitStart();
    const v2 = vorlageImBlatt(u2, { id: v.id });
    u2.tabellen.haengeAn('Einträge', [{ id: `w-${v2.id}-2026-09-05`, geloescht: true }]);
    expect(buchungslauf(u2.tabellen, '2026-09-30', '2026-09-30T08:00:00Z', 'A')).toEqual([]);
    expect(u2.tabellen.lies('Wiederkehrend')[0]!.naechste_faelligkeit).toBe('2026-10-05');
  });

  it('inaktive Vorlagen, Ende und nichts Fälliges: keine Buchung, kein rev', () => {
    const u = umgebungMitStart();
    vorlageImBlatt(u, { aktiv: false });
    vorlageImBlatt(u, { naechste_faelligkeit: '' });
    vorlageImBlatt(u, { naechste_faelligkeit: '2027-01-05' });
    const rev = aktuelleRev(u.tabellen);
    expect(buchungslauf(u.tabellen, '2026-12-01', '2026-12-01T08:00:00Z', 'A')).toEqual([]);
    expect(aktuelleRev(u.tabellen)).toBe(rev);
    const mitEnde = umgebungMitStart();
    vorlageImBlatt(mitEnde, { ende_datum: '2026-10-31' });
    expect(buchungslauf(mitEnde.tabellen, '2026-12-01', '2026-12-01T08:00:00Z', 'A')).toHaveLength(2);
    expect(mitEnde.tabellen.lies('Wiederkehrend')[0]!.naechste_faelligkeit).toBe('');
  });

  it('höchstens 24 Buchungen je Vorlage und Lauf', () => {
    const u = umgebungMitStart();
    vorlageImBlatt(u, { start_datum: '2020-01-05', naechste_faelligkeit: '2020-01-05' });
    expect(buchungslauf(u.tabellen, '2026-12-01', '2026-12-01T08:00:00Z', 'A')).toHaveLength(24);
    expect(u.tabellen.lies('Wiederkehrend')[0]!.naechste_faelligkeit).toBe('2022-01-05');
  });

  it('sync bucht einmal am Tag und setzt den Merker; zweiter Aufruf bucht nicht', () => {
    const u = umgebungMitStart();
    const v = vorlageImBlatt(u);
    const erste = sync(kontext(u), { seit_rev: 0 });
    expect(erste.neu_gebucht).toEqual([`w-${v.id}-2026-09-05`, `w-${v.id}-2026-10-05`, `w-${v.id}-2026-11-05`]);
    expect(erste.eintraege).toHaveLength(3);
    expect(erste.wiederkehrend[0]).toMatchObject({ id: v.id, naechste_faelligkeit: '2026-12-05' });
    expect(metaWert(u, META.wiederkehrend_lauf)).toBe('2026-12-01');
    const zweite = sync(kontext(u), { seit_rev: erste.rev });
    expect(zweite.neu_gebucht).toEqual([]);
    // nächster Tag nach der Fälligkeit: bucht wieder
    u.uhr.stelle('2026-12-05T08:00:00Z');
    expect(sync(kontext(u), { seit_rev: erste.rev }).neu_gebucht).toEqual([`w-${v.id}-2026-12-05`]);
  });
});

describe('K20 Buchungslauf übernimmt die Zahlungsart der Vorlage', () => {
  it('zahlungsart_id der Vorlage', () => {
    const u = umgebungMitStart();
    vorlageImBlatt(u, { zahlungsart_id: 'pluxee' });
    buchungslauf(u.tabellen, '2026-09-05', '2026-09-05T08:00:00Z', 'A');
    expect(eintragsZeilen(u)[0]!.zahlungsart_id).toBe('pluxee');
  });
});

describe('wiederkehrend_speichern', () => {
  function speichere(u: U, v = vorlageEingabe(), basis: number | null = null, op_id = neueId('op')) {
    return wiederkehrendSpeichern(kontext(u, 'B'), { op_id, basis_version: basis, vorlage: v });
  }

  it('Anlegen bucht sofort alle Fälligkeiten von start_datum bis heute', () => {
    const u = umgebungMitStart(); // heute 2026-12-01
    const v = vorlageEingabe({ start_datum: '2026-10-05', zahlungsart_id: 'bar' });
    const rev = aktuelleRev(u.tabellen);
    const antwort = speichere(u, v);
    expect(antwort.rev).toBe(rev + 1);
    expect(antwort.vorlage).toMatchObject({ id: v.id, version: 1, rev: rev + 1, naechste_faelligkeit: '2026-12-05', geaendert_von: 'B', zahlungsart_id: 'bar' });
    expect(antwort.vorlage).not.toHaveProperty('letzte_op_id');
    expect(antwort.gebucht.map((e) => e.id)).toEqual([`w-${v.id}-2026-10-05`, `w-${v.id}-2026-11-05`]);
    expect(antwort.gebucht[0]).toMatchObject({ zahlungsart_id: 'bar', rev: rev + 1 });
    expect(eintragsZeilen(u)).toHaveLength(2);
  });

  it('Anlegen in der Zukunft bucht nichts', () => {
    const u = umgebungMitStart();
    const antwort = speichere(u, vorlageEingabe({ start_datum: '2027-02-10', tag_im_monat: 10 }));
    expect(antwort.gebucht).toEqual([]);
    expect(antwort.vorlage.naechste_faelligkeit).toBe('2027-02-10');
  });

  it('Wiederholung mit gleicher op_id schreibt nicht erneut', () => {
    const u = umgebungMitStart();
    const v = vorlageEingabe();
    const erste = speichere(u, v, null, 'op-w');
    const vorher = u.tabellen.schreibvorgaenge;
    expect(speichere(u, v, null, 'op-w')).toEqual(erste);
    expect(u.tabellen.schreibvorgaenge).toBe(vorher);
  });

  it('Ändern mit Version; falsche Version KONFLIKT; Löschen = aktiv false', () => {
    const u = umgebungMitStart();
    const v = vorlageEingabe();
    speichere(u, v);
    const geaendert = speichere(u, { ...v, betrag_cent: 9100 }, 1);
    expect(geaendert.vorlage).toMatchObject({ betrag_cent: 9100, version: 2, naechste_faelligkeit: '2026-12-05' });
    expect(geaendert.gebucht).toEqual([]);
    erwarteFehler(() => speichere(u, { ...v, notiz: 'x' }, 1), 'KONFLIKT');
    erwarteFehler(() => speichere(u, v), 'KONFLIKT');
    const aus = speichere(u, { ...v, betrag_cent: 9100, aktiv: false }, 2);
    expect(aus.vorlage.aktiv).toBe(false);
    expect(eintragsZeilen(u)).toHaveLength(3);
  });

  it('geänderter Takt setzt die nächste Fälligkeit neu, frühestens im Monat nach der letzten Buchung', () => {
    const u = umgebungMitStart();
    const v = vorlageEingabe({ start_datum: '2026-10-05' });
    speichere(u, v); // gebucht 10-05, 11-05
    const antwort = speichere(u, { ...v, tag_im_monat: 20 }, 1);
    expect(antwort.vorlage.naechste_faelligkeit).toBe('2026-12-20');
  });

  it('wieder eingeschaltet: bucht ab heute, keine verpassten Termine (Peter, 18.12.2026)', () => {
    const u = umgebungMitStart(); // heute 2026-12-01
    const v = vorlageEingabe({ start_datum: '2026-10-05' });
    speichere(u, v); // gebucht 10-05, 11-05; nächste 12-05
    speichere(u, { ...v, aktiv: false }, 1);
    u.uhr.stelle('2027-03-10T08:00:00Z');
    const an = speichere(u, { ...v, aktiv: true }, 2);
    expect(an.vorlage).toMatchObject({ aktiv: true, naechste_faelligkeit: '2027-04-05' });
    expect(buchungslauf(u.tabellen, '2027-03-10', '2027-03-10T09:00:00+01:00' as never, 'A')).toEqual([]);
    expect(eintragsZeilen(u)).toHaveLength(2);
  });

  it('wieder eingeschaltet: ein Termin von heute wird noch gebucht', () => {
    const u = umgebungMitStart();
    const v = vorlageEingabe({ start_datum: '2026-10-05' });
    speichere(u, v);
    speichere(u, { ...v, aktiv: false }, 1);
    u.uhr.stelle('2027-03-05T08:00:00Z');
    expect(speichere(u, { ...v, aktiv: true }, 2).vorlage.naechste_faelligkeit).toBe('2027-03-05');
  });

  it('ungültige Vorlage ergibt UNGUELTIG; fehlende Zahlungsart wird konto', () => {
    const u = umgebungMitStart();
    erwarteFehler(() => speichere(u, vorlageEingabe({ intervall_monate: 5 as never })), 'UNGUELTIG');
    erwarteFehler(() => wiederkehrendSpeichern(kontext(u), { op_id: 'x', basis_version: null } as never), 'UNGUELTIG');
    const v = vorlageEingabe();
    delete v.zahlungsart_id;
    expect(speichere(u, v).vorlage.zahlungsart_id).toBe('konto');
  });
});
