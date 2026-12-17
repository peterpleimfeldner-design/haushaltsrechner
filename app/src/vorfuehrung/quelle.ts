/**
 * Datenquelle „Vorführung“ im Arbeitsspeicher (Teil 1, 1.10). Welle 2, Agent 2G.
 *
 * Hält einen `Bestand` nur im Speicher, gefüllt aus `beispieldaten.ts`. Kein Netz, kein IndexedDB,
 * keine Warteschlange. Schreibaktionen laufen über `aktionen.ts` und antworten wie der Server;
 * nicht unterstützte Aktionen liefern `VORFUEHRUNG`. `fuehreAus` wirft nie.
 */
import { computed } from '@preact/signals';
import type { Anfrage, Antwort, Ergebnis, SchreibAktion } from '@haushalt/shared/api';
import type { Bestand } from '@haushalt/shared/bestand';
import { heuteWien } from '@haushalt/shared/datum';
import type { Namen, Person } from '@haushalt/shared/typen';
import { VORFUEHRUNG_UNTERSTUETZT, type Datenquelle, type WarteAktion } from '../daten/quelle';
import * as aktionen from './aktionen';
import { VorfuehrFehler, type Kontext } from './aktionen';
import { BEISPIELBON, NAMEN_OHNE_ANMELDUNG, beispielBestand } from './beispieldaten';

/** Wartezeit der gespielten Belegauslesung (Teil 3, 3.11: 1,5 Sekunden). */
export const LESEZEIT_MS = 1500;

export interface VorfuehrOptionen {
  /** Namen der angemeldeten Personen; ohne Anmeldung „Max“ und „Anna“. */
  namen?: Namen;
  /** Angemeldete Person; Standard `A`. */
  person?: Person;
  /** Uhr (für Tests); Standard `new Date()`. */
  jetzt?: () => Date;
  /** Wartezeit von `leseBeleg` in Millisekunden; Standard 1 500. */
  lesezeit_ms?: number;
}

type Funktion = (k: Kontext, d: never) => unknown;

const TABELLE: Partial<Record<SchreibAktion, Funktion>> = {
  eintrag_speichern: aktionen.eintragSpeichern,
  eintrag_loeschen: aktionen.eintragLoeschen,
  eintrag_korrigieren: aktionen.eintragKorrigieren,
  kategorien_speichern: aktionen.kategorienSpeichern,
  zahlungsarten_speichern: aktionen.zahlungsartenSpeichern,
  filter_speichern: aktionen.filterSpeichern,
  konto_geprueft_setzen: aktionen.kontoGeprueftSetzen,
  abrechnung_abschliessen: aktionen.abrechnungAbschliessen,
  abrechnung_ausgeglichen: aktionen.abrechnungAusgeglichen,
  abrechnung_zuruecknehmen: aktionen.abrechnungZuruecknehmen,
  einstellungen_speichern: aktionen.einstellungenSpeichern,
  budget_speichern: aktionen.budgetSpeichern,
  anlass_speichern: aktionen.anlassSpeichern,
};

const istObjekt = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/** Zeitpunkt als ISO-Text in UTC ohne Millisekunden (wie der Server). */
function zeitpunkt(zeit: Date): string {
  return zeit.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

export function erzeugeVorfuehrQuelle(opt: VorfuehrOptionen = {}): Datenquelle {
  const uhr = opt.jetzt ?? (() => new Date());
  const lesezeit = opt.lesezeit_ms ?? LESEZEIT_MS;
  const heute = () => heuteWien(uhr());

  const bestand: Bestand = beispielBestand(heute(), { namen: opt.namen ?? NAMEN_OHNE_ANMELDUNG, person: opt.person ?? 'A' });
  let rev = Math.max(1, ...bestand.eintraege.map((e) => e.rev));
  /** Gespeicherte Erfolgsantworten je `op_id` (Wiederholbarkeit wie im Server). */
  const antworten = new Map<string, unknown>();
  const belege = new Map<string, Blob>();
  /** In der Vorführung wartet nie etwas; das Signal bleibt immer leer. */
  const wartende = computed<WarteAktion[]>(() => []);

  async function fuehreAus<A extends SchreibAktion>(aktion: A, daten: Anfrage[A]): Promise<Ergebnis<Antwort[A]>> {
    try {
      const funktion = TABELLE[aktion];
      if (!funktion || !VORFUEHRUNG_UNTERSTUETZT.includes(aktion)) {
        return { ok: false, code: 'VORFUEHRUNG', text: 'Das geht in der Vorführung nicht.' };
      }
      if (!istObjekt(daten)) return { ok: false, code: 'UNGUELTIG', text: 'Die Eingabe ist nicht gültig.' };
      const opId = (daten as { op_id?: unknown }).op_id;
      if (typeof opId !== 'string' || opId === '') {
        return { ok: false, code: 'UNGUELTIG', text: 'Die Eingabe ist nicht gültig.', details: { felder: [{ feld: 'op_id', grund: 'fehlt' }] } };
      }
      const frueher = antworten.get(opId);
      if (frueher !== undefined) return { ok: true, daten: structuredClone(frueher) as Antwort[A] };

      const jetzt = uhr();
      // Auf einer Kopie arbeiten: Scheitert die Aktion, bleibt der Bestand unverändert.
      const arbeit = structuredClone(bestand);
      let neueRev = rev;
      const kontext: Kontext = {
        bestand: arbeit,
        person: bestand.person,
        heute: heuteWien(jetzt),
        jetzt_text: zeitpunkt(jetzt),
        naechsteRev: () => ++neueRev,
      };
      const antwort = funktion(kontext, structuredClone(daten) as never);
      Object.assign(bestand, arbeit);
      rev = neueRev;
      const kopie = structuredClone(antwort);
      antworten.set(opId, kopie);
      return { ok: true, daten: structuredClone(kopie) as Antwort[A] };
    } catch (fehler) {
      if (fehler instanceof VorfuehrFehler) {
        const details = fehler.details === undefined ? undefined : structuredClone(fehler.details);
        return details === undefined
          ? { ok: false, code: fehler.code, text: fehler.message }
          : { ok: false, code: fehler.code, text: fehler.message, details };
      }
      return { ok: false, code: 'SERVER', text: 'In der Vorführung ist ein Fehler aufgetreten.' };
    }
  }

  return {
    art: 'vorfuehrung',
    lade: async () => structuredClone(bestand),
    fuehreAus,
    gleicheAb: async () => undefined,
    async leseBeleg(bild: Blob, beleg_id: string): Promise<Antwort['beleg_auslesen']> {
      await new Promise((fertig) => setTimeout(fertig, lesezeit));
      const beleg_datei_id = `vorfuehrung-${beleg_id}`;
      belege.set(beleg_datei_id, bild);
      return {
        beleg_datei_id,
        vorschlag: {
          haendler: BEISPIELBON.haendler,
          betrag_cent: BEISPIELBON.betrag_cent,
          kategorie_id: BEISPIELBON.kategorie_id,
          datum: heute(),
          unsicher: ['datum'],
        },
        ki_fehler: null,
      };
    },
    holeBeleg: async (beleg_datei_id: string) => belege.get(beleg_datei_id) ?? null,
    wartende,
    heute,
  };
}
