/**
 * Lokales Anwenden einer Schreibaktion (Teil 1, 1.10 „Zustand“): erst prüfen mit der gemeinsamen Logik,
 * dann in die lokale Kopie schreiben (Einträge mit `lokal_offen: true` und vorläufigen Anteilen) und so
 * antworten, wie der Server antworten würde. Danach reiht die echte Quelle die Aktion ein.
 *
 * Lokale Versionen sind die erwarteten Versionen des Servers: Neu → 1, Änderung → `basis_version + 1`.
 * So bauen mehrere Änderungen offline aufeinander auf, ohne dass später etwas umgerechnet werden muss.
 */
import type { Anfrage, Antwort, Ergebnis, FeldFehler, SchreibAktion } from '@haushalt/shared/api';
import { berechneAbrechnung } from '@haushalt/shared/abrechnung';
import { berechneAnteile } from '@haushalt/shared/aufteilung';
import { istGueltigesDatum } from '@haushalt/shared/datum';
import { findeDuplikate } from '@haushalt/shared/duplikat';
import {
  AENDERBAR_NACH_ABRECHNUNG,
  EINSTELLUNGEN_STANDARD,
  EINSTELLUNGEN_WERTE,
  ZAHLUNGSART_KONTO,
  type Abrechnung,
  type AbzeichenZeile,
  type Anlass,
  type Budget,
  type Eintrag,
  type EintragEingabe,
  type Einstellungen,
  type EinstellungSchluessel,
  type GespeicherterFilter,
  type Kategorie,
  type Person,
  type Pruefstand,
  type Vorlage,
  type Wunsch,
  type Zahlungsart,
} from '@haushalt/shared/typen';
import { normalisiere } from '@haushalt/shared/vorschlaege';
import { pruefeEintrag, pruefeGespeichertenFilter, pruefeKategorie, pruefeVorlage, pruefeZahlungsart } from '@haushalt/shared/validierung';
import type { LokaleDb } from './db';

/** Ein Eintrag in der lokalen Kopie; `lokal_offen` = Änderung noch nicht vom Server bestätigt. */
export type LokalerEintrag = Eintrag & { lokal_offen?: boolean };

export interface LokalKontext {
  db: LokaleDb;
  heute: string;
  jetztIso: string;
  person: Person;
}

export type Angewendet<A extends SchreibAktion> =
  | { ergebnis: Extract<Ergebnis<Antwort[A]>, { ok: true }>; bezug: string }
  | { ergebnis: Extract<Ergebnis<Antwort[A]>, { ok: false }>; bezug?: undefined };

type Roh = Record<string, unknown>;
const istText = (x: unknown): x is string => typeof x === 'string';
const istObjekt = (x: unknown): x is Roh => typeof x === 'object' && x !== null && !Array.isArray(x);

class Abbruch extends Error {
  constructor(
    readonly code: 'UNGUELTIG' | 'NICHT_GEFUNDEN' | 'GESPERRT' | 'KONFLIKT' | 'ABWEICHUNG',
    text: string,
    readonly details?: Roh,
  ) {
    super(text);
  }
}

function ungueltig(felder: FeldFehler[]): never {
  throw new Abbruch('UNGUELTIG', 'Die Eingabe ist nicht gültig.', { felder });
}

function verlange(bedingung: unknown, feld: string, grund = 'ungueltig'): void {
  if (!bedingung) ungueltig([{ feld, grund }]);
}

async function rev(db: LokaleDb): Promise<number> {
  return (await db.leseMeta<number>('rev')) ?? 0;
}

/** Erzeugt einen lokalen Eintrag aus der Eingabe (Anteile vorläufig berechnet). */
function baueEintrag(e: EintragEingabe, alt: LokalerEintrag | undefined, version: number, k: LokalKontext, extra: Partial<Eintrag> = {}): LokalerEintrag {
  const anteile = berechneAnteile(e.betrag_cent, e.bezahlt_von, e.teil_art, e.teil_a, e.teil_b);
  return {
    wiederkehrend_id: '',
    korrektur_zu: '',
    abrechnung_id: '',
    geloescht: false,
    erfasst_von: k.person,
    erfasst_am: k.jetztIso,
    rev: 0,
    ...(alt ?? {}),
    ...e,
    zahlungsart_id: e.zahlungsart_id || ZAHLUNGSART_KONTO,
    anteil_a_cent: anteile.a,
    anteil_b_cent: anteile.b,
    geaendert_von: k.person,
    geaendert_am: k.jetztIso,
    version,
    ...extra,
    lokal_offen: true,
  };
}

function pruefeEingabe(e: unknown): asserts e is EintragEingabe {
  verlange(istObjekt(e), 'eintrag');
  verlange(istText((e as Roh)['id']) && (e as Roh)['id'] !== '', 'id');
}

async function eintragSpeichern(d: Anfrage['eintrag_speichern'], k: LokalKontext) {
  pruefeEingabe(d.eintrag);
  verlange(d.basis_version === null || Number.isInteger(d.basis_version), 'basis_version');
  const e = d.eintrag;
  const [kategorien, zahlungsarten] = await Promise.all([k.db.alle<Kategorie>('kategorien'), k.db.alle<Zahlungsart>('zahlungsarten')]);
  const fehler = pruefeEintrag(e, kategorien, zahlungsarten, k.heute, { neu: d.basis_version === null });
  if (fehler.length) ungueltig(fehler);
  const alt = await k.db.hole<LokalerEintrag>('eintraege', e.id);
  if (alt && d.basis_version === null && !alt.lokal_offen) {
    throw new Abbruch('KONFLIKT', 'Diesen Eintrag gibt es schon.', { aktuell: alt });
  }
  if (alt?.abrechnung_id) {
    const frei = AENDERBAR_NACH_ABRECHNUNG as readonly string[];
    for (const feld of Object.keys(e) as (keyof EintragEingabe)[]) {
      if (frei.includes(feld)) continue;
      if ((alt as unknown as Roh)[feld] !== e[feld]) throw new Abbruch('GESPERRT', 'Der Eintrag ist abgerechnet.');
    }
  }
  const neu = baueEintrag(e, alt, d.basis_version === null ? 1 : d.basis_version + 1, k);
  await k.db.lege('eintraege', neu);
  const andere = (await k.db.alle<Eintrag>('eintraege')).filter((x) => x.id !== neu.id);
  const moegliche_duplikate = e.kein_duplikat ? [] : findeDuplikate(neu, andere).map((x) => x.id);
  return { daten: { eintrag: neu, moegliche_duplikate, rev: await rev(k.db) }, bezug: `eintrag:${e.id}` };
}

async function eintragLoeschen(d: Anfrage['eintrag_loeschen'], k: LokalKontext) {
  verlange(istText(d.id) && d.id !== '', 'id');
  verlange(Number.isInteger(d.basis_version), 'basis_version');
  verlange(typeof d.geloescht === 'boolean', 'geloescht');
  const alt = await k.db.hole<LokalerEintrag>('eintraege', d.id);
  if (!alt) throw new Abbruch('NICHT_GEFUNDEN', 'Den Eintrag gibt es nicht.');
  if (alt.abrechnung_id) throw new Abbruch('GESPERRT', 'Der Eintrag ist abgerechnet.');
  const neu: LokalerEintrag = { ...alt, geloescht: d.geloescht, version: d.basis_version + 1, geaendert_von: k.person, geaendert_am: k.jetztIso, lokal_offen: true };
  await k.db.lege('eintraege', neu);
  return { daten: { eintrag: neu, rev: await rev(k.db) }, bezug: `eintrag:${d.id}` };
}

async function eintragKorrigieren(d: Anfrage['eintrag_korrigieren'], k: LokalKontext) {
  verlange(istText(d.original_id) && d.original_id !== '', 'original_id');
  verlange(istText(d.storno_id) && d.storno_id !== '', 'storno_id');
  const original = await k.db.hole<LokalerEintrag>('eintraege', d.original_id);
  if (!original) throw new Abbruch('NICHT_GEFUNDEN', 'Den Eintrag gibt es nicht.');
  verlange(original.abrechnung_id !== '', 'original_id', 'nicht_abgerechnet');
  const alle = await k.db.alle<LokalerEintrag>('eintraege');
  verlange(!alle.some((x) => x.korrektur_zu === original.id && x.betrag_cent === -original.betrag_cent && !x.geloescht), 'original_id', 'schon_storniert');
  const storno: LokalerEintrag = {
    ...original,
    id: d.storno_id,
    datum: k.heute,
    betrag_cent: -original.betrag_cent,
    anteil_a_cent: -original.anteil_a_cent,
    anteil_b_cent: -original.anteil_b_cent,
    quelle: 'korrektur',
    korrektur_zu: original.id,
    kein_duplikat: true,
    abrechnung_id: '',
    geloescht: false,
    wiederkehrend_id: '',
    erfasst_von: k.person,
    erfasst_am: k.jetztIso,
    geaendert_von: k.person,
    geaendert_am: k.jetztIso,
    version: 1,
    rev: 0,
    lokal_offen: true,
  };
  let neu: LokalerEintrag | null = null;
  if (d.neu !== null && d.neu !== undefined) {
    pruefeEingabe(d.neu);
    const [kategorien, zahlungsarten] = await Promise.all([k.db.alle<Kategorie>('kategorien'), k.db.alle<Zahlungsart>('zahlungsarten')]);
    const fehler = pruefeEintrag(d.neu, kategorien, zahlungsarten, k.heute, { neu: true });
    if (fehler.length) ungueltig(fehler);
    neu = baueEintrag({ ...d.neu, quelle: 'korrektur', kein_duplikat: true }, undefined, 1, k, { korrektur_zu: original.id });
  }
  await k.db.legeAlle('eintraege', neu ? [storno, neu] : [storno]);
  return { daten: { storno, neu, rev: await rev(k.db) }, bezug: `korrektur:${original.id}` };
}

async function stammSpeichern<T extends Kategorie | Zahlungsart>(
  speicher: 'kategorien' | 'zahlungsarten',
  eingabe: unknown,
  pruefe: (x: T, alle: T[]) => FeldFehler[],
  k: LokalKontext,
): Promise<T[]> {
  verlange(Array.isArray(eingabe), speicher);
  const liste = eingabe as T[];
  for (const x of liste) verlange(istObjekt(x) && istText(x.id) && x.id !== '', 'id');
  const alt = await k.db.alle<T>(speicher);
  const gemischt = new Map(alt.map((x) => [x.id, x]));
  for (const x of liste) gemischt.set(x.id, { ...(gemischt.get(x.id) ?? { rev: 0 }), ...x, geaendert_am: k.jetztIso } as T);
  const alle = [...gemischt.values()];
  const fehler = liste.flatMap((x) => pruefe(gemischt.get(x.id)!, alle));
  if (fehler.length) ungueltig(fehler);
  await k.db.legeAlle(speicher, liste.map((x) => gemischt.get(x.id)!));
  return alle.sort((a, b) => a.reihenfolge - b.reihenfolge);
}

async function abrechnung(id: unknown, k: LokalKontext): Promise<Abrechnung> {
  verlange(istText(id) && id !== '', 'id');
  const a = await k.db.hole<Abrechnung>('abrechnungen', id as string);
  if (!a) throw new Abbruch('NICHT_GEFUNDEN', 'Die Abrechnung gibt es nicht.');
  return a;
}

async function wende<A extends SchreibAktion>(aktion: A, roh: unknown, k: LokalKontext): Promise<{ daten: unknown; bezug: string }> {
  verlange(istObjekt(roh), 'daten');
  const d = roh as Roh;
  if (aktion !== 'beleg_auslesen') verlange(istText(d['op_id']) && d['op_id'] !== '', 'op_id');
  switch (aktion) {
    case 'eintrag_speichern':
      return eintragSpeichern(d as unknown as Anfrage['eintrag_speichern'], k);
    case 'eintrag_loeschen':
      return eintragLoeschen(d as unknown as Anfrage['eintrag_loeschen'], k);
    case 'eintrag_korrigieren':
      return eintragKorrigieren(d as unknown as Anfrage['eintrag_korrigieren'], k);
    case 'kategorien_speichern': {
      const kategorien = await stammSpeichern<Kategorie>('kategorien', d['kategorien'], pruefeKategorie, k);
      return { daten: { kategorien, rev: await rev(k.db) }, bezug: 'kategorien' };
    }
    case 'zahlungsarten_speichern': {
      const zahlungsarten = await stammSpeichern<Zahlungsart>('zahlungsarten', d['zahlungsarten'], pruefeZahlungsart, k);
      return { daten: { zahlungsarten, rev: await rev(k.db) }, bezug: 'zahlungsarten' };
    }
    case 'filter_speichern': {
      const f = d['filter'] as GespeicherterFilter;
      verlange(istObjekt(f) && istText(f.id) && f.id !== '', 'id');
      const fehler = pruefeGespeichertenFilter(f);
      if (fehler.length) ungueltig(fehler);
      const alt = await k.db.hole<GespeicherterFilter>('filter', f.id);
      const neu: GespeicherterFilter = { ...alt, ...f, rev: alt?.rev ?? 0, geloescht: Boolean(f.geloescht), geaendert_von: k.person, geaendert_am: k.jetztIso };
      await k.db.lege('filter', neu);
      return { daten: { filter: neu, rev: await rev(k.db) }, bezug: `filter:${f.id}` };
    }
    case 'einstellungen_speichern': {
      const werte = d['werte'];
      verlange(istObjekt(werte), 'werte');
      for (const [s, w] of Object.entries(werte as Roh)) {
        const erlaubt = EINSTELLUNGEN_WERTE[s as EinstellungSchluessel];
        verlange(erlaubt && istText(w) && erlaubt.includes(w), s);
      }
      const alt = (await k.db.leseMeta<Partial<Einstellungen>>('einstellungen')) ?? {};
      const einstellungen = { ...EINSTELLUNGEN_STANDARD, ...alt, ...(werte as Partial<Einstellungen>) };
      await k.db.schreibeMeta('einstellungen', einstellungen);
      return { daten: { einstellungen, rev: await rev(k.db) }, bezug: 'einstellungen' };
    }
    case 'konto_geprueft_setzen': {
      const person = d['person'];
      const bis = d['geprueft_bis'];
      verlange(person === 'A' || person === 'B', 'person');
      verlange(bis === '' || (istText(bis) && istGueltigesDatum(bis)), 'geprueft_bis');
      const alt = await k.db.hole<Pruefstand>('pruefstand', person as string);
      await k.db.lege('pruefstand', { ...alt, rev: alt?.rev ?? 0, person, geprueft_bis: bis, geaendert_von: k.person, geaendert_am: k.jetztIso });
      const pruefstand = await k.db.alle<Pruefstand>('pruefstand');
      return { daten: { pruefstand, rev: await rev(k.db) }, bezug: `pruefstand:${person as string}` };
    }
    case 'wiederkehrend_speichern': {
      const v = d['vorlage'] as Vorlage;
      const basis = d['basis_version'];
      verlange(istObjekt(v) && istText(v.id) && v.id !== '', 'id');
      verlange(basis === null || Number.isInteger(basis), 'basis_version');
      const [kategorien, zahlungsarten] = await Promise.all([k.db.alle<Kategorie>('kategorien'), k.db.alle<Zahlungsart>('zahlungsarten')]);
      const fehler = pruefeVorlage(v, kategorien, zahlungsarten);
      if (fehler.length) ungueltig(fehler);
      const alt = await k.db.hole<Vorlage>('wiederkehrend', v.id);
      const vorlage: Vorlage = {
        ...alt,
        ...v,
        naechste_faelligkeit: alt?.naechste_faelligkeit ?? '',
        rev: alt?.rev ?? 0,
        zahlungsart_id: v.zahlungsart_id || ZAHLUNGSART_KONTO,
        geaendert_von: k.person,
        geaendert_am: k.jetztIso,
        version: basis === null ? 1 : (basis as number) + 1,
      };
      await k.db.lege('wiederkehrend', vorlage);
      return { daten: { vorlage, gebucht: [], rev: await rev(k.db) }, bezug: `vorlage:${v.id}` };
    }
    case 'abrechnung_abschliessen': {
      const id = d['id'];
      const bis = d['bis_datum'];
      const erwartet = d['erwartet'] as { anzahl: number; summe_cent: number; saldo_cent: number };
      verlange(istText(id) && id !== '', 'id');
      verlange(istText(bis) && istGueltigesDatum(bis), 'bis_datum');
      verlange(istObjekt(erwartet), 'erwartet');
      const eintraege = await k.db.alle<LokalerEintrag>('eintraege');
      const z = berechneAbrechnung(eintraege, bis as string);
      verlange(z.anzahl > 0, 'bis_datum', 'leer');
      if (z.anzahl !== erwartet.anzahl || z.summe_cent !== erwartet.summe_cent || z.saldo_cent !== erwartet.saldo_cent) {
        throw new Abbruch('ABWEICHUNG', 'Die Zahlen stimmen nicht mehr.', { anzahl: z.anzahl, summe_cent: z.summe_cent, saldo_cent: z.saldo_cent });
      }
      const a: Abrechnung = {
        id: id as string,
        von_datum: z.von_datum ?? (bis as string),
        bis_datum: bis as string,
        anzahl: z.anzahl,
        summe_cent: z.summe_cent,
        bezahlt_a_cent: z.bezahlt_a_cent,
        bezahlt_b_cent: z.bezahlt_b_cent,
        anteil_a_cent: z.anteil_a_cent,
        anteil_b_cent: z.anteil_b_cent,
        saldo_cent: z.saldo_cent,
        abgeschlossen_von: k.person,
        abgeschlossen_am: k.jetztIso,
        ausgeglichen_am: '',
        status: 'abgeschlossen',
        rev: 0,
      };
      const ids = new Set(z.ids);
      await k.db.legeAlle('eintraege', eintraege.filter((e) => ids.has(e.id)).map((e) => ({ ...e, abrechnung_id: a.id })));
      await k.db.lege('abrechnungen', a);
      return { daten: { abrechnung: a, rev: await rev(k.db) }, bezug: `abrechnung:${a.id}` };
    }
    case 'abrechnung_ausgeglichen': {
      const a = await abrechnung(d['id'], k);
      const am = d['ausgeglichen_am'];
      verlange(am === '' || (istText(am) && istGueltigesDatum(am)), 'ausgeglichen_am');
      const neu = { ...a, ausgeglichen_am: am as string };
      await k.db.lege('abrechnungen', neu);
      return { daten: { abrechnung: neu, rev: await rev(k.db) }, bezug: `abrechnung:${a.id}` };
    }
    case 'abrechnung_zuruecknehmen': {
      const a = await abrechnung(d['id'], k);
      verlange(a.status === 'abgeschlossen' && a.ausgeglichen_am === '', 'id', 'nicht_zuruecknehmbar');
      const neu: Abrechnung = { ...a, status: 'zurueckgenommen' };
      const eintraege = await k.db.alle<LokalerEintrag>('eintraege');
      await k.db.legeAlle('eintraege', eintraege.filter((e) => e.abrechnung_id === a.id).map((e) => ({ ...e, abrechnung_id: '' })));
      await k.db.lege('abrechnungen', neu);
      return { daten: { abrechnung: neu, rev: await rev(k.db) }, bezug: `abrechnung:${a.id}` };
    }
    case 'abmelden_ueberall':
      return { daten: { rev: await rev(k.db) }, bezug: 'abmelden_ueberall' };
    case 'budget_speichern': {
      const liste = d['budgets'];
      verlange(Array.isArray(liste), 'budgets');
      const neu: Budget[] = [];
      for (const b of liste as Budget[]) {
        verlange(istObjekt(b) && istText(b.kategorie_id) && b.kategorie_id !== '', 'kategorie_id');
        verlange(istText(b.ab_monat) && /^\d{4}-(0[1-9]|1[0-2])$/.test(b.ab_monat), 'ab_monat');
        verlange(Number.isInteger(b.monat_cent) && b.monat_cent >= 0 && b.monat_cent <= 9_999_999, 'monat_cent');
        neu.push({ ...b, rev: 0, geaendert_von: k.person, geaendert_am: k.jetztIso });
      }
      await k.db.legeAlle('budgets', neu);
      return { daten: { budgets: await k.db.alle<Budget>('budgets'), rev: await rev(k.db) }, bezug: 'budgets' };
    }
    case 'anlass_speichern': {
      const a = d['anlass'] as Anlass;
      verlange(istObjekt(a) && istText(a.id) && a.id !== '', 'id');
      const name = istText(a.name) ? a.name.trim() : '';
      verlange(name !== '', 'name', 'leer');
      verlange(Array.from(name).length <= 40 && !/[\r\n]/.test(name), 'name', 'zu_lang');
      verlange(a.von_datum === '' || (istText(a.von_datum) && istGueltigesDatum(a.von_datum)), 'von_datum');
      verlange(a.bis_datum === '' || (istText(a.bis_datum) && istGueltigesDatum(a.bis_datum)), 'bis_datum');
      const alle = await k.db.alle<Anlass>('anlaesse');
      const schluessel = normalisiere(name);
      verlange(a.geloescht || !alle.some((x) => x.id !== a.id && !x.geloescht && normalisiere(x.name) === schluessel), 'name', 'doppelt');
      const alt = alle.find((x) => x.id === a.id);
      const neu: Anlass = { ...alt, ...a, rev: alt?.rev ?? 0, name, geaendert_von: k.person, geaendert_am: k.jetztIso };
      await k.db.lege('anlaesse', neu);
      // Wie der Server: Umbenennen trifft alle Einträge mit dem alten Namen (Vergleich über `normalisiere`, auch
      // abgerechnete und gelöschte); `version` steigt, `rev` bekommt den nächsten lokalen Stand. Löschen ändert nichts.
      let geaenderte_eintraege = 0;
      const alterName = d['alter_name'];
      const aktuellerRev = await rev(k.db);
      if (istText(alterName) && alterName.trim() !== '' && alterName !== name) {
        const alt = normalisiere(alterName);
        const betroffen = (await k.db.alle<LokalerEintrag>('eintraege')).filter((e) => normalisiere(e.anlass) === alt && e.anlass !== name);
        geaenderte_eintraege = betroffen.length;
        await k.db.legeAlle(
          'eintraege',
          betroffen.map((e) => ({ ...e, anlass: name, version: e.version + 1, rev: aktuellerRev + 1, geaendert_von: k.person, geaendert_am: k.jetztIso })),
        );
      }
      return { daten: { anlass: neu, geaenderte_eintraege, rev: aktuellerRev }, bezug: `anlass:${a.id}` };
    }
    case 'abzeichen_pruefen':
      return { daten: { neu: [], rev: await rev(k.db) }, bezug: 'abzeichen_pruefen' };
    case 'wunsch_speichern': {
      const w = d['wunsch'] as Wunsch;
      verlange(istObjekt(w) && istText(w.id) && w.id !== '', 'id');
      verlange(w.person === 'A' || w.person === 'B', 'person');
      const text = istText(w.text) ? w.text.trim() : '';
      verlange(w.geloescht || text !== '', 'text', 'leer');
      verlange(Array.from(text).length <= 60, 'text', 'zu_lang');
      const alt = await k.db.hole<Wunsch>('wuensche', w.id);
      const neu: Wunsch = { ...alt, ...w, rev: alt?.rev ?? 0, text, geloescht: Boolean(w.geloescht), geaendert_am: k.jetztIso };
      await k.db.lege('wuensche', neu);
      return { daten: { wunsch: neu, rev: await rev(k.db) }, bezug: `wunsch:${w.id}` };
    }
    case 'belohnung_speichern': {
      const id = d['id'];
      verlange(istText(id) && id !== '', 'id');
      verlange(d['schritt'] === 'wunsch' || d['schritt'] === 'eingeloest', 'schritt');
      if (d['schritt'] === 'wunsch') verlange(istText(d['wunsch_id']) && d['wunsch_id'] !== '', 'wunsch_id');
      const alt = await k.db.hole<AbzeichenZeile>('abzeichen', id as string);
      if (!alt) throw new Abbruch('NICHT_GEFUNDEN', 'Das Abzeichen gibt es nicht.');
      let neu: AbzeichenZeile;
      if (d['schritt'] === 'eingeloest') {
        neu = { ...alt, status: 'eingeloest', eingeloest_am: k.heute };
      } else {
        const wunsch = await k.db.hole<Wunsch>('wuensche', d['wunsch_id'] as string);
        neu = { ...alt, status: 'offen', wunsch_text: wunsch?.text ?? alt.wunsch_text };
      }
      neu = { ...neu, geaendert_von: k.person, geaendert_am: k.jetztIso };
      await k.db.lege('abzeichen', neu);
      return { daten: { abzeichen: neu, rev: await rev(k.db) }, bezug: `abzeichen:${alt.id}` };
    }
    default:
      ungueltig([{ feld: 'aktion', grund: 'unbekannt' }]);
  }
}

/** Wendet eine Schreibaktion lokal an. Wirft nie. */
export async function wendeLokalAn<A extends SchreibAktion>(aktion: A, daten: Anfrage[A], k: LokalKontext): Promise<Angewendet<A>> {
  try {
    const r = await wende(aktion, daten, k);
    return { ergebnis: { ok: true, daten: r.daten as Antwort[A] }, bezug: r.bezug } as Angewendet<A>;
  } catch (e) {
    if (e instanceof Abbruch) {
      return { ergebnis: { ok: false, code: e.code, text: e.message, ...(e.details ? { details: e.details } : {}) } } as Angewendet<A>;
    }
    // Unerwartete Form der Daten (z. B. Teilung, die `berechneAnteile` ablehnt): als ungültig melden.
    return { ergebnis: { ok: false, code: 'UNGUELTIG', text: e instanceof Error ? e.message : String(e) } } as Angewendet<A>;
  }
}

/**
 * Schlüssel der Zeilen, die eine wartende Aktion betrifft (`<speicher>:<id>`).
 * Solange eine Aktion wartet, ersetzt weder ein Abgleich noch eine andere Antwort diese Zeilen.
 */
export function betroffeneZeilen(aktion: SchreibAktion, daten: unknown): string[] {
  const d = (istObjekt(daten) ? daten : {}) as Roh;
  const id = (x: unknown) => (istObjekt(x) && istText(x['id']) ? x['id'] : '');
  switch (aktion) {
    case 'eintrag_speichern':
      return [`eintraege:${id(d['eintrag'])}`];
    case 'eintrag_loeschen':
      return [`eintraege:${String(d['id'])}`];
    case 'eintrag_korrigieren':
      return [`eintraege:${String(d['storno_id'])}`, ...(istObjekt(d['neu']) ? [`eintraege:${id(d['neu'])}`] : [])];
    case 'kategorien_speichern':
      return ((d['kategorien'] as unknown[]) ?? []).map((k) => `kategorien:${id(k)}`);
    case 'zahlungsarten_speichern':
      return ((d['zahlungsarten'] as unknown[]) ?? []).map((k) => `zahlungsarten:${id(k)}`);
    case 'filter_speichern':
      return [`filter:${id(d['filter'])}`];
    case 'konto_geprueft_setzen':
      return [`pruefstand:${String(d['person'])}`];
    case 'wiederkehrend_speichern':
      return [`wiederkehrend:${id(d['vorlage'])}`];
    case 'abrechnung_abschliessen':
    case 'abrechnung_ausgeglichen':
    case 'abrechnung_zuruecknehmen':
      return [`abrechnungen:${String(d['id'])}`];
    case 'budget_speichern':
      return ((d['budgets'] as Roh[]) ?? []).map((b) => `budgets:${budgetSchluessel(b)}`);
    case 'anlass_speichern':
      return [`anlaesse:${id(d['anlass'])}`];
    case 'wunsch_speichern':
      return [`wuensche:${id(d['wunsch'])}`];
    case 'belohnung_speichern':
      return [`abzeichen:${String(d['id'])}`];
    case 'einstellungen_speichern':
      return Object.keys((d['werte'] as Roh) ?? {}).map((s) => `einstellungen:${s}`);
    default:
      return [];
  }
}

export function budgetSchluessel(b: Roh | Budget): string {
  const r = b as Roh;
  return `${String(r['kategorie_id'])}|${String(r['ab_monat'])}`;
}
