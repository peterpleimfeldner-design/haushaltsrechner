/** Gemeinsamer Aufbau für Tests der echten Datenquelle: Vertrags-Server, Klient, Sitzung, eigene Datenbank. */
import 'fake-indexeddb/auto';
import { konfiguriereKlient, setzeKlientZurueck } from '../../../src/api/klient';
import { speichereSitzung } from '../../../src/anmeldung/sitzung';
import { loescheDatenbank, oeffneDb } from '../../../src/daten/db';
import { erzeugeEchteQuelle, type EchteQuelle } from '../../../src/daten/echt';
import { VertragsServer } from './vertragsServer';

let nr = 0;

export interface Aufbau {
  server: VertragsServer;
  quelle: EchteQuelle;
  /** Stellbare Uhr in ms. */
  uhr: { ms: number };
  aufraeumen: () => Promise<void>;
}

export async function baueAuf(opt: { synchronisieren?: boolean } = {}): Promise<Aufbau> {
  localStorage.clear();
  const server = new VertragsServer();
  setzeKlientZurueck();
  konfiguriereKlient({ url: 'https://beispiel.test/exec', fetch: server.fetch as typeof fetch });
  speichereSitzung({ sitzung: server.gibSitzung('A'), person: 'A', namen: { A: 'Erste', B: 'Zweite' }, gueltig_bis: '2027-01-16T09:00:00Z' });
  const name = `echt-${++nr}`;
  const db = await oeffneDb(name);
  const uhr = { ms: Date.parse('2026-12-17T10:00:00Z') };
  const quelle = await erzeugeEchteQuelle({ db, jetzt: () => uhr.ms, automatik: false });
  if (opt.synchronisieren !== false) await quelle.gleicheAb();
  return {
    server,
    quelle,
    uhr,
    aufraeumen: async () => {
      await quelle.beende();
      db.schliesse();
      await loescheDatenbank(name);
    },
  };
}
