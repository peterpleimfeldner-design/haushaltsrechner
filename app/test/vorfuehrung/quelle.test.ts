/** TU1 und Verhalten der Vorführ-Quelle (Teil 1, 1.10). */
import { berechneAbrechnung } from '@haushalt/shared/abrechnung';
import { plusTage } from '@haushalt/shared/datum';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VORFUEHRUNG_UNTERSTUETZT } from '../../src/daten/quelle';
import { BEISPIELBON } from '../../src/vorfuehrung/beispieldaten';
import { erzeugeVorfuehrQuelle, NAMEN_OHNE_ANMELDUNG } from '../../src/vorfuehrung/index';
import { beispielEintrag, pruefeDatenquelle, testUuid } from '../daten/quelle.vertrag';

const JETZT = new Date('2026-12-17T09:12:33Z');
const uhr = () => JETZT;

pruefeDatenquelle('vorfuehrung', async () => ({ quelle: erzeugeVorfuehrQuelle({ jetzt: uhr, lesezeit_ms: 0 }) }));

afterEach(() => {
  vi.useRealTimers();
});

describe('Vorführ-Quelle', () => {
  it('ohne Anmeldung heißen die Personen Max und Anna, sonst die echten Namen', async () => {
    expect(NAMEN_OHNE_ANMELDUNG).toEqual({ A: 'Max', B: 'Anna' });
    const ohne = await erzeugeVorfuehrQuelle({ jetzt: uhr }).lade();
    expect(ohne.namen).toEqual({ A: 'Max', B: 'Anna' });
    expect(ohne.person).toBe('A');
    const mit = await erzeugeVorfuehrQuelle({ jetzt: uhr, namen: { A: 'Eva', B: 'Tom' }, person: 'B' }).lade();
    expect(mit.namen).toEqual({ A: 'Eva', B: 'Tom' });
    expect(mit.person).toBe('B');
  });

  it('art ist vorfuehrung, heute folgt der Uhr in Wien, wartende bleibt leer', async () => {
    const q = erzeugeVorfuehrQuelle({ jetzt: () => new Date('2026-12-31T23:30:00Z') });
    expect(q.art).toBe('vorfuehrung');
    expect(q.heute()).toBe('2027-01-01');
    await q.fuehreAus('eintrag_speichern', { op_id: testUuid(), basis_version: null, eintrag: beispielEintrag(q.heute()) });
    expect(q.wartende.value).toEqual([]);
  });

  it('lade() liefert eine Kopie: Änderungen am Ergebnis ändern die Quelle nicht', async () => {
    const q = erzeugeVorfuehrQuelle({ jetzt: uhr });
    const b = await q.lade();
    b.eintraege.length = 0;
    expect((await q.lade()).eintraege.length).toBe(60);
  });

  it('nicht unterstützte Aktionen liefern VORFUEHRUNG', async () => {
    const q = erzeugeVorfuehrQuelle({ jetzt: uhr });
    for (const aktion of ['wiederkehrend_speichern', 'abmelden_ueberall', 'beleg_auslesen', 'abzeichen_pruefen', 'wunsch_speichern', 'belohnung_speichern'] as const) {
      expect(VORFUEHRUNG_UNTERSTUETZT).not.toContain(aktion);
      const e = await q.fuehreAus(aktion, { op_id: testUuid() } as never);
      expect(e.ok).toBe(false);
      if (!e.ok) expect(e.code).toBe('VORFUEHRUNG');
    }
  });

  it('jede unterstützte Aktion liefert nie VORFUEHRUNG', async () => {
    const q = erzeugeVorfuehrQuelle({ jetzt: uhr });
    for (const aktion of VORFUEHRUNG_UNTERSTUETZT) {
      const e = await q.fuehreAus(aktion, { op_id: testUuid() } as never);
      if (!e.ok) expect(e.code, aktion).not.toBe('VORFUEHRUNG');
    }
  });

  it('dieselbe op_id ein zweites Mal liefert dieselbe Antwort ohne neue rev', async () => {
    const q = erzeugeVorfuehrQuelle({ jetzt: uhr });
    const daten = { op_id: testUuid(), basis_version: null, eintrag: beispielEintrag(q.heute()) };
    const eins = await q.fuehreAus('eintrag_speichern', daten);
    const zwei = await q.fuehreAus('eintrag_speichern', daten);
    expect(zwei).toEqual(eins);
    expect((await q.lade()).eintraege.length).toBe(61);
  });

  it('Speichern meldet das Duplikat-Gegenstück, ändert mit Version und erkennt Konflikte', async () => {
    const q = erzeugeVorfuehrQuelle({ jetzt: uhr });
    const heute = q.heute();
    const eintrag = beispielEintrag(heute, { betrag_cent: BEISPIELBON.betrag_cent, kategorie_id: 'lebensmittel' });
    const neu = await q.fuehreAus('eintrag_speichern', { op_id: testUuid(), basis_version: null, eintrag });
    if (!neu.ok) throw new Error(JSON.stringify(neu));
    expect(neu.daten.moegliche_duplikate).toHaveLength(1);
    expect(neu.daten.eintrag.version).toBe(1);
    expect(neu.daten.eintrag.erfasst_von).toBe('A');
    expect(neu.daten.eintrag.erfasst_am).toBe('2026-12-17T09:12:33Z');

    const geaendert = await q.fuehreAus('eintrag_speichern', {
      op_id: testUuid(),
      basis_version: 1,
      eintrag: { ...eintrag, betrag_cent: 2399 },
    });
    expect(geaendert.ok && geaendert.daten.eintrag.version).toBe(2);
    expect(geaendert.ok && geaendert.daten.rev).toBeGreaterThan(neu.daten.rev);

    const konflikt = await q.fuehreAus('eintrag_speichern', { op_id: testUuid(), basis_version: 1, eintrag });
    expect(konflikt.ok).toBe(false);
    if (!konflikt.ok) {
      expect(konflikt.code).toBe('KONFLIKT');
      expect((konflikt.details?.aktuell as { version: number }).version).toBe(2);
    }
  });

  it('abgerechnete Einträge: Betrag gesperrt, Notiz änderbar, Löschen gesperrt', async () => {
    const q = erzeugeVorfuehrQuelle({ jetzt: uhr });
    const alt = (await q.lade()).eintraege.find((e) => e.abrechnung_id !== '')!;
    const eingabe = { ...alt };
    const gesperrt = await q.fuehreAus('eintrag_speichern', {
      op_id: testUuid(),
      basis_version: alt.version,
      eintrag: { ...eingabe, betrag_cent: alt.betrag_cent + 1 },
    });
    expect(!gesperrt.ok && gesperrt.code).toBe('GESPERRT');
    const notiz = await q.fuehreAus('eintrag_speichern', {
      op_id: testUuid(),
      basis_version: alt.version,
      eintrag: { ...eingabe, notiz: 'nachgetragen' },
    });
    expect(notiz.ok && notiz.daten.eintrag.notiz).toBe('nachgetragen');
    const loeschen = await q.fuehreAus('eintrag_loeschen', { op_id: testUuid(), id: alt.id, basis_version: alt.version + 1, geloescht: true });
    expect(!loeschen.ok && loeschen.code).toBe('GESPERRT');
  });

  it('Korrektur bucht Storno und Berichtigung zum abgerechneten Original', async () => {
    const q = erzeugeVorfuehrQuelle({ jetzt: uhr });
    const alt = (await q.lade()).eintraege.find((e) => e.abrechnung_id !== '')!;
    const storno_id = testUuid();
    const neuId = testUuid();
    const e = await q.fuehreAus('eintrag_korrigieren', {
      op_id: testUuid(),
      original_id: alt.id,
      storno_id,
      neu: { ...alt, id: neuId, betrag_cent: alt.betrag_cent + 100, datum: q.heute() },
    });
    if (!e.ok) throw new Error(JSON.stringify(e));
    expect(e.daten.storno.betrag_cent).toBe(-alt.betrag_cent);
    expect(e.daten.storno.korrektur_zu).toBe(alt.id);
    expect(e.daten.storno.datum).toBe(q.heute());
    expect(e.daten.storno.quelle).toBe('korrektur');
    expect(e.daten.neu?.korrektur_zu).toBe(alt.id);
    const zweites = await q.fuehreAus('eintrag_korrigieren', { op_id: testUuid(), original_id: alt.id, storno_id: testUuid(), neu: null });
    expect(!zweites.ok && zweites.code).toBe('UNGUELTIG');
    const offen = (await q.lade()).eintraege.find((x) => x.abrechnung_id === '' && x.quelle === 'hand')!;
    const nichtAbgerechnet = await q.fuehreAus('eintrag_korrigieren', { op_id: testUuid(), original_id: offen.id, storno_id: testUuid(), neu: null });
    expect(!nichtAbgerechnet.ok && nichtAbgerechnet.code).toBe('UNGUELTIG');
  });

  it('Abrechnung: abschließen, Abweichung, ausgeglichen, zurücknehmen', async () => {
    const q = erzeugeVorfuehrQuelle({ jetzt: uhr });
    const heute = q.heute();
    const vorher = await q.lade();
    const z = berechneAbrechnung(vorher.eintraege, heute);
    const id = testUuid();
    const falsch = await q.fuehreAus('abrechnung_abschliessen', {
      op_id: testUuid(),
      id,
      bis_datum: heute,
      erwartet: { anzahl: z.anzahl, summe_cent: z.summe_cent + 1, saldo_cent: z.saldo_cent },
    });
    expect(!falsch.ok && falsch.code).toBe('ABWEICHUNG');
    if (!falsch.ok) expect(falsch.details).toMatchObject({ anzahl: z.anzahl, summe_cent: z.summe_cent, saldo_cent: z.saldo_cent });

    const ok = await q.fuehreAus('abrechnung_abschliessen', {
      op_id: testUuid(),
      id,
      bis_datum: heute,
      erwartet: { anzahl: z.anzahl, summe_cent: z.summe_cent, saldo_cent: z.saldo_cent },
    });
    if (!ok.ok) throw new Error(JSON.stringify(ok));
    expect(ok.daten.abrechnung).toMatchObject({ id, anzahl: z.anzahl, saldo_cent: z.saldo_cent, status: 'abgeschlossen', ausgeglichen_am: '' });
    const nachher = await q.lade();
    expect(nachher.eintraege.filter((e) => e.abrechnung_id === id)).toHaveLength(z.anzahl);
    expect(berechneAbrechnung(nachher.eintraege, heute).anzahl).toBe(0);

    const leer = await q.fuehreAus('abrechnung_abschliessen', {
      op_id: testUuid(),
      id: testUuid(),
      bis_datum: heute,
      erwartet: { anzahl: 0, summe_cent: 0, saldo_cent: 0 },
    });
    expect(!leer.ok && leer.code).toBe('UNGUELTIG');

    // Die ältere Abrechnung lässt sich nicht zurücknehmen, nur die jüngste.
    const aeltere = vorher.abrechnungen[0]!;
    const nichtJuengste = await q.fuehreAus('abrechnung_zuruecknehmen', { op_id: testUuid(), id: aeltere.id });
    expect(!nichtJuengste.ok && nichtJuengste.code).toBe('UNGUELTIG');

    const zurueck = await q.fuehreAus('abrechnung_zuruecknehmen', { op_id: testUuid(), id });
    expect(zurueck.ok && zurueck.daten.abrechnung.status).toBe('zurueckgenommen');
    expect((await q.lade()).eintraege.filter((e) => e.abrechnung_id === id)).toHaveLength(0);

    const ausgeglichen = await q.fuehreAus('abrechnung_ausgeglichen', { op_id: testUuid(), id: aeltere.id, ausgeglichen_am: heute });
    expect(ausgeglichen.ok && ausgeglichen.daten.abrechnung.ausgeglichen_am).toBe(heute);
    const unbekannt = await q.fuehreAus('abrechnung_ausgeglichen', { op_id: testUuid(), id: 'gibt-es-nicht', ausgeglichen_am: heute });
    expect(!unbekannt.ok && unbekannt.code).toBe('NICHT_GEFUNDEN');
  });

  it('Stammdaten: Kategorien, Zahlungsarten, Filter, Prüfstand, Einstellungen, Budget, Anlass', async () => {
    const q = erzeugeVorfuehrQuelle({ jetzt: uhr });
    const kat = await q.fuehreAus('kategorien_speichern', {
      op_id: testUuid(),
      kategorien: [{ id: 'haustier', name: 'Haustier', symbol: 'pfote', reihenfolge: 12, aktiv: true }],
    });
    expect(kat.ok && kat.daten.kategorien.some((k) => k.id === 'haustier')).toBe(true);
    const doppelt = await q.fuehreAus('kategorien_speichern', {
      op_id: testUuid(),
      kategorien: [{ id: 'x', name: 'garten', symbol: 'blatt', reihenfolge: 13, aktiv: true }],
    });
    expect(!doppelt.ok && doppelt.code).toBe('UNGUELTIG');
    const sonstiges = await q.fuehreAus('kategorien_speichern', {
      op_id: testUuid(),
      kategorien: [{ id: 'sonstiges', name: 'Sonstiges', symbol: 'punkt', reihenfolge: 11, aktiv: false }],
    });
    expect(!sonstiges.ok && sonstiges.code).toBe('UNGUELTIG');

    const za = await q.fuehreAus('zahlungsarten_speichern', {
      op_id: testUuid(),
      zahlungsarten: [{ id: 'lagerhaus', name: 'Gutschein Lagerhaus', symbol: 'gutschein', reihenfolge: 4, aktiv: true }],
    });
    expect(za.ok && za.daten.zahlungsarten).toHaveLength(4);

    const fi = await q.fuehreAus('filter_speichern', {
      op_id: testUuid(),
      filter: { id: testUuid(), name: 'Nur Bar', definition: '{"zeitraum":{"art":"relativ","was":"alles"}}', ansicht: 'liste', reihenfolge: 4, geloescht: false },
    });
    expect(fi.ok && fi.daten.filter.geaendert_von).toBe('A');
    const fiFalsch = await q.fuehreAus('filter_speichern', {
      op_id: testUuid(),
      filter: { id: testUuid(), name: '', definition: 'kein json', ansicht: 'liste', reihenfolge: 5, geloescht: false },
    });
    expect(!fiFalsch.ok && fiFalsch.code).toBe('UNGUELTIG');

    const pr = await q.fuehreAus('konto_geprueft_setzen', { op_id: testUuid(), person: 'B', geprueft_bis: plusTage(q.heute(), -1) });
    expect(pr.ok && pr.daten.pruefstand.find((p) => p.person === 'B')?.geprueft_bis).toBe('2026-12-16');

    const ein = await q.fuehreAus('einstellungen_speichern', { op_id: testUuid(), werte: { funktion_budget: 'an', avatar_B: 'marille' } });
    expect(ein.ok && ein.daten.einstellungen.funktion_budget).toBe('an');
    expect(ein.ok && ein.daten.einstellungen.avatar_B).toBe('marille');
    const einFalsch = await q.fuehreAus('einstellungen_speichern', { op_id: testUuid(), werte: { funktion_budget: 'vielleicht' } });
    expect(!einFalsch.ok && einFalsch.code).toBe('UNGUELTIG');

    const bu = await q.fuehreAus('budget_speichern', { op_id: testUuid(), budgets: [{ kategorie_id: '*', ab_monat: '2026-12', monat_cent: 120000 }] });
    expect(bu.ok && bu.daten.budgets).toContainEqual(expect.objectContaining({ kategorie_id: '*', ab_monat: '2026-12', monat_cent: 120000 }));
    const buFalsch = await q.fuehreAus('budget_speichern', { op_id: testUuid(), budgets: [{ kategorie_id: 'gibt-es-nicht', ab_monat: '2026-12', monat_cent: 1 }] });
    expect(!buFalsch.ok && buFalsch.code).toBe('UNGUELTIG');

    const anlass = (await q.lade()).anlaesse[0]!;
    const umbenannt = await q.fuehreAus('anlass_speichern', {
      op_id: testUuid(),
      anlass: { ...anlass, name: 'Ausflug Salzkammergut' },
      alter_name: anlass.name,
    });
    if (!umbenannt.ok) throw new Error(JSON.stringify(umbenannt));
    expect(umbenannt.daten.geaenderte_eintraege).toBeGreaterThanOrEqual(3);
    expect((await q.lade()).eintraege.filter((e) => e.anlass === 'Ausflug Salzkammergut')).toHaveLength(umbenannt.daten.geaenderte_eintraege);
  });

  it('leseBeleg wartet 1,5 Sekunden und liefert den Beispielbon mit unsicherem Datum', async () => {
    vi.useFakeTimers();
    const q = erzeugeVorfuehrQuelle({ jetzt: uhr });
    const bild = new Blob(['bon'], { type: 'image/svg+xml' });
    let fertig = false;
    const p = q.leseBeleg(bild, 'beleg-1').then((a) => {
      fertig = true;
      return a;
    });
    await vi.advanceTimersByTimeAsync(1499);
    expect(fertig).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    const antwort = await p;
    expect(antwort.ki_fehler).toBeNull();
    expect(antwort.vorschlag).toEqual({
      haendler: BEISPIELBON.haendler,
      betrag_cent: BEISPIELBON.betrag_cent,
      kategorie_id: BEISPIELBON.kategorie_id,
      datum: '2026-12-17',
      unsicher: ['datum'],
    });
    vi.useRealTimers();
    expect(await q.holeBeleg(antwort.beleg_datei_id)).toBe(bild);
  });
});
