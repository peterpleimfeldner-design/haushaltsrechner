/**
 * Die Vorführ-Quelle antwortet wie der Server (Umsetzungsplan, Welle 2, Zeile 2G).
 * Gleicher Bestand, gleiche Uhr, gleiche Anfragen: einmal an die Vorführ-Quelle, einmal durch den echten
 * Router mit den Attrappen im selben Prozess. Verglichen werden Erfolg, Fehlercode, Details und Nutzlast;
 * die Fehlertexte dürfen sich unterscheiden.
 */
import { berechneAbrechnung } from '@haushalt/shared/abrechnung';
import { API_VERSION, type Anfrage, type AntwortUmschlag, type Ergebnis, type SchreibAktion } from '@haushalt/shared/api';
import type { Bestand } from '@haushalt/shared/bestand';
import { plusTage } from '@haushalt/shared/datum';
import { NichtUmgesetzt } from '@haushalt/shared/nicht-umgesetzt';
import { describe, expect, it } from 'vitest';
import { abrechnungAbschliessen } from '../../../server/src/kern/aktionen/abrechnung_abschliessen';
import { eintragSpeichern } from '../../../server/src/kern/aktionen/eintrag_speichern';
import { verarbeiteAnfrage, zeitpunktText } from '../../../server/src/kern/router';
import { stelleSitzungAus } from '../../../server/src/kern/sitzung';
import { eintragZuZeile, ergaenzeStartwerte, liesBlatt } from '../../../server/src/kern/tabellenzugriff';
import { erzeugeTestUmgebung, type TestUmgebung } from '../../../server/test/attrappen/index';
import type { Datenquelle } from '../../src/daten/quelle';
import { erzeugeVorfuehrQuelle } from '../../src/vorfuehrung/index';
import { beispielEintrag, testUuid } from '../daten/quelle.vertrag';

const JETZT = new Date('2026-12-17T09:12:33Z');

/** Wahr, wenn die Server-Aktion gebaut ist (der Rumpf aus Welle 0 wirft `NichtUmgesetzt`). */
function istUmgesetzt(funktion: (k: never, d: never) => unknown): boolean {
  try {
    funktion({} as never, {} as never);
    return true;
  } catch (fehler) {
    return !(fehler instanceof NichtUmgesetzt || (fehler as Error)?.name === 'NichtUmgesetzt');
  }
}

const SPEICHERN_FERTIG = istUmgesetzt(eintragSpeichern);
const ABSCHLIESSEN_FERTIG = istUmgesetzt(abrechnungAbschliessen);

/** Server-Umgebung mit demselben Bestand wie die Vorführ-Quelle. */
function serverMit(bestand: Bestand, rev: number): { u: TestUmgebung; sitzung: string } {
  const u = erzeugeTestUmgebung({ uhr: JETZT });
  ergaenzeStartwerte(u.tabellen, zeitpunktText(JETZT));
  u.tabellen.haengeAn('Einträge', bestand.eintraege.map((e) => eintragZuZeile({ ...e, letzte_op_id: '' })));
  u.tabellen.haengeAn('Abrechnungen', bestand.abrechnungen.map((a) => ({ ...a, letzte_op_id: '' })));
  const meta = liesBlatt(u.tabellen, 'Meta');
  const nr = meta.findIndex((z) => z.schluessel === 'rev') + 1;
  u.tabellen.schreibe('Meta', nr, { schluessel: 'rev', wert: rev });
  return { u, sitzung: stelleSitzungAus(u, bestand.person).sitzung };
}

/** Entfernt `letzte_op_id` überall (der Server liefert sie nicht aus, Teil 1, 1.6). */
function ohneOpId(wert: unknown): unknown {
  if (Array.isArray(wert)) return wert.map(ohneOpId);
  if (typeof wert === 'object' && wert !== null) {
    return Object.fromEntries(Object.entries(wert).filter(([k]) => k !== 'letzte_op_id').map(([k, v]) => [k, ohneOpId(v)]));
  }
  return wert;
}

function ausServer(a: AntwortUmschlag): unknown {
  return a.ok ? { ok: true, daten: ohneOpId(a.daten) } : { ok: false, code: a.fehler.code, details: ohneOpId(a.fehler.details) };
}

function ausQuelle(e: Ergebnis<unknown>): unknown {
  return e.ok ? { ok: true, daten: e.daten } : { ok: false, code: e.code, details: e.details };
}

interface Paar {
  quelle: Datenquelle;
  /** Schickt dieselbe Anfrage an beide und liefert beide Antworten in gleicher Form. */
  beide<A extends SchreibAktion>(aktion: A, daten: Anfrage[A]): Promise<{ vorfuehrung: unknown; server: unknown }>;
}

async function paar(): Promise<Paar> {
  const quelle = erzeugeVorfuehrQuelle({ jetzt: () => JETZT, namen: { A: 'Peter', B: 'Sabine' }, person: 'A' });
  const bestand = await quelle.lade();
  const rev = Math.max(...bestand.eintraege.map((e) => e.rev), ...bestand.abrechnungen.map((a) => a.rev));
  const { u, sitzung } = serverMit(bestand, rev);
  return {
    quelle,
    async beide(aktion, daten) {
      const vorfuehrung = ausQuelle(await quelle.fuehreAus(aktion, structuredClone(daten)));
      const server = ausServer(verarbeiteAnfrage(u, JSON.stringify({ v: API_VERSION, aktion, sitzung, daten })));
      return { vorfuehrung, server };
    },
  };
}

describe('Vorführ-Quelle antwortet wie der Server', () => {
  it('Prüfung der Umgebung: die Attrappe hat denselben Bestand', async () => {
    const { quelle } = await paar();
    const bestand = await quelle.lade();
    const { u } = serverMit(bestand, 1);
    expect(liesBlatt(u.tabellen, 'Einträge')).toHaveLength(bestand.eintraege.length);
  });

  // KOORDINATION: `eintrag_speichern` baut Agent 2A; solange der Rumpf „nicht umgesetzt“ meldet, wird übersprungen.
  // Nach dem Zusammenführen von Welle 2 greift der Vergleich von selbst.
  it.skipIf(!SPEICHERN_FERTIG)('eintrag_speichern: neu, Duplikat, ungültig, Wiederholung, Konflikt, gesperrt, Notiz am abgerechneten', async () => {
    const p = await paar();
    const heute = p.quelle.heute();
    const bestand = await p.quelle.lade();
    const ergebnisse: { vorfuehrung: unknown; server: unknown }[] = [];

    const eintrag = beispielEintrag(heute, { betrag_cent: 2345, kategorie_id: 'lebensmittel', zahlungsart_id: 'pluxee' });
    const anlegen = { op_id: testUuid(), basis_version: null, eintrag };
    ergebnisse.push(await p.beide('eintrag_speichern', anlegen));
    ergebnisse.push(await p.beide('eintrag_speichern', anlegen));
    ergebnisse.push(await p.beide('eintrag_speichern', { op_id: testUuid(), basis_version: 1, eintrag: { ...eintrag, betrag_cent: 1999, teil_art: 'B', teil_a: 999, teil_b: 1000 } }));
    ergebnisse.push(await p.beide('eintrag_speichern', { op_id: testUuid(), basis_version: 1, eintrag }));
    ergebnisse.push(await p.beide('eintrag_speichern', { op_id: testUuid(), basis_version: null, eintrag }));
    const ohneZahlungsart: Partial<typeof eintrag> = { ...beispielEintrag(plusTage(heute, -3)) };
    delete ohneZahlungsart.zahlungsart_id;
    ergebnisse.push(await p.beide('eintrag_speichern', { op_id: testUuid(), basis_version: null, eintrag: ohneZahlungsart as typeof eintrag }));
    ergebnisse.push(
      await p.beide('eintrag_speichern', {
        op_id: testUuid(),
        basis_version: null,
        eintrag: beispielEintrag(heute, { betrag_cent: 0, kategorie_id: 'gibt-es-nicht', datum: plusTage(heute, 5) }),
      }),
    );
    const alt = bestand.eintraege.find((e) => e.abrechnung_id !== '')!;
    ergebnisse.push(await p.beide('eintrag_speichern', { op_id: testUuid(), basis_version: alt.version, eintrag: { ...alt, betrag_cent: alt.betrag_cent + 1 } }));
    ergebnisse.push(await p.beide('eintrag_speichern', { op_id: testUuid(), basis_version: alt.version, eintrag: { ...alt, notiz: 'nachgetragen', anlass: 'Haus' } }));

    for (const [i, { vorfuehrung, server }] of ergebnisse.entries()) expect(vorfuehrung, `Schritt ${i + 1}`).toEqual(server);
  });

  // KOORDINATION: `abrechnung_abschliessen` baut Agent 2B; solange der Rumpf „nicht umgesetzt“ meldet, wird übersprungen.
  // Nach dem Zusammenführen von Welle 2 greift der Vergleich von selbst.
  it.skipIf(!ABSCHLIESSEN_FERTIG)('abrechnung_abschliessen: Abweichung, Erfolg, Wiederholung, nichts mehr offen', async () => {
    const p = await paar();
    const heute = p.quelle.heute();
    const z = berechneAbrechnung((await p.quelle.lade()).eintraege, heute);
    const id = testUuid();
    const erwartet = { anzahl: z.anzahl, summe_cent: z.summe_cent, saldo_cent: z.saldo_cent };
    const ergebnisse = [
      await p.beide('abrechnung_abschliessen', { op_id: testUuid(), id, bis_datum: heute, erwartet: { ...erwartet, saldo_cent: erwartet.saldo_cent + 1 } }),
    ];
    const richtig = { op_id: testUuid(), id, bis_datum: heute, erwartet };
    ergebnisse.push(await p.beide('abrechnung_abschliessen', richtig));
    ergebnisse.push(await p.beide('abrechnung_abschliessen', richtig));
    ergebnisse.push(
      await p.beide('abrechnung_abschliessen', { op_id: testUuid(), id: testUuid(), bis_datum: heute, erwartet: { anzahl: 0, summe_cent: 0, saldo_cent: 0 } }),
    );
    for (const [i, { vorfuehrung, server }] of ergebnisse.entries()) expect(vorfuehrung, `Schritt ${i + 1}`).toEqual(server);
  });
});
