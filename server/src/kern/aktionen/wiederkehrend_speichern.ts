/**
 * Aktion `wiederkehrend_speichern` (Teil 1, 1.6): Vorlage anlegen, ändern oder abschalten (`aktiv: false`).
 * Beim Anlegen bucht der Server sofort alle Fälligkeiten von `start_datum` bis heute (höchstens 24).
 * Welle 2, Agent 2A.
 */
import type { Anfrage, Antwort } from '@haushalt/shared/api';
import { letzterTagImMonat, plusTage } from '@haushalt/shared/datum';
import type { Datum, Vorlage, VorlageEingabe } from '@haushalt/shared/typen';
import { ZAHLUNGSART_KONTO } from '@haushalt/shared/typen';
import { pruefeVorlage } from '@haushalt/shared/validierung';
import { naechsteFaelligkeit } from '@haushalt/shared/wiederkehrend';
import { buche, wiederkehrendId, type GespeicherteVorlage } from '../buchungslauf';
import { naechsteRev } from '../tabellenzugriff';
import { SPALTEN, type AktionsKontext, type Tabellen, type Zeile } from '../umgebung';
import { fuerAntwort, istObjekt, konflikt, liesEintraege, liesStamm, liesZeilenAls, ohneOpId, personAus, pruefeOpId, ungueltig } from './eintrag_speichern';

/** Felder, die den Takt bestimmen. Ändert sich einer, wird die nächste Fälligkeit neu bestimmt. */
const TAKT = ['intervall_monate', 'tag_im_monat', 'start_datum', 'ende_datum'] as const;

function vorlageZuZeile(v: GespeicherteVorlage): Zeile {
  const quelle = v as unknown as Record<string, Zeile[string] | undefined>;
  const zeile: Zeile = {};
  for (const spalte of SPALTEN.Wiederkehrend) zeile[spalte] = quelle[spalte] ?? null;
  return zeile;
}

function eingabeFelder(v: VorlageEingabe & { zahlungsart_id: string }) {
  return {
    id: v.id,
    haendler: v.haendler,
    betrag_cent: v.betrag_cent,
    kategorie_id: v.kategorie_id,
    bezahlt_von: v.bezahlt_von,
    teil_art: v.teil_art,
    teil_a: v.teil_a,
    teil_b: v.teil_b,
    zahlungsart_id: v.zahlungsart_id,
    intervall_monate: v.intervall_monate,
    tag_im_monat: v.tag_im_monat,
    start_datum: v.start_datum,
    ende_datum: v.ende_datum,
    aktiv: v.aktiv,
    notiz: v.notiz,
  };
}

function pruefe(roh: unknown, tabellen: Tabellen): VorlageEingabe & { zahlungsart_id: string } {
  if (!istObjekt(roh)) throw ungueltig([{ feld: 'vorlage', grund: 'fehlt' }]);
  const z = roh['zahlungsart_id'];
  const v = { ...(roh as unknown as VorlageEingabe), zahlungsart_id: typeof z === 'string' && z !== '' ? z : ZAHLUNGSART_KONTO };
  const stamm = liesStamm(tabellen);
  const felder = [];
  if (typeof v.id !== 'string' || v.id.trim() === '') felder.push({ feld: 'id', grund: 'fehlt' });
  if (typeof v.aktiv !== 'boolean') felder.push({ feld: 'aktiv', grund: 'ungueltig' });
  try {
    felder.push(...pruefeVorlage(v, stamm.kategorien, stamm.zahlungsarten));
  } catch {
    felder.push({ feld: 'vorlage', grund: 'ungueltig' });
  }
  if (felder.length > 0) throw ungueltig(felder);
  return v;
}

/** Letzter schon gebuchter Termin der Vorlage (auch gelöschte Einträge zählen), oder `null`. */
function letzteBuchung(tabellen: Tabellen, vorlage_id: string): Datum | null {
  const praefix = wiederkehrendId(vorlage_id, '');
  let letzte: Datum | null = null;
  for (const { eintrag } of liesEintraege(tabellen)) {
    if (eintrag.wiederkehrend_id !== vorlage_id && !eintrag.id.startsWith(praefix)) continue;
    const datum = eintrag.id.startsWith(praefix) ? eintrag.id.slice(praefix.length) : eintrag.datum;
    if (letzte === null || datum > letzte) letzte = datum;
  }
  return letzte;
}

/** Nächste Fälligkeit nach einer Änderung des Takts: frühestens im Monat nach der letzten Buchung. */
function neueFaelligkeit(v: VorlageEingabe, letzte: Datum | null): Datum | '' {
  if (letzte === null) return naechsteFaelligkeit(v, null);
  const jahr = Number(letzte.slice(0, 4));
  const monat = Number(letzte.slice(5, 7));
  const monatsende = `${letzte.slice(0, 8)}${String(letzterTagImMonat(jahr, monat)).padStart(2, '0')}`;
  return naechsteFaelligkeit(v, monatsende);
}

export function wiederkehrendSpeichern(
  kontext: AktionsKontext,
  daten: Anfrage['wiederkehrend_speichern'],
): Antwort['wiederkehrend_speichern'] {
  const person = personAus(kontext);
  const op_id = pruefeOpId(daten);
  const basis = daten.basis_version;
  if (basis !== null && !(Number.isInteger(basis) && basis >= 1)) throw ungueltig([{ feld: 'basis_version', grund: 'ungueltig' }]);
  if (!istObjekt(daten.vorlage)) throw ungueltig([{ feld: 'vorlage', grund: 'fehlt' }]);
  const { tabellen } = kontext.umgebung;

  return kontext.umgebung.sperre.mit(() => {
    const vorlagen = liesZeilenAls<GespeicherteVorlage>(tabellen, 'Wiederkehrend');
    const index = vorlagen.findIndex((x) => x.id === daten.vorlage.id);
    const alt = index < 0 ? null : vorlagen[index]!;

    if (alt && alt.letzte_op_id === op_id) {
      const gebucht = liesEintraege(tabellen)
        .map((x) => x.eintrag)
        .filter((e) => e.wiederkehrend_id === alt.id && e.rev === alt.rev && alt.version === 1);
      return { vorlage: ohneOpId<Vorlage>(alt), gebucht: gebucht.map(fuerAntwort), rev: alt.rev };
    }

    const v = pruefe(daten.vorlage, tabellen);
    const felder = eingabeFelder(v);

    if (!alt) {
      const rev = naechsteRev(tabellen);
      const neu: GespeicherteVorlage = {
        ...felder,
        naechste_faelligkeit: naechsteFaelligkeit(felder, null),
        geaendert_von: person,
        geaendert_am: kontext.jetzt_text,
        version: 1,
        rev,
        letzte_op_id: op_id,
      };
      tabellen.haengeAn('Wiederkehrend', [vorlageZuZeile(neu)]);
      const gebucht = buche(tabellen, kontext.heute, kontext.jetzt_text, person, neu.id, rev);
      const gespeichert = liesZeilenAls<GespeicherteVorlage>(tabellen, 'Wiederkehrend').find((x) => x.id === neu.id)!;
      return { vorlage: ohneOpId<Vorlage>(gespeichert), gebucht, rev };
    }

    if (basis === null) throw konflikt(alt, 'Diese Vorlage gibt es schon.');
    if (basis !== alt.version) throw konflikt(alt, 'Die Vorlage wurde inzwischen geändert.');

    const taktGeaendert = TAKT.some((f) => felder[f] !== alt[f]);
    let faellig = taktGeaendert ? neueFaelligkeit(felder, letzteBuchung(tabellen, alt.id)) : alt.naechste_faelligkeit;
    // Peter, 18.12.2026: Wieder eingeschaltet bucht erst ab heute; verpasste Termine werden nicht nachgebucht.
    if (!alt.aktiv && felder.aktiv && faellig !== '' && faellig < kontext.heute) {
      faellig = naechsteFaelligkeit(felder, plusTage(kontext.heute, -1));
    }
    const rev = naechsteRev(tabellen);
    const neu: GespeicherteVorlage = {
      ...alt,
      ...felder,
      naechste_faelligkeit: faellig,
      geaendert_von: person,
      geaendert_am: kontext.jetzt_text,
      version: alt.version + 1,
      rev,
      letzte_op_id: op_id,
    };
    tabellen.schreibe('Wiederkehrend', index + 1, vorlageZuZeile(neu));
    return { vorlage: ohneOpId<Vorlage>(neu), gebucht: [], rev };
  });
}
