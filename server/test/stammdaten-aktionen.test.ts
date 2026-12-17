/** K12, K13, K17, K18, ZU29 und die übrigen Aktionen von Agent 2B: Stammdaten, Filter, Einstellungen, Prüfstand, Abmelden. */
import { EINSTELLUNGEN_STANDARD, type KategorieEingabe, type ZahlungsartEingabe } from '@haushalt/shared/typen';
import { describe, expect, it } from 'vitest';
import { abmeldenUeberall } from '../src/kern/aktionen/abmelden_ueberall';
import { einstellungenSpeichern } from '../src/kern/aktionen/einstellungen_speichern';
import { filterSpeichern } from '../src/kern/aktionen/filter_speichern';
import { kategorienSpeichern } from '../src/kern/aktionen/kategorien_speichern';
import { kontoGeprueftSetzen } from '../src/kern/aktionen/konto_geprueft_setzen';
import { zahlungsartenSpeichern } from '../src/kern/aktionen/zahlungsarten_speichern';
import { pruefeSitzung, stelleSitzungAus } from '../src/kern/sitzung';
import type { TestUmgebung } from './attrappen/index';
import { fehlerVon, kontext, rev, schnappschuss, umgebungMitStart } from './hilfen-2b';

const felder = (f: { details?: Record<string, unknown> }) => f.details?.felder;

// ───────────────────────── Kategorien (K12) ─────────────────────────

describe('K12 kategorien_speichern', () => {
  const speichere = (u: TestUmgebung, kategorien: KategorieEingabe[], op_id = 'op-k') =>
    kategorienSpeichern(kontext(u, 'kategorien_speichern'), { op_id, kategorien });

  it('legt an, benennt um, ändert Reihenfolge und schaltet ab, rev steigt um genau 1', () => {
    const u = umgebungMitStart();
    const vorher = rev(u);
    const a = speichere(u, [
      { id: 'k-neu', name: 'Haustier', symbol: 'pfote', reihenfolge: 12, aktiv: true },
      { id: 'garten', name: 'Garten & Balkon', symbol: 'blatt', reihenfolge: 1, aktiv: true },
      { id: 'tanken', name: 'Tanken', symbol: 'zapfsaeule', reihenfolge: 7, aktiv: false },
    ]);
    expect(a.rev).toBe(vorher + 1);
    expect(a.kategorien).toHaveLength(12);
    expect(a.kategorien.find((k) => k.id === 'k-neu')).toEqual({
      id: 'k-neu', name: 'Haustier', symbol: 'pfote', reihenfolge: 12, aktiv: true, geaendert_am: '2026-12-01T08:00:00Z', rev: vorher + 1,
    });
    expect(a.kategorien.find((k) => k.id === 'garten')).toMatchObject({ name: 'Garten & Balkon', reihenfolge: 1, rev: vorher + 1 });
    expect(a.kategorien.find((k) => k.id === 'tanken')!.aktiv).toBe(false);
    expect(a.kategorien.find((k) => k.id === 'lebensmittel')!.rev).toBe(1);
    expect(u.tabellen.lies('Kategorien')).toHaveLength(12);
  });

  it('doppelter Name unter den aktiven (ohne Groß/Klein) → UNGUELTIG, nichts geschrieben', () => {
    const u = umgebungMitStart();
    const vorher = schnappschuss(u);
    const f = fehlerVon(() => speichere(u, [{ id: 'k-neu', name: 'lebensMITTEL', symbol: 'korb', reihenfolge: 12, aktiv: true }]));
    expect(f.code).toBe('UNGUELTIG');
    expect(felder(f)).toEqual([{ feld: 'kategorien[0].name', grund: 'doppelt' }]);
    expect(schnappschuss(u)).toBe(vorher);
  });

  it('derselbe Name ist erlaubt, wenn die alte Kategorie abgeschaltet wird', () => {
    const u = umgebungMitStart();
    const a = speichere(u, [
      { id: 'lebensmittel', name: 'Lebensmittel', symbol: 'korb', reihenfolge: 1, aktiv: false },
      { id: 'k-neu', name: 'Lebensmittel', symbol: 'korb', reihenfolge: 12, aktiv: true },
    ]);
    expect(a.kategorien.filter((k) => k.aktiv && k.name === 'Lebensmittel')).toHaveLength(1);
  });

  it('sonstiges abschalten → UNGUELTIG', () => {
    const u = umgebungMitStart();
    const f = fehlerVon(() => speichere(u, [{ id: 'sonstiges', name: 'Sonstiges', symbol: 'punkt', reihenfolge: 11, aktiv: false }]));
    expect(f.code).toBe('UNGUELTIG');
    expect(felder(f)).toEqual([{ feld: 'kategorien[0].aktiv', grund: 'sonstiges_bleibt_aktiv' }]);
  });

  it('kaputte Eingaben → UNGUELTIG (keine Liste, leere ID, Kommazahl, doppelte ID)', () => {
    const u = umgebungMitStart();
    const k = kontext(u, 'kategorien_speichern');
    expect(fehlerVon(() => kategorienSpeichern(k, { op_id: 'o', kategorien: 'nein' as never })).code).toBe('UNGUELTIG');
    expect(fehlerVon(() => speichere(u, [])).code).toBe('UNGUELTIG');
    expect(fehlerVon(() => speichere(u, [{ id: '', name: 'X', symbol: 'punkt', reihenfolge: 1, aktiv: true }])).code).toBe('UNGUELTIG');
    expect(fehlerVon(() => speichere(u, [{ id: 'x', name: 'X', symbol: 'punkt', reihenfolge: 1.5, aktiv: true }])).code).toBe('UNGUELTIG');
    expect(fehlerVon(() => speichere(u, [{ id: 'x', name: 'X', symbol: 'punkt', reihenfolge: 1, aktiv: 'ja' as never }])).code).toBe('UNGUELTIG');
    const doppelt = { id: 'x', name: 'X', symbol: 'punkt', reihenfolge: 1, aktiv: true };
    expect(fehlerVon(() => speichere(u, [doppelt, { ...doppelt, name: 'Y' }])).code).toBe('UNGUELTIG');
    expect(fehlerVon(() => kategorienSpeichern(k, { kategorien: [doppelt] } as never)).code).toBe('UNGUELTIG');
  });
});

// ───────────────────────── Zahlungsarten (K17) ─────────────────────────

describe('K17 zahlungsarten_speichern', () => {
  const speichere = (u: TestUmgebung, zahlungsarten: ZahlungsartEingabe[], op_id = 'op-z') =>
    zahlungsartenSpeichern(kontext(u, 'zahlungsarten_speichern'), { op_id, zahlungsarten });

  it('anlegen', () => {
    const u = umgebungMitStart();
    const a = speichere(u, [{ id: 'z-lagerhaus', name: 'Gutschein Lagerhaus', symbol: 'gutschein', reihenfolge: 4, aktiv: true }]);
    expect(a.zahlungsarten.map((z) => z.id)).toEqual(['konto', 'bar', 'pluxee', 'z-lagerhaus']);
    expect(u.tabellen.lies('Zahlungsarten')).toHaveLength(4);
  });

  it('umbenennen und abschalten', () => {
    const u = umgebungMitStart();
    const a = speichere(u, [
      { id: 'pluxee', name: 'Pluxee (Sodexo)', symbol: 'gutschein', reihenfolge: 3, aktiv: true },
      { id: 'bar', name: 'Bar', symbol: 'muenzen', reihenfolge: 2, aktiv: false },
    ]);
    expect(a.zahlungsarten.find((z) => z.id === 'pluxee')!.name).toBe('Pluxee (Sodexo)');
    expect(a.zahlungsarten.find((z) => z.id === 'bar')!.aktiv).toBe(false);
    const zeile = u.tabellen.lies('Zahlungsarten').find((z) => z.id === 'bar')!;
    expect(zeile.aktiv).toBe(false);
    expect(zeile.rev).toBe(a.rev);
  });

  it('doppelter Name → UNGUELTIG mit details.felder', () => {
    const u = umgebungMitStart();
    const f = fehlerVon(() => speichere(u, [{ id: 'z-neu', name: ' BAR ', symbol: 'muenzen', reihenfolge: 4, aktiv: true }]));
    expect(f.code).toBe('UNGUELTIG');
    expect(felder(f)).toEqual([{ feld: 'zahlungsarten[0].name', grund: 'doppelt' }]);
  });

  it('konto abschalten abgelehnt', () => {
    const u = umgebungMitStart();
    const vorher = schnappschuss(u);
    const f = fehlerVon(() => speichere(u, [{ id: 'konto', name: 'Konto/Karte', symbol: 'karte', reihenfolge: 1, aktiv: false }]));
    expect(f.code).toBe('UNGUELTIG');
    expect(felder(f)).toEqual([{ feld: 'zahlungsarten[0].aktiv', grund: 'konto_bleibt_aktiv' }]);
    expect(schnappschuss(u)).toBe(vorher);
  });

  it('Wiederholung mit gleicher op_id schreibt nicht erneut', () => {
    const u = umgebungMitStart();
    const eingabe: ZahlungsartEingabe[] = [{ id: 'z-neu', name: 'Gutschein', symbol: 'gutschein', reihenfolge: 4, aktiv: true }];
    const erste = speichere(u, eingabe);
    const n = u.tabellen.schreibvorgaenge;
    const revVorher = rev(u);
    expect(speichere(u, eingabe)).toEqual(erste);
    expect(u.tabellen.schreibvorgaenge).toBe(n);
    expect(rev(u)).toBe(revVorher);
    expect(u.tabellen.lies('Zahlungsarten')).toHaveLength(4);
  });
});

// ───────────────────────── Filter (K18) ─────────────────────────

describe('K18 filter_speichern', () => {
  const definition = JSON.stringify({ zeitraum: { art: 'relativ', was: 'dieses_jahr' }, kategorien: ['lebensmittel'] });
  const eingabe = { id: 'f-neu', name: 'Lebensmittel heuer', definition, ansicht: 'kategorien', reihenfolge: 4, geloescht: false };
  const speichere = (u: TestUmgebung, filter: typeof eingabe, op_id = 'op-f', person: 'A' | 'B' = 'B') =>
    filterSpeichern(kontext(u, 'filter_speichern', person), { op_id, filter });

  it('anlegen: vollständiger Filter mit geaendert_von, geaendert_am und rev', () => {
    const u = umgebungMitStart();
    const vorher = rev(u);
    const a = speichere(u, eingabe);
    expect(a).toEqual({
      filter: { ...eingabe, geaendert_von: 'B', geaendert_am: '2026-12-01T08:00:00Z', rev: vorher + 1 },
      rev: vorher + 1,
    });
    const zeile = u.tabellen.lies('Filter').find((z) => z.id === 'f-neu')!;
    expect(zeile.letzte_op_id).toBe('op-f');
  });

  it('ändern und löschen (Markierung) überschreiben dieselbe Zeile', () => {
    const u = umgebungMitStart();
    speichere(u, eingabe);
    const b = speichere(u, { ...eingabe, name: 'Nur Lebensmittel', ansicht: 'verlauf' }, 'op-2', 'A');
    expect(b.filter).toMatchObject({ name: 'Nur Lebensmittel', ansicht: 'verlauf', geaendert_von: 'A' });
    const c = speichere(u, { ...eingabe, name: 'Nur Lebensmittel', geloescht: true }, 'op-3');
    expect(c.filter.geloescht).toBe(true);
    const zeilen = u.tabellen.lies('Filter').filter((z) => z.id === 'f-neu');
    expect(zeilen).toHaveLength(1);
    expect(zeilen[0]!.geloescht).toBe(true);
  });

  it('ungültige Definition → UNGUELTIG, nichts geschrieben', () => {
    const u = umgebungMitStart();
    const vorher = schnappschuss(u);
    expect(fehlerVon(() => speichere(u, { ...eingabe, definition: '{kaputt' })).code).toBe('UNGUELTIG');
    expect(fehlerVon(() => speichere(u, { ...eingabe, definition: '{"zeitraum":{"art":"irgendwann"}}' })).code).toBe('UNGUELTIG');
    expect(fehlerVon(() => speichere(u, { ...eingabe, name: '' })).code).toBe('UNGUELTIG');
    expect(fehlerVon(() => speichere(u, { ...eingabe, ansicht: '' })).code).toBe('UNGUELTIG');
    expect(fehlerVon(() => speichere(u, { ...eingabe, reihenfolge: 'zwei' as never })).code).toBe('UNGUELTIG');
    expect(schnappschuss(u)).toBe(vorher);
  });

  it('unbekannte Kategorien in der Definition sind kein Fehler', () => {
    const u = umgebungMitStart();
    const def = JSON.stringify({ zeitraum: { art: 'relativ', was: 'dieser_monat' }, kategorien: ['gibt-es-nicht'] });
    expect(speichere(u, { ...eingabe, definition: def }).filter.definition).toBe(def);
  });

  it('Wiederholung mit gleicher op_id, auch nach Ablauf des Zwischenspeichers', () => {
    const u = umgebungMitStart();
    const erste = speichere(u, eingabe);
    u.uhr.vorwaerts(7 * 3600 * 1000);
    const n = u.tabellen.schreibvorgaenge;
    expect(speichere(u, eingabe)).toEqual(erste);
    expect(u.tabellen.schreibvorgaenge).toBe(n);
  });
});

// ───────────────────────── Einstellungen (ZU29) ─────────────────────────

describe('ZU29 einstellungen_speichern', () => {
  const speichere = (u: TestUmgebung, werte: Record<string, string>, op_id = 'op-e') =>
    einstellungenSpeichern(kontext(u, 'einstellungen_speichern', 'B'), { op_id, werte });

  const beispiele: Record<string, string> = {
    funktion_budget: 'an', funktion_anlaesse: 'aus', funktion_rueckblick: 'aus', funktion_fixkosten: 'aus',
    funktion_sparpotenzial: 'aus', richtwerte: 'an', erinnerung_kalender: 'aus', erinnerung_tag: '7', erinnerung_uhrzeit: '0',
    haushalt_personen: '1', funktion_erfolge: 'aus', funktion_belohnungen: 'aus', avatar_A: 'enzian', avatar_B: 'marille',
  };

  it('es gibt für jeden Schlüssel ein Beispiel', () => {
    expect(Object.keys(beispiele).sort()).toEqual(Object.keys(EINSTELLUNGEN_STANDARD).sort());
  });

  it.each(Object.entries(beispiele))('%s = %s wird gespeichert', (schluessel, wert) => {
    const u = umgebungMitStart();
    const vorher = rev(u);
    const a = speichere(u, { [schluessel]: wert });
    expect(a.rev).toBe(vorher + 1);
    expect(a.einstellungen).toEqual({ ...EINSTELLUNGEN_STANDARD, [schluessel]: wert });
    const zeile = u.tabellen.lies('Einstellungen').find((z) => z.schluessel === schluessel)!;
    expect(zeile).toMatchObject({ wert, geaendert_von: 'B', geaendert_am: '2026-12-01T08:00:00Z', rev: vorher + 1 });
  });

  it('mehrere Schlüssel auf einmal; fehlende Zeile wird angelegt', () => {
    const u = umgebungMitStart();
    u.tabellen.daten.set('Einstellungen', u.tabellen.daten.get('Einstellungen')!.filter((z) => z.schluessel !== 'avatar_B'));
    const a = speichere(u, { avatar_A: 'berg', avatar_B: 'welle' });
    expect(a.einstellungen.avatar_A).toBe('berg');
    expect(a.einstellungen.avatar_B).toBe('welle');
    expect(u.tabellen.lies('Einstellungen').filter((z) => z.schluessel === 'avatar_B')).toHaveLength(1);
  });

  it('liefert für fehlende Zeilen den Standardwert', () => {
    const u = umgebungMitStart();
    u.tabellen.daten.set('Einstellungen', []);
    expect(speichere(u, { funktion_budget: 'an' }).einstellungen).toEqual({ ...EINSTELLUNGEN_STANDARD, funktion_budget: 'an' });
  });

  it('ungültiger Wert → UNGUELTIG, nichts geschrieben', () => {
    const u = umgebungMitStart();
    const vorher = schnappschuss(u);
    for (const werte of <Record<string, string>[]>[{ funktion_budget: 'vielleicht' }, { erinnerung_tag: '8' }, { erinnerung_uhrzeit: '24' }, { avatar_A: 'drache' }, { haushalt_personen: 2 as never }]) {
      const f = fehlerVon(() => speichere(u, werte));
      expect(f.code).toBe('UNGUELTIG');
      expect(felder(f)).toEqual([{ feld: Object.keys(werte)[0], grund: 'ungueltig' }]);
    }
    expect(schnappschuss(u)).toBe(vorher);
  });

  it('unbekannter Schlüssel → UNGUELTIG, nichts geschrieben', () => {
    const u = umgebungMitStart();
    const vorher = schnappschuss(u);
    for (const werte of [{ farbe: 'rot' }, { __proto__: 'x' }, { toString: 'an' }]) {
      const f = fehlerVon(() => speichere(u, JSON.parse(JSON.stringify(werte)) as Record<string, string>));
      expect(f.code).toBe('UNGUELTIG');
    }
    expect(fehlerVon(() => speichere(u, { funktion_budget: 'an', farbe: 'rot' })).code).toBe('UNGUELTIG');
    expect(fehlerVon(() => speichere(u, {})).code).toBe('UNGUELTIG');
    expect(fehlerVon(() => einstellungenSpeichern(kontext(u, 'einstellungen_speichern'), { op_id: 'o', werte: null as never })).code).toBe('UNGUELTIG');
    expect(schnappschuss(u)).toBe(vorher);
  });

  it('Wiederholung mit gleicher op_id schreibt nicht erneut', () => {
    const u = umgebungMitStart();
    const erste = speichere(u, { avatar_A: 'sonne' });
    const n = u.tabellen.schreibvorgaenge;
    expect(speichere(u, { avatar_A: 'sonne' })).toEqual(erste);
    expect(u.tabellen.schreibvorgaenge).toBe(n);
  });
});

// ───────────────────────── Prüfstand ─────────────────────────

describe('konto_geprueft_setzen', () => {
  const setze = (u: TestUmgebung, person: 'A' | 'B', geprueft_bis: string, op_id = 'op-p') =>
    kontoGeprueftSetzen(kontext(u, 'konto_geprueft_setzen', 'B'), { op_id, person, geprueft_bis });

  it('jeder darf den Merker für beide setzen; Antwort enthält beide Zeilen', () => {
    const u = umgebungMitStart();
    const vorher = rev(u);
    const a = setze(u, 'A', '2026-11-30');
    expect(a.rev).toBe(vorher + 1);
    expect(a.pruefstand).toEqual([
      { person: 'A', geprueft_bis: '2026-11-30', geaendert_von: 'B', geaendert_am: '2026-12-01T08:00:00Z', rev: vorher + 1 },
      { person: 'B', geprueft_bis: '', geaendert_von: '', geaendert_am: '', rev: 1 },
    ]);
    expect(setze(u, 'A', '', 'op-2').pruefstand[0]!.geprueft_bis).toBe('');
  });

  it('ungültige Person oder ungültiges Datum → UNGUELTIG', () => {
    const u = umgebungMitStart();
    expect(fehlerVon(() => setze(u, 'C' as never, '2026-11-30')).code).toBe('UNGUELTIG');
    expect(fehlerVon(() => setze(u, 'A', '30.11.2026')).code).toBe('UNGUELTIG');
  });

  it('Wiederholung mit gleicher op_id schreibt nicht erneut', () => {
    const u = umgebungMitStart();
    const erste = setze(u, 'B', '2026-11-20');
    const n = u.tabellen.schreibvorgaenge;
    expect(setze(u, 'B', '2026-11-20')).toEqual(erste);
    expect(u.tabellen.schreibvorgaenge).toBe(n);
  });
});

// ───────────────────────── Überall abmelden ─────────────────────────

describe('abmelden_ueberall', () => {
  it('erhöht SITZUNG_GEN: alte Sitzungen gelten nicht mehr; Wiederholung erhöht nicht noch einmal', () => {
    const u = umgebungMitStart();
    const alt = stelleSitzungAus(u, 'A').sitzung;
    const vorher = rev(u);
    const a = abmeldenUeberall(kontext(u, 'abmelden_ueberall'), { op_id: 'op-ab' });
    expect(a.rev).toBe(vorher + 1);
    expect(u.eigenschaften.hole('SITZUNG_GEN')).toBe('2');
    expect(fehlerVon(() => pruefeSitzung(u, alt)).code).toBe('NICHT_ANGEMELDET');
    const neu = stelleSitzungAus(u, 'A').sitzung;
    expect(abmeldenUeberall(kontext(u, 'abmelden_ueberall'), { op_id: 'op-ab' })).toEqual(a);
    expect(u.eigenschaften.hole('SITZUNG_GEN')).toBe('2');
    expect(pruefeSitzung(u, neu).person).toBe('A');
  });

  it('ohne SITZUNG_GEN gilt 1, danach 2', () => {
    const u = umgebungMitStart();
    u.eigenschaften.werte.delete('SITZUNG_GEN');
    abmeldenUeberall(kontext(u, 'abmelden_ueberall'), { op_id: 'op-ab' });
    expect(u.eigenschaften.hole('SITZUNG_GEN')).toBe('2');
  });
});

// ───────────────────────── K13 Sperre ─────────────────────────

describe('K13 Sperre nicht bekommen → BELEGT, nichts geschrieben', () => {
  const definition = JSON.stringify({ zeitraum: { art: 'relativ', was: 'dieses_jahr' } });
  const aufrufe: [string, (u: TestUmgebung) => unknown][] = [
    ['kategorien', (u) => kategorienSpeichern(kontext(u, 'kategorien_speichern'), { op_id: 'o', kategorien: [{ id: 'x', name: 'X', symbol: 'punkt', reihenfolge: 1, aktiv: true }] })],
    ['zahlungsarten', (u) => zahlungsartenSpeichern(kontext(u, 'zahlungsarten_speichern'), { op_id: 'o', zahlungsarten: [{ id: 'x', name: 'X', symbol: 'punkt', reihenfolge: 1, aktiv: true }] })],
    ['filter', (u) => filterSpeichern(kontext(u, 'filter_speichern'), { op_id: 'o', filter: { id: 'x', name: 'X', definition, ansicht: 'liste', reihenfolge: 1, geloescht: false } })],
    ['einstellungen', (u) => einstellungenSpeichern(kontext(u, 'einstellungen_speichern'), { op_id: 'o', werte: { avatar_A: 'berg' } })],
    ['prüfstand', (u) => kontoGeprueftSetzen(kontext(u, 'konto_geprueft_setzen'), { op_id: 'o', person: 'A', geprueft_bis: '2026-11-30' })],
    ['abmelden', (u) => abmeldenUeberall(kontext(u, 'abmelden_ueberall'), { op_id: 'o' })],
  ];

  it.each(aufrufe)('%s', (_name, aufruf) => {
    const u = umgebungMitStart();
    u.sperre.belegt = true;
    const vorher = schnappschuss(u);
    expect(fehlerVon(() => aufruf(u)).code).toBe('BELEGT');
    expect(schnappschuss(u)).toBe(vorher);
    expect(u.eigenschaften.hole('SITZUNG_GEN')).toBe('1');
  });
});
