/** Zustand: Signale aus der aktiven Quelle, offener Saldo, Aktionen, Umschalten der Quelle (Attrappe der Vorführung), TU12. */
import { signal } from '@preact/signals';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Bestand, Datenquelle } from '../../src/daten/quelle';
import { EINSTELLUNGEN_STANDARD, KATEGORIE_SONSTIGES, type Eintrag, type Namen, type Person } from '@haushalt/shared/typen';
import { leseSitzung } from '../../src/anmeldung/sitzung';
import * as aktionen from '../../src/zustand/aktionen';
import * as z from '../../src/zustand/index';
import { beendeVorfuehrung, setzeVorfuehrLader, starteVorfuehrung } from '../../src/zustand/quelle';
import { baueAuf, type Aufbau } from '../daten/hilfen/aufbau';
import { beispielEintrag } from '../daten/quelle.vertrag';

/** Attrappe der Vorführ-Quelle (die echte baut Agent 2G). */
function vorfuehrAttrappe(opt: { namen: Namen; person: Person }): Datenquelle {
  const bestand: Bestand = {
    eintraege: [
      { ...beispielEintrag('2026-12-01', { id: 'demo-1', haendler: 'Demo', betrag_cent: 1000 }), zahlungsart_id: 'konto', anteil_a_cent: 500, anteil_b_cent: 500, wiederkehrend_id: '', korrektur_zu: '', abrechnung_id: '', geloescht: false, erfasst_von: 'A', erfasst_am: '', geaendert_von: 'A', geaendert_am: '', version: 1, rev: 1 } as Eintrag,
    ],
    kategorien: [{ id: KATEGORIE_SONSTIGES, name: 'Sonstiges', symbol: 'punkt', reihenfolge: 1, aktiv: true, geaendert_am: '', rev: 0 }],
    zahlungsarten: [],
    filter: [],
    abrechnungen: [],
    pruefstand: [],
    wiederkehrend: [],
    einstellungen: { ...EINSTELLUNGEN_STANDARD },
    budgets: [],
    anlaesse: [],
    abzeichen: [],
    wuensche: [],
    namen: opt.namen,
    person: opt.person,
  };
  return {
    art: 'vorfuehrung',
    lade: async () => structuredClone(bestand),
    fuehreAus: async (aktion, daten) => {
      if (aktion !== 'eintrag_speichern') return { ok: false, code: 'VORFUEHRUNG' };
      const e = (daten as unknown as { eintrag: Eintrag }).eintrag;
      const neu = { ...e, anteil_a_cent: 0, anteil_b_cent: e.betrag_cent, version: 1 } as Eintrag;
      bestand.eintraege.push(neu);
      return { ok: true, daten: { eintrag: neu, moegliche_duplikate: [], rev: 0 } } as never;
    },
    gleicheAb: async () => {},
    leseBeleg: async () => ({ beleg_datei_id: '', vorschlag: null, ki_fehler: null }),
    holeBeleg: async () => null,
    wartende: signal([]),
    heute: () => '2026-12-17',
  };
}

let a: Aufbau;
beforeEach(async () => {
  a = await baueAuf();
  setzeVorfuehrLader(async () => vorfuehrAttrappe);
  await z.setzeAktiveQuelle(a.quelle);
});
afterEach(async () => {
  if (z.quellenArt.value === 'vorfuehrung') await beendeVorfuehrung();
  await z.setzeAktiveQuelle(null);
  await a.aufraeumen();
});

describe('Zustand stellt bereit', () => {
  it('Kategorien, Zahlungsarten, Namen, Person und aktive Quelle nach dem Laden', () => {
    expect(z.kategorien.value.some((k) => k.id === KATEGORIE_SONSTIGES)).toBe(true);
    expect(z.zahlungsarten.value.map((x) => x.id)).toEqual(['konto', 'bar', 'pluxee']);
    expect(z.namen.value).toEqual({ A: 'Erste', B: 'Zweite' });
    expect(z.person.value).toBe('A');
    expect(z.quellenArt.value).toBe('echt');
    expect(z.aktiveQuelle()).toBe(a.quelle);
    expect(z.stamm.value.kategorien?.length).toBeGreaterThan(0);
    expect(z.stamm.value.zahlungsarten?.length).toBe(3);
  });

  it('Einträge, offener Saldo, Wartende und Netzlage nach dem Speichern', async () => {
    a.server.offline = true;
    const r = await aktionen.speichereEintrag(beispielEintrag(a.quelle.heute()), null);
    expect(r.ok).toBe(true);
    expect(z.eintraege.value).toHaveLength(1);
    expect(z.offenerSaldo.value.zahlen.saldo_cent).toBe(1172);
    expect(z.offenerSaldo.value.stand).toMatchObject({ richtung: 'bekommt', betrag_cent: 1172 });
    expect(z.wartende.value).toHaveLength(1);
    await a.quelle.sendeJetzt();
    expect(z.netz.value).toBe('offline');
  });

  it('nach dem Senden zeigt der Zustand den Stand des Servers', async () => {
    await aktionen.speichereEintrag(beispielEintrag(a.quelle.heute()), null);
    await a.quelle.sendeJetzt();
    await z.ladeAusQuelle();
    expect(z.wartende.value).toEqual([]);
    expect(z.netz.value).toBe('online');
    expect(z.eintraege.value[0]).toMatchObject({ version: 1 });
  });

  it('gelöschte Einträge zählen nicht zum Saldo', async () => {
    const r = await aktionen.speichereEintrag(beispielEintrag(a.quelle.heute()), null);
    if (!r.ok) throw new Error();
    await aktionen.loescheEintrag(r.daten.eintrag.id, r.daten.eintrag.version, true);
    expect(z.offenerSaldo.value.zahlen.saldo_cent).toBe(0);
    expect(z.offenerSaldo.value.stand.richtung).toBe('quitt');
  });

  it('gespeicherte Filter ohne gelöschte, in Reihenfolge', async () => {
    const def = '{"zeitraum":{"art":"relativ","was":"alles"}}';
    await aktionen.speichereFilter({ id: 'f2', name: 'Zwei', definition: def, ansicht: 'liste', reihenfolge: 2, geloescht: false });
    await aktionen.speichereFilter({ id: 'f1', name: 'Eins', definition: def, ansicht: 'liste', reihenfolge: 1, geloescht: false });
    await aktionen.speichereFilter({ id: 'f3', name: 'Weg', definition: def, ansicht: 'liste', reihenfolge: 3, geloescht: true });
    expect(z.gespeicherteFilter.value.map((f) => f.id)).toEqual(['f1', 'f2']);
  });

  it('Hinweise aus dem Abgleich, entfernbar', async () => {
    a.server.neuGebucht = ['w-1'];
    await z.gleicheAb();
    const h = z.hinweise.value.find((x) => x.art === 'wiederkehrend');
    expect(h).toBeDefined();
    z.entferneHinweis(h!.id);
    expect(z.hinweise.value.find((x) => x.art === 'wiederkehrend')).toBeUndefined();
  });

  it('Konflikte stehen im Zustand', async () => {
    const r = await aktionen.speichereEintrag(beispielEintrag(a.quelle.heute()), null);
    if (!r.ok) throw new Error();
    await a.quelle.sendeJetzt();
    a.server.aendereDirekt(r.daten.eintrag.id, { haendler: 'Andere' });
    await aktionen.speichereEintrag({ ...beispielEintrag(a.quelle.heute()), id: r.daten.eintrag.id, haendler: 'Meine' }, 1);
    await a.quelle.sendeJetzt();
    await z.ladeAusQuelle();
    expect(z.konflikte.value).toHaveLength(1);
    await aktionen.loeseKonflikt(z.konflikte.value[0]!.op_id, 'andere');
    expect(z.konflikte.value).toEqual([]);
    expect(z.eintraege.value[0]!.haendler).toBe('Andere');
  });

  it('Aktionen ohne aktive Quelle werfen nicht', async () => {
    await z.setzeAktiveQuelle(null);
    await expect(aktionen.speichereKategorien([])).resolves.toMatchObject({ ok: false, code: 'NICHT_ANGEMELDET' });
  });

  it('jede Aktion baut die Nutzlast mit op_id', async () => {
    const spion = vi.spyOn(a.quelle, 'fuehreAus');
    await aktionen.setzeKontoGeprueft('A', '2026-12-01');
    await aktionen.schliesseAbrechnungAb('2026-12-17', { anzahl: 0, summe_cent: 0, saldo_cent: 0 });
    await aktionen.waehleBelohnung('serie_3-B', 'zufall');
    expect(spion.mock.calls.map((c) => c[0])).toEqual(['konto_geprueft_setzen', 'abrechnung_abschliessen', 'belohnung_speichern']);
    for (const c of spion.mock.calls) expect(typeof (c[1] as { op_id: string }).op_id).toBe('string');
    expect(spion.mock.calls[1]![1]).toMatchObject({ bis_datum: '2026-12-17', id: expect.any(String) });
    expect(spion.mock.calls[2]![1]).toMatchObject({ id: 'serie_3-B', schritt: 'wunsch', wunsch_id: 'zufall' });
  });
});

describe('Umschalten der Quelle', () => {
  it('Vorführung ersetzt alle Signale, behält Namen und Person, ruft keinen Server, schreibt nichts', async () => {
    await aktionen.speichereEintrag(beispielEintrag(a.quelle.heute(), { haendler: 'Echt' }), null);
    await a.quelle.sendeJetzt();
    const vorher = await a.quelle.lade();
    const aufrufe = a.server.aufrufe.length;

    await starteVorfuehrung();
    expect(z.quellenArt.value).toBe('vorfuehrung');
    expect(z.eintraege.value.map((e) => e.haendler)).toEqual(['Demo']);
    expect(z.namen.value).toEqual({ A: 'Erste', B: 'Zweite' });
    expect(z.wartende.value).toEqual([]);

    const r = await aktionen.speichereEintrag(beispielEintrag('2026-12-17', { haendler: 'Probe' }), null);
    expect(r.ok).toBe(true);
    expect(z.eintraege.value.map((e) => e.haendler)).toEqual(['Demo', 'Probe']);
    await z.gleicheAb();
    expect(a.server.aufrufe.length).toBe(aufrufe);

    await beendeVorfuehrung();
    expect(z.quellenArt.value).toBe('echt');
    expect(z.eintraege.value.map((e) => e.haendler)).toEqual(['Echt']);
    expect(await a.quelle.lade()).toEqual(vorher);
  });

  it('ohne Anmeldung heißen die Personen Max und Anna, danach ist niemand angemeldet', async () => {
    await z.setzeAktiveQuelle(null);
    localStorage.removeItem('hr.sitzung');
    expect(leseSitzung()).toBeNull();
    await starteVorfuehrung();
    expect(z.namen.value).toEqual({ A: 'Max', B: 'Anna' });
    await beendeVorfuehrung();
    expect(z.quellenArt.value).toBe('echt');
    expect(z.aktiveQuelle()).toBeNull();
    expect(z.eintraege.value).toEqual([]);
  });

  it('TU12: nach neuem Laden ist die echte Quelle aktiv', async () => {
    await starteVorfuehrung();
    expect(z.quellenArt.value).toBe('vorfuehrung');
    vi.resetModules();
    const neu = await import('../../src/zustand/quelle');
    expect(neu.quellenArt.value).toBe('echt');
    const sperre = await import('../../src/daten/sperre');
    expect(sperre.istVorfuehrung()).toBe(false);
  });
});
