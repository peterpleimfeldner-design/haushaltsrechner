/** Review R1: abgelaufene Sitzung beim Abgleich, Umbenennen eines Anlasses, kein Senden in der Vorführung. */
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import type { Ergebnis } from '@haushalt/shared/api';
import { loescheDatenbank, oeffneDb } from '../../src/daten/db';
import { erzeugeEchteQuelle } from '../../src/daten/echt';
import { quellenArt } from '../../src/daten/sperre';
import type { RufeFn } from '../../src/daten/warteschlange';
import { baueAuf } from './hilfen/aufbau';
import { beispielEintrag, testUuid } from './quelle.vertrag';

let aufraeumen: (() => Promise<void>) | null = null;
afterEach(async () => {
  quellenArt.value = 'echt';
  await aufraeumen?.();
  aufraeumen = null;
});

describe('Abgleich mit abgelaufener Sitzung', () => {
  it('meldet „Bitte anmelden“, auch wenn nichts wartet', async () => {
    const a = await baueAuf();
    aufraeumen = a.aufraeumen;
    expect(a.quelle.anmeldungNoetig.value).toBe(false);
    a.server.sitzungen.clear(); // wie nach „Auf allen Geräten abmelden“ am anderen Handy
    await a.quelle.gleicheAb();
    expect(a.quelle.anmeldungNoetig.value).toBe(true);
    expect(a.quelle.abgleichFehler.value).toBeNull();
  });
});

describe('Antwort auf anlass_speichern', () => {
  it('holt die umbenannten Einträge, wenn der Server welche geändert hat', async () => {
    const name = `echt-review-${testUuid()}`;
    const db = await oeffneDb(name);
    const aufrufe: string[] = [];
    const rufe = (async (aktion: string): Promise<Ergebnis<unknown>> => {
      aufrufe.push(aktion);
      if (aktion === 'sync') {
        return {
          ok: true,
          daten: { rev: 7, voll: false, eintraege: [], kategorien: [], zahlungsarten: [], filter: [], abrechnungen: [], pruefstand: [], wiederkehrend: [], neu_gebucht: [], einstellungen: {}, budgets: [], anlaesse: [], abzeichen: [], wuensche: [] },
        };
      }
      const anlass = { id: 'an-1', name: 'Urlaub 2026', von_datum: '', bis_datum: '', vorschlagen: false, abgeschlossen: false, geloescht: false, geaendert_von: 'A', geaendert_am: '2026-12-17T09:00:00Z', rev: 7 };
      return { ok: true, daten: { anlass, geaenderte_eintraege: 3, rev: 7 } };
    }) as unknown as RufeFn;
    const quelle = await erzeugeEchteQuelle({ db, rufe, automatik: false, holeIch: () => ({ namen: { A: 'Erste', B: 'Zweite' }, person: 'A' }) });
    aufraeumen = async () => {
      await quelle.beende();
      db.schliesse();
      await loescheDatenbank(name);
    };
    const e = await quelle.fuehreAus('anlass_speichern', {
      op_id: testUuid(),
      anlass: { id: 'an-1', name: 'Urlaub 2026', von_datum: '', bis_datum: '', vorschlagen: false, abgeschlossen: false, geloescht: false },
      alter_name: 'Urlaub',
    });
    expect(e.ok).toBe(true);
    await quelle.sendeJetzt();
    expect(aufrufe).toEqual(['anlass_speichern', 'sync']);
  });
});

describe('Vorführung', () => {
  it('sendeJetzt fasst die Warteschlange nicht an', async () => {
    const a = await baueAuf();
    aufraeumen = a.aufraeumen;
    a.server.offline = true;
    const eintrag = beispielEintrag(a.quelle.heute());
    await a.quelle.fuehreAus('eintrag_speichern', { op_id: testUuid(), basis_version: null, eintrag });
    await a.quelle.sendeJetzt();
    a.server.offline = false;
    a.uhr.ms += 120_000;
    const vorher = a.server.aufrufe.length;
    quellenArt.value = 'vorfuehrung';
    await expect(a.quelle.sendeJetzt()).resolves.toBeUndefined();
    quellenArt.value = 'echt';
    expect(a.server.aufrufe.length).toBe(vorher);
    expect(a.quelle.wartende.value.map((w) => w.zustand)).toEqual(['wartet']);
  });
});

describe('Verlorene Antwort und gleich danach noch eine Änderung', () => {
  it('Anlegen kam an, Antwort ging verloren, dann Betrag geändert: kein Konflikt mit sich selbst', async () => {
    const a = await baueAuf();
    aufraeumen = a.aufraeumen;
    const eintrag = beispielEintrag(a.quelle.heute());
    a.server.verwerfeNaechsteAntwort = true;
    const e1 = await a.quelle.fuehreAus('eintrag_speichern', { op_id: testUuid(), basis_version: null, eintrag });
    if (!e1.ok) throw new Error(e1.code);
    await a.quelle.sendeJetzt();
    expect(a.server.eintraege.get(eintrag.id)?.version).toBe(1); // der Server hat ihn, das Handy weiß es nicht
    expect(a.quelle.wartende.value).toHaveLength(1);

    const e2 = await a.quelle.fuehreAus('eintrag_speichern', {
      op_id: testUuid(),
      basis_version: e1.daten.eintrag.version,
      eintrag: { ...eintrag, betrag_cent: 999 },
    });
    expect(e2.ok).toBe(true);
    a.uhr.ms += 120_000;
    await a.quelle.sendeJetzt();
    expect(a.quelle.wartende.value).toEqual([]);
    expect(a.server.eintraege.get(eintrag.id)).toMatchObject({ betrag_cent: 999, version: 2 });
    expect(a.server.eintraege.size).toBe(1);
  });

  it('Ändern kam an, Antwort ging verloren, dann noch einmal geändert: beide Änderungen landen der Reihe nach', async () => {
    const a = await baueAuf();
    aufraeumen = a.aufraeumen;
    const eintrag = beispielEintrag(a.quelle.heute());
    await a.quelle.fuehreAus('eintrag_speichern', { op_id: testUuid(), basis_version: null, eintrag });
    await a.quelle.sendeJetzt();
    a.server.verwerfeNaechsteAntwort = true;
    const e1 = await a.quelle.fuehreAus('eintrag_speichern', { op_id: testUuid(), basis_version: 1, eintrag: { ...eintrag, haendler: 'Spar' } });
    if (!e1.ok) throw new Error(e1.code);
    await a.quelle.sendeJetzt();
    await a.quelle.fuehreAus('eintrag_speichern', { op_id: testUuid(), basis_version: e1.daten.eintrag.version, eintrag: { ...eintrag, haendler: 'Hofer' } });
    a.uhr.ms += 120_000;
    await a.quelle.sendeJetzt();
    expect(a.quelle.wartende.value).toEqual([]);
    expect(a.server.eintraege.get(eintrag.id)).toMatchObject({ haendler: 'Hofer', version: 3 });
  });
});
