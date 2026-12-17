/** Datenquelle „echt“: W4, W8, W9, W10, W13, W14, Konflikte (E10), Hinweise. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Eintrag } from '@haushalt/shared/typen';
import type { LokalerEintrag } from '../../src/daten/lokal';
import { baueAuf, type Aufbau } from './hilfen/aufbau';
import { beispielEintrag, pruefeDatenquelle, testUuid } from './quelle.vertrag';

// W13: gemeinsamer Vertrag
pruefeDatenquelle('echt', async () => {
  const a = await baueAuf();
  return { quelle: a.quelle, aufraeumen: a.aufraeumen };
});

let a: Aufbau;
beforeEach(async () => {
  a = await baueAuf();
});
afterEach(async () => {
  await a.aufraeumen();
});

async function lege(anders: Partial<Eintrag> = {}) {
  const eintrag = beispielEintrag(a.quelle.heute(), anders);
  const e = await a.quelle.fuehreAus('eintrag_speichern', { op_id: testUuid(), basis_version: null, eintrag });
  if (!e.ok) throw new Error(`Speichern: ${e.code}`);
  return e.daten.eintrag;
}

async function lokal(id: string) {
  return (await a.quelle.lade()).eintraege.find((e) => e.id === id) as LokalerEintrag | undefined;
}

describe('Änderung läuft lokal zuerst', () => {
  it('der Eintrag steht sofort im Bestand, als lokal offen, und wartet', async () => {
    a.server.offline = true;
    const e = await lege();
    expect(await lokal(e.id)).toMatchObject({ lokal_offen: true, anteil_a_cent: 1173, anteil_b_cent: 1172 });
    expect(a.quelle.wartende.value).toHaveLength(1);
    await a.quelle.sendeJetzt();
    expect(a.quelle.netz.value).toBe('offline');
  });

  it('nach dem Senden ersetzt die Antwort des Servers den lokalen Stand', async () => {
    const e = await lege();
    await a.quelle.sendeJetzt();
    expect(a.quelle.wartende.value).toEqual([]);
    const l = await lokal(e.id);
    expect(l?.lokal_offen).toBeFalsy();
    expect(l).toMatchObject({ version: 1, erfasst_am: '2026-12-17T09:00:00Z' });
    expect(a.server.eintraege.get(e.id)?.betrag_cent).toBe(2345);
  });

  it('Änderungen auf dem lokalen Stand bauen aufeinander auf (Anlegen, Löschen, Rückgängig)', async () => {
    a.server.offline = true;
    const e = await lege();
    const l1 = await a.quelle.fuehreAus('eintrag_loeschen', { op_id: testUuid(), id: e.id, basis_version: e.version, geloescht: true });
    if (!l1.ok) throw new Error();
    await a.quelle.fuehreAus('eintrag_loeschen', { op_id: testUuid(), id: e.id, basis_version: l1.daten.eintrag.version, geloescht: false });
    a.server.offline = false;
    a.uhr.ms += 120_000;
    await a.quelle.sendeJetzt();
    expect(a.quelle.wartende.value).toEqual([]);
    expect(a.server.eintraege.get(e.id)).toMatchObject({ geloescht: false, version: 2 });
  });

  it('abgerechnete Einträge: Betrag ändern ergibt GESPERRT ohne Einreihen', async () => {
    const e = await lege();
    await a.quelle.sendeJetzt();
    a.server.aendereDirekt(e.id, { abrechnung_id: 'abr-1' });
    await a.quelle.gleicheAb();
    const l = (await lokal(e.id))!;
    const r = await a.quelle.fuehreAus('eintrag_speichern', {
      op_id: testUuid(),
      basis_version: l.version,
      eintrag: { ...beispielEintrag(a.quelle.heute()), id: e.id, betrag_cent: 999 },
    });
    expect(r).toMatchObject({ ok: false, code: 'GESPERRT' });
    expect(a.quelle.wartende.value).toEqual([]);
  });
});

describe('W4 verlorene Antwort', () => {
  it('Wiederholung legt keinen zweiten Eintrag an', async () => {
    a.server.verwerfeNaechsteAntwort = true;
    const e = await lege();
    await a.quelle.sendeJetzt();
    expect(a.quelle.wartende.value).toHaveLength(1);
    expect(a.server.eintraege.size).toBe(1);
    a.uhr.ms += 2000;
    await a.quelle.sendeJetzt();
    expect(a.quelle.wartende.value).toEqual([]);
    expect(a.server.eintraege.size).toBe(1);
    expect(a.server.aufrufeVon('eintrag_speichern').map((x) => x.daten['op_id'])).toEqual([
      a.server.aufrufeVon('eintrag_speichern')[0]!.daten['op_id'],
      a.server.aufrufeVon('eintrag_speichern')[0]!.daten['op_id'],
    ]);
    expect((await lokal(e.id))?.version).toBe(1);
  });
});

describe('W8 Foto ohne Netz', () => {
  const bild = () => new Blob([new Uint8Array([1, 2, 3, 250])], { type: 'image/jpeg' });

  it('Bild bleibt in beleg_bilder, nach dem Hochladen wird der Eintrag nachgezogen', async () => {
    a.server.offline = true;
    const r = await a.quelle.leseBeleg(bild(), 'beleg-1');
    expect(r).toEqual({ beleg_datei_id: 'lokal:beleg-1', vorschlag: null, ki_fehler: null });
    expect(await a.quelle.holeBeleg('lokal:beleg-1')).toBeInstanceOf(Blob);
    const e = await lege({ beleg_datei_id: 'lokal:beleg-1', quelle: 'foto' });
    expect(a.quelle.wartende.value.map((w) => w.aktion)).toEqual(['beleg_auslesen', 'eintrag_speichern']);

    a.server.offline = false;
    a.uhr.ms += 120_000;
    await a.quelle.sendeJetzt();
    expect(a.quelle.wartende.value).toEqual([]);
    const hoch = a.server.aufrufeVon('beleg_auslesen').at(-1)!;
    expect(hoch.daten).toMatchObject({ beleg_id: 'beleg-1', auslesen: false, mime: 'image/jpeg', bild_base64: 'AQID+g==' });
    expect(a.server.eintraege.get(e.id)?.beleg_datei_id).toBe('drive-1');
    expect((await lokal(e.id))?.beleg_datei_id).toBe('drive-1');
    expect(await a.quelle.holeBeleg('lokal:beleg-1')).toBeNull();
  });

  it('wird der Eintrag vor dem Bild gesendet, geht er ohne lokale Kennung und wird danach nachgezogen', async () => {
    a.server.offline = true;
    await a.quelle.leseBeleg(bild(), 'beleg-2');
    const e = await lege({ beleg_datei_id: 'lokal:beleg-2', quelle: 'foto' });
    a.server.offline = false;
    a.server.einmalFehler.set('beleg_auslesen', 'ZU_GROSS');
    a.uhr.ms += 120_000;
    await a.quelle.sendeJetzt();
    expect(a.server.eintraege.get(e.id)?.beleg_datei_id).toBe('');
    const hoch = a.quelle.wartende.value.find((w) => w.aktion === 'beleg_auslesen')!;
    expect(hoch.zustand).toBe('fehler');
    await a.quelle.wiederhole(hoch.op_id);
    await a.quelle.sendeJetzt();
    expect(a.quelle.wartende.value).toEqual([]);
    expect(a.server.eintraege.get(e.id)).toMatchObject({ beleg_datei_id: 'drive-1', version: 2 });
  });

  it('mit Netz liefert leseBeleg die Antwort des Servers', async () => {
    const r = await a.quelle.leseBeleg(bild(), 'beleg-3');
    expect(r.beleg_datei_id).toBe('drive-1');
    expect(a.server.aufrufeVon('beleg_auslesen')[0]!.daten['auslesen']).toBe(true);
    const geholt = await a.quelle.holeBeleg('drive-1');
    expect(new Uint8Array(await geholt!.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3, 250]));
  });
});

describe('W9 sync mischt', () => {
  it('Zeile des Servers ersetzt die lokale, außer es wartet dazu eine Aktion', async () => {
    const e1 = await lege();
    const e2 = await lege({ betrag_cent: 500 });
    await a.quelle.sendeJetzt();
    a.server.aendereDirekt(e1.id, { haendler: 'Spar' });
    a.server.aendereDirekt(e2.id, { haendler: 'Hofer' });
    a.server.offline = true;
    const l2 = (await lokal(e2.id))!;
    await a.quelle.fuehreAus('eintrag_speichern', {
      op_id: testUuid(),
      basis_version: l2.version,
      eintrag: { ...beispielEintrag(a.quelle.heute()), id: e2.id, betrag_cent: 500, haendler: 'Meins' },
    });
    a.server.offline = false;
    await a.quelle.gleicheAb();
    expect((await lokal(e1.id))?.haendler).toBe('Spar');
    expect((await lokal(e2.id))?.haendler).toBe('Meins');
  });

  it('holt nur Neues über seit_rev', async () => {
    await lege();
    await a.quelle.sendeJetzt();
    await a.quelle.gleicheAb();
    await a.quelle.gleicheAb();
    const syncs = a.server.aufrufeVon('sync');
    expect(syncs.at(-1)!.daten['seit_rev']).toBe(a.server.rev);
  });

  it('neu gebuchte wiederkehrende Einträge erzeugen einen Hinweis', async () => {
    a.server.neuGebucht = ['w-strom-2026-12-01'];
    await a.quelle.gleicheAb();
    expect(a.quelle.hinweise.value.some((h) => h.art === 'wiederkehrend')).toBe(true);
  });
});

describe('W10 voll', () => {
  it('voll: true ersetzt alles', async () => {
    const e = await lege();
    await a.quelle.sendeJetzt();
    await a.quelle.gleicheAb();
    a.server.eintraege.clear();
    a.server.rev = 0;
    await a.quelle.gleicheAb();
    expect(await lokal(e.id)).toBeUndefined();
  });
});

describe('Konflikt (E10)', () => {
  async function konflikt() {
    const e = await lege();
    await a.quelle.sendeJetzt();
    a.server.aendereDirekt(e.id, { haendler: 'Andere', betrag_cent: 3000, anteil_a_cent: 1500, anteil_b_cent: 1500 });
    await a.quelle.fuehreAus('eintrag_speichern', {
      op_id: testUuid(),
      basis_version: 1,
      eintrag: { ...beispielEintrag(a.quelle.heute()), id: e.id, haendler: 'Meine' },
    });
    await a.quelle.sendeJetzt();
    return e;
  }

  it('zeigt beide Fassungen mit Versionen', async () => {
    const e = await konflikt();
    expect(a.quelle.konflikte.value).toHaveLength(1);
    const k = a.quelle.konflikte.value[0]!;
    expect(k).toMatchObject({ bezug: `eintrag:${e.id}`, basis_version: 1, aktuelle_version: 2 });
    expect(k.meine).toMatchObject({ haendler: 'Meine' });
    expect(k.andere).toMatchObject({ haendler: 'Andere' });
  });

  it('„Meine Fassung“ sendet erneut auf dem neuen Stand', async () => {
    const e = await konflikt();
    await a.quelle.loeseKonflikt(a.quelle.konflikte.value[0]!.op_id, 'meine');
    await a.quelle.sendeJetzt();
    expect(a.quelle.konflikte.value).toEqual([]);
    expect(a.server.eintraege.get(e.id)).toMatchObject({ haendler: 'Meine', version: 3 });
    expect((await lokal(e.id))).toMatchObject({ haendler: 'Meine', version: 3 });
  });

  it('„Fassung des anderen“ übernimmt den Stand des Servers', async () => {
    const e = await konflikt();
    await a.quelle.loeseKonflikt(a.quelle.konflikte.value[0]!.op_id, 'andere');
    expect(a.quelle.wartende.value).toEqual([]);
    expect(await lokal(e.id)).toMatchObject({ haendler: 'Andere', version: 2 });
    expect((await lokal(e.id))?.lokal_offen).toBeFalsy();
  });

  it('Verwerfen einer fehlerhaften Aktion stellt den Stand des Servers wieder her', async () => {
    const e = await konflikt();
    await a.quelle.verwerfe(a.quelle.konflikte.value[0]!.op_id);
    expect(await lokal(e.id)).toMatchObject({ haendler: 'Andere', version: 2 });
  });
});

describe('W14 Zahlungsarten und gespeicherte Filter offline', () => {
  it('offline anlegen, später senden, sync mischt', async () => {
    a.server.offline = true;
    const z = await a.quelle.fuehreAus('zahlungsarten_speichern', {
      op_id: testUuid(),
      zahlungsarten: [{ id: 'lagerhaus', name: 'Gutschein Lagerhaus', symbol: 'gutschein', reihenfolge: 4, aktiv: true }],
    });
    expect(z.ok).toBe(true);
    const f = await a.quelle.fuehreAus('filter_speichern', {
      op_id: testUuid(),
      filter: { id: 'f1', name: 'Lebensmittel', definition: '{"zeitraum":{"art":"relativ","was":"dieses_jahr"}}', ansicht: 'kategorien', reihenfolge: 1, geloescht: false },
    });
    expect(f.ok).toBe(true);
    let b = await a.quelle.lade();
    expect(b.zahlungsarten.map((x) => x.id)).toContain('lagerhaus');
    expect(b.filter.map((x) => x.id)).toEqual(['f1']);
    // eine Buchung mit der neuen Zahlungsart geht schon offline
    await lege({ zahlungsart_id: 'lagerhaus' });

    a.server.offline = false;
    a.uhr.ms += 120_000;
    await a.quelle.sendeJetzt();
    expect(a.quelle.wartende.value).toEqual([]);
    expect(a.server.zahlungsarten.map((x) => x.id)).toContain('lagerhaus');
    expect(a.server.filter.map((x) => x.id)).toEqual(['f1']);
    await a.quelle.gleicheAb();
    b = await a.quelle.lade();
    expect(b.zahlungsarten.filter((x) => x.id === 'lagerhaus')).toHaveLength(1);
    expect(b.filter[0]).toMatchObject({ id: 'f1', geaendert_von: 'A' });
    expect(b.zahlungsarten.length).toBe(4);
  });

  it('ein ungültiger Name ergibt sofort UNGUELTIG', async () => {
    const z = await a.quelle.fuehreAus('zahlungsarten_speichern', {
      op_id: testUuid(),
      zahlungsarten: [{ id: 'bar2', name: 'Bar', symbol: 'muenzen', reihenfolge: 9, aktiv: true }],
    });
    expect(z).toMatchObject({ ok: false, code: 'UNGUELTIG' });
  });
});
