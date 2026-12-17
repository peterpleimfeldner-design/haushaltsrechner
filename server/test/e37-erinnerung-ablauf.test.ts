/**
 * E37 Lauf 1 als Ablauf ohne Browser (Teil 4): Uhr des lokalen Servers auf den 03.12.2026 stellen und den
 * täglichen Zeitauslöser über `POST /dev/taeglich` auslösen, mit der Kalender-Attrappe und den Testdaten.
 * Erwartet: genau ein Termin um 18:00 mit Saldo und Richtung, Monatssumme November, „Konto geprüft bis“ je
 * Person, Aufforderung und Link; Sabine ist Gast; zweites Auslösen legt nichts an.
 * Die Vergleichszahlen rechnet der Test selbst aus den Testdaten (nicht über `rueckblick`).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { berechneAbrechnung } from '@haushalt/shared/abrechnung';
import { zeigeBetrag } from '@haushalt/shared/geld';
import { starteLokalenServer, type LokalerServer } from '../dev/lokal';
import { ladeTestdaten } from '../dev/umgebung';

let server: LokalerServer;

beforeAll(async () => {
  server = await starteLokalenServer({ port: 0, still: true });
});

afterAll(async () => {
  await server.schliesse();
});

async function steuere(pfad: string, daten: unknown): Promise<any> {
  const antwort = await fetch(`${server.adresse}dev/${pfad}`, { method: 'POST', body: JSON.stringify(daten) });
  return antwort.json();
}

describe('E37 Lauf 1: Erinnerung über den lokalen Server', () => {
  it('ein Termin am 03.12. um 18:00, beim zweiten Auslösen keiner mehr', async () => {
    const { eintraege, pruefstand } = ladeTestdaten();
    const offen = berechneAbrechnung(eintraege, '2026-12-03');
    const november = eintraege.filter((e) => !e.geloescht && e.datum.startsWith('2026-11-'));
    const summe = november.reduce((s, e) => s + e.betrag_cent, 0);
    expect(offen.anzahl).toBeGreaterThan(0);

    expect((await steuere('uhr', { datum: '2026-12-02' })).ok).toBe(true);
    const vorher = await steuere('taeglich', {});
    expect(vorher.ergebnis).toEqual({ art: 'nicht_heute' });

    await steuere('uhr', { datum: '2026-12-03' });
    const erster = await steuere('taeglich', {});
    expect(erster.ok).toBe(true);
    expect(erster.ergebnis.art).toBe('termin');
    expect(erster.termine).toHaveLength(1);
    const t = erster.termine[0];
    expect(t.beginn).toBe('2026-12-03T17:00:00.000Z');
    expect(t.titel).toBe('Haushaltsrechner: November abschließen?');
    expect(t.gaeste).toEqual(['b@example.com']);
    expect(t.einladungen_senden).toBe(true);
    expect(t.erinnerung_minuten).toBe(10);

    const s = offen.saldo_cent;
    const richtung = s > 0 ? `Sabine schuldet Peter ${zeigeBetrag(s)}.` : s < 0 ? `Peter schuldet Sabine ${zeigeBetrag(-s)}.` : 'Ihr seid quitt.';
    const bis = (p: 'A' | 'B') => {
      const d = pruefstand.find((z) => z.person === p)?.geprueft_bis ?? '';
      return d === '' ? 'noch nie' : `${d.slice(8, 10)}.${d.slice(5, 7)}.`;
    };
    expect(t.beschreibung.split('\n\n')).toEqual([
      richtung,
      `Im November habt ihr ${zeigeBetrag(summe)} ausgegeben (${november.length} Einträge).`,
      `Konto geprüft bis: Peter ${bis('A')}, Sabine ${bis('B')}`,
      'Bitte geht eure Konten ab diesem Datum durch, tragt fehlende Belege nach und schließt dann ab.',
      'http://localhost:5173/#/rueckblick/2026-11',
    ]);

    const zweiter = await steuere('taeglich', {});
    expect(zweiter.ergebnis).toEqual({ art: 'schon_erledigt' });
    await steuere('uhr', { datum: '2026-12-04' });
    expect((await steuere('taeglich', {})).ergebnis).toEqual({ art: 'schon_erledigt' });
    expect((await steuere('taeglich', {})).termine).toHaveLength(1);
  });
});
