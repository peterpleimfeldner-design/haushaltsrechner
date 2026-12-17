/**
 * Start, Anmelden und Abmelden: verbindet API-Client, Anmeldung, echte Datenquelle und Zustand.
 *
 * - Mit gespeicherter Sitzung startet die App sofort aus der lokalen Kopie und gleicht danach ab.
 * - `NICHT_ANGEMELDET` → der Klient meldet still über One Tap neu an.
 * - `NICHT_ERLAUBT` → „Kein Zugriff“, lokale Daten löschen. Die Drossel (`grund: 'DROSSEL'`) löscht nichts.
 * - Ein Vorführmodus wird nie gespeichert: Nach dem Start ist immer die echte Quelle aktiv (TU12).
 */
import { signal } from '@preact/signals';
import type { Antwort, Ergebnis } from '@haushalt/shared/api';
import { konfiguriereKlient, type KlientOptionen } from '../api/klient';
import { istGedrosselt, loescheLokaleDaten, meldeAn, meldeStillAn } from '../anmeldung/index';
import { leseSitzung } from '../anmeldung/sitzung';
import { DB_NAME, oeffneDb } from '../daten/db';
import { erzeugeEchteQuelle, type EchteQuelle } from '../daten/echt';
import { quellenArt } from '../daten/sperre';
import { konfig } from '../konfig';
import { gleicheAb, setzeAktiveQuelle } from './index';

export type Zugriff = 'unbekannt' | 'abgemeldet' | 'angemeldet' | 'kein_zugriff' | 'gedrosselt';

/** Was der Anmelde-Bildschirm zeigt. */
export const zugriff = signal<Zugriff>('unbekannt');

let echteQuelle: EchteQuelle | null = null;
let dbName = DB_NAME;
let automatik = true;

export interface StartOptionen {
  dbName?: string;
  /** Senden bei `online`, beim Zurückkehren und alle 30 s (Standard: an). */
  automatik?: boolean;
  /** Abweichende Einstellungen des API-Clients (Tests, lokaler Server). */
  klient?: Partial<KlientOptionen>;
}

/** Die echte Quelle, falls angemeldet (für Seiten, die Konflikte oder „Nicht gesendet“ zeigen). */
export function echte(): EchteQuelle | null {
  return echteQuelle;
}

export async function starteApp(opt: StartOptionen = {}): Promise<void> {
  dbName = opt.dbName ?? DB_NAME;
  automatik = opt.automatik ?? true;
  quellenArt.value = 'echt';
  konfiguriereKlient({
    ...(opt.klient ?? {}),
    stilleAnmeldung: async () => {
      const ok = await meldeStillAn(konfig.googleClientId);
      if (ok) echteQuelle?.setzeAngemeldet();
      return ok;
    },
    beiNichtErlaubt: async () => {
      await meldeAbUndLoesche();
      zugriff.value = 'kein_zugriff';
    },
  });
  if (leseSitzung()) await starteEchteQuelle();
  else {
    zugriff.value = 'abgemeldet';
    await setzeAktiveQuelle(null);
  }
}

async function starteEchteQuelle(): Promise<void> {
  if (!echteQuelle) {
    const db = await oeffneDb(dbName);
    echteQuelle = await erzeugeEchteQuelle({ db, automatik });
  }
  zugriff.value = 'angemeldet';
  await setzeAktiveQuelle(echteQuelle);
  await gleicheAb();
}

/** Tauscht das ID-Token von Google gegen eine Sitzung und startet die echte Quelle. */
export async function meldeAnUndStarte(id_token: string): Promise<Ergebnis<Antwort['anmelden']>> {
  const e = await meldeAn(id_token);
  if (e.ok) {
    await starteEchteQuelle();
    echteQuelle?.setzeAngemeldet();
  } else if (istGedrosselt(e)) {
    zugriff.value = 'gedrosselt';
  }
  return e;
}

/** Abmelden: Quelle beenden, alle lokalen Speicher löschen (Einstellungen am Gerät bleiben, W12). */
export async function meldeAbUndLoesche(): Promise<void> {
  await setzeAktiveQuelle(null);
  if (echteQuelle) {
    const q = echteQuelle;
    echteQuelle = null;
    await q.beende();
    q.db.schliesse();
  }
  await loescheLokaleDaten(dbName);
  zugriff.value = 'abgemeldet';
}
