/** Buchungslauf für wiederkehrende Ausgaben (Teil 1, 1.7). Welle 2, Agent 2A. */
import type { Datum, Eintrag, Person, Vorlage, Zeitpunkt } from '@haushalt/shared/typen';
import { faelligeTermine, naechsteFaelligkeit } from '@haushalt/shared/wiederkehrend';
import { liesEintraege, liesZeilenAls, mitAnteilen, type GespeicherterEintrag } from './aktionen/eintrag_speichern';
import { eintragZuZeile, naechsteRev } from './tabellenzugriff';
import type { Tabellen, Zeile } from './umgebung';

/** Vorlage mit internem Feld. */
export type GespeicherteVorlage = Vorlage & { letzte_op_id: string };

/** Feste ID eines automatisch gebuchten Eintrags. */
export function wiederkehrendId(vorlage_id: string, datum: Datum): string {
  return `w-${vorlage_id}-${datum}`;
}

/** Eintrag zu einem Termin der Vorlage (Teil 1, 1.7, Schritt 1). */
function eintragFuer(v: Vorlage, datum: Datum, person: Person, jetzt: Zeitpunkt, rev: number): GespeicherterEintrag {
  const basis = mitAnteilen({
    id: wiederkehrendId(v.id, datum),
    datum,
    betrag_cent: v.betrag_cent,
    haendler: v.haendler,
    kategorie_id: v.kategorie_id,
    bezahlt_von: v.bezahlt_von,
    teil_art: v.teil_art,
    teil_a: v.teil_a,
    teil_b: v.teil_b,
    zahlungsart_id: v.zahlungsart_id,
    anlass: '',
    notiz: v.notiz,
    beleg_datei_id: '',
    quelle: 'wiederkehrend' as const,
    kein_duplikat: true,
  });
  return {
    ...basis,
    wiederkehrend_id: v.id,
    korrektur_zu: '',
    abrechnung_id: '',
    geloescht: false,
    erfasst_von: v.bezahlt_von,
    erfasst_am: jetzt,
    geaendert_von: person,
    geaendert_am: jetzt,
    version: 1,
    rev,
    letzte_op_id: '',
  };
}

/** Ergebnis für eine einzelne Vorlage: neue Einträge und die weitergeschaltete Fälligkeit. */
interface Plan {
  termine: Datum[];
  naechste: Datum | '';
}

function plane(v: Vorlage, heute: Datum, vorhanden: Set<string>): Plan | null {
  if (!v.aktiv || v.naechste_faelligkeit === '' || v.naechste_faelligkeit > heute) return null;
  const faellig = faelligeTermine(v, heute);
  if (faellig.length === 0) return null;
  const letzter = faellig[faellig.length - 1]!;
  return {
    termine: faellig.filter((t) => !vorhanden.has(wiederkehrendId(v.id, t))),
    naechste: naechsteFaelligkeit(v, letzter),
  };
}

/**
 * Bucht alle fälligen Einträge bis `heute` (höchstens 24 je Vorlage) und liefert ihre IDs.
 * Nur unter der Sperre aufrufen. Alle Änderungen eines Laufs teilen sich eine `rev`.
 * `nurVorlage` beschränkt den Lauf auf eine Vorlage (sofortige Buchung beim Anlegen).
 */
export function buchungslauf(tabellen: Tabellen, heute: Datum, jetzt: Zeitpunkt, person: Person, nurVorlage?: string): string[] {
  return buche(tabellen, heute, jetzt, person, nurVorlage, null).map((e) => e.id);
}

/** Wie `buchungslauf`, aber mit den gebuchten Einträgen; `rev` = vorgegebene rev (sonst eine neue, falls nötig). */
export function buche(
  tabellen: Tabellen,
  heute: Datum,
  jetzt: Zeitpunkt,
  person: Person,
  nurVorlage: string | undefined,
  rev: number | null,
): Eintrag[] {
  const vorlagen = liesZeilenAls<GespeicherteVorlage>(tabellen, 'Wiederkehrend');
  const vorhanden = new Set(liesEintraege(tabellen).map((x) => x.eintrag.id));
  const plaene: { nr: number; v: GespeicherteVorlage; plan: Plan }[] = [];
  vorlagen.forEach((v, i) => {
    if (nurVorlage !== undefined && v.id !== nurVorlage) return;
    if (v.id === '') return;
    const plan = plane(v, heute, vorhanden);
    if (plan) plaene.push({ nr: i + 1, v, plan });
  });
  if (plaene.length === 0) return [];

  const neueRev = rev ?? naechsteRev(tabellen);
  const neu: GespeicherterEintrag[] = [];
  for (const { nr, v, plan } of plaene) {
    for (const t of plan.termine) {
      neu.push(eintragFuer(v, t, person, jetzt, neueRev));
      vorhanden.add(wiederkehrendId(v.id, t));
    }
    // Die Fälligkeit pflegt der Server; `version` bleibt, damit Änderungen des Clients nicht in einen Konflikt laufen.
    tabellen.schreibe('Wiederkehrend', nr, { ...v, naechste_faelligkeit: plan.naechste, rev: neueRev } as unknown as Zeile);
  }
  if (neu.length > 0) tabellen.haengeAn('Einträge', neu.map(eintragZuZeile));
  return neu.map(({ letzte_op_id: _weg, ...e }) => e);
}
