/**
 * Aktion `abzeichen_pruefen` (Teil 1, 1.12). Welle 5, Agent 5D.
 *
 * Der Server rechnet mit `abzeichen()` aus `shared/zusatz/erfolge.ts` selbst nach und legt für jedes erreichte
 * Abzeichen ohne Zeile die Zeile(n) an (`wunsch_fehlt`, bei ausgeschalteten Belohnungen `ohne`). Was die App
 * meint, spielt keine Rolle; so kann sich niemand ein Abzeichen selbst ausstellen. Wiederholen schadet nicht.
 * Bei ausgeschalteten Erfolgen entsteht nichts.
 */
import type { Anfrage, Antwort } from '@haushalt/shared/api';
import type { Bestand } from '@haushalt/shared/bestand';
import {
  EINSTELLUNGEN_STANDARD,
  type AbzeichenZeile,
  type Budget,
  type Einstellungen,
  type Person,
  type Pruefstand,
  type Wunsch,
} from '@haushalt/shared/typen';
import { abzeichen } from '@haushalt/shared/zusatz/erfolge';
import { aktuelleRev, liesBlatt, naechsteRev } from '../tabellenzugriff';
import type { AktionsKontext, Tabellen, Zeile } from '../umgebung';
import { liesEintraege } from './eintrag_speichern';
import { angemeldet, einmalig, opIdVon, zeileZuAbrechnung } from './gemeinsam_2b';

export function zeileZuAbzeichen(z: Zeile): AbzeichenZeile {
  return {
    id: String(z.id),
    abzeichen_id: String(z.abzeichen_id) as AbzeichenZeile['abzeichen_id'],
    empfaenger: z.empfaenger as Person,
    team: z.team === true,
    erreicht_am: String(z.erreicht_am ?? ''),
    wunsch_text: String(z.wunsch_text ?? ''),
    status: String(z.status) as AbzeichenZeile['status'],
    eingeloest_am: String(z.eingeloest_am ?? '') as AbzeichenZeile['eingeloest_am'],
    geaendert_von: z.geaendert_von as Person,
    geaendert_am: String(z.geaendert_am ?? ''),
    rev: Number(z.rev),
  };
}

export function zeileZuWunsch(z: Zeile): Wunsch {
  return {
    id: String(z.id),
    person: z.person as Person,
    text: String(z.text ?? ''),
    geloescht: z.geloescht === true,
    geaendert_am: String(z.geaendert_am ?? ''),
    rev: Number(z.rev),
  };
}

/** Gemeinsame Schalter aus dem Blatt `Einstellungen` (fehlende mit Standardwert). */
export function liesSchalter(tabellen: Tabellen): Einstellungen {
  const werte: Record<string, string> = { ...EINSTELLUNGEN_STANDARD };
  for (const z of liesBlatt(tabellen, 'Einstellungen')) {
    const s = String(z.schluessel ?? '');
    if (Object.prototype.hasOwnProperty.call(EINSTELLUNGEN_STANDARD, s)) werte[s] = String(z.wert ?? '');
  }
  return werte as Einstellungen;
}

/** Was `abzeichen()` braucht, aus dem Sheet gelesen (Listen ohne Bedeutung für Abzeichen bleiben leer). */
export function bestandAusTabellen(tabellen: Tabellen, person: Person): Bestand {
  return {
    eintraege: liesEintraege(tabellen).map((x) => x.eintrag).filter((e) => e.id !== ''),
    kategorien: [],
    zahlungsarten: [],
    filter: [],
    abrechnungen: liesBlatt(tabellen, 'Abrechnungen').filter((z) => z.id !== '').map(zeileZuAbrechnung),
    pruefstand: liesBlatt(tabellen, 'Prüfstand').map((z) => ({
      person: z.person as Person,
      geprueft_bis: String(z.geprueft_bis ?? ''),
      geaendert_von: String(z.geaendert_von ?? ''),
      geaendert_am: String(z.geaendert_am ?? ''),
      rev: Number(z.rev),
    }) as Pruefstand),
    wiederkehrend: [],
    einstellungen: liesSchalter(tabellen),
    budgets: liesBlatt(tabellen, 'Budgets').map((z) => ({
      kategorie_id: String(z.kategorie_id),
      ab_monat: String(z.ab_monat),
      monat_cent: Number(z.monat_cent),
      geaendert_von: z.geaendert_von as Person,
      geaendert_am: String(z.geaendert_am ?? ''),
      rev: Number(z.rev),
    }) as Budget),
    anlaesse: [],
    abzeichen: liesBlatt(tabellen, 'Abzeichen').filter((z) => z.id !== '').map(zeileZuAbzeichen),
    wuensche: liesBlatt(tabellen, 'Wünsche').filter((z) => z.id !== '').map(zeileZuWunsch),
    namen: { A: 'A', B: 'B' },
    person,
  };
}

export function abzeichenPruefen(kontext: AktionsKontext, daten: Anfrage['abzeichen_pruefen']): Antwort['abzeichen_pruefen'] {
  const person = angemeldet(kontext);
  const op_id = opIdVon(daten);

  return einmalig(kontext, op_id, () => {
    const { tabellen } = kontext.umgebung;
    const bestand = bestandAusTabellen(tabellen, person);
    if (bestand.einstellungen.funktion_erfolge !== 'an') return { neu: [], rev: aktuelleRev(tabellen) };

    const vorhanden = new Set(bestand.abzeichen.map((z) => z.id));
    const fehlend = abzeichen(bestand, kontext.heute).filter((a) => !vorhanden.has(`${a.abzeichen_id}-${a.empfaenger}`));
    if (fehlend.length === 0) return { neu: [], rev: aktuelleRev(tabellen) };

    const rev = naechsteRev(tabellen);
    const status = bestand.einstellungen.funktion_belohnungen === 'an' ? 'wunsch_fehlt' : 'ohne';
    const neu: AbzeichenZeile[] = fehlend.map((a) => ({
      id: `${a.abzeichen_id}-${a.empfaenger}`,
      abzeichen_id: a.abzeichen_id,
      empfaenger: a.empfaenger,
      team: a.team,
      erreicht_am: a.erreicht_am,
      wunsch_text: '',
      status,
      eingeloest_am: '',
      geaendert_von: person,
      geaendert_am: kontext.jetzt_text,
      rev,
    }));
    tabellen.haengeAn('Abzeichen', neu.map((z) => ({ ...z, letzte_op_id: op_id })));
    tabellen.spuele();
    return { neu, rev };
  });
}
