/**
 * Kleiner Vertrags-Server für die Tests der Datenschicht (Welle 2, 2D).
 * Spricht den Umschlag aus Teil 1, 1.4 und hält sich bei den Einträgen an die Regeln aus 1.6:
 * `op_id` macht Schreibaktionen wiederholbar, `version` erkennt Konflikte, `rev` zählt jede Änderung.
 * Er ersetzt `fetch` und kann Netzfehler, verlorene Antworten, HTML-Seiten und abgelaufene Sitzungen spielen.
 */
import { API_VERSION, type AnfrageUmschlag, type AntwortUmschlag, type Fehlercode, type FehlerDetails } from '@haushalt/shared/api';
import { berechneAnteile } from '@haushalt/shared/aufteilung';
import { findeDuplikate } from '@haushalt/shared/duplikat';
import { pruefeEintrag } from '@haushalt/shared/validierung';
import {
  AENDERBAR_NACH_ABRECHNUNG,
  EINSTELLUNGEN_STANDARD,
  START_KATEGORIEN,
  START_ZAHLUNGSARTEN,
  type Abrechnung,
  type Eintrag,
  type EintragEingabe,
  type Einstellungen,
  type GespeicherterFilter,
  type Kategorie,
  type Person,
  type Pruefstand,
  type Zahlungsart,
} from '@haushalt/shared/typen';

class Fehler extends Error {
  constructor(
    readonly code: Fehlercode,
    text: string,
    readonly details?: FehlerDetails,
  ) {
    super(text);
  }
}

const ZEIT = '2026-12-17T09:00:00Z';

export interface Aufruf {
  aktion: string;
  sitzung: string;
  daten: Record<string, unknown>;
  body: string;
  headers: Record<string, string>;
  method: string;
}

export class VertragsServer {
  heute = '2026-12-17';
  rev = 0;
  eintraege = new Map<string, Eintrag & { letzte_op_id: string }>();
  kategorien: Kategorie[] = START_KATEGORIEN.map((k, i) => ({ ...k, reihenfolge: i + 1, aktiv: true, geaendert_am: ZEIT, rev: 0 }));
  zahlungsarten: Zahlungsart[] = START_ZAHLUNGSARTEN.map((z, i) => ({ ...z, reihenfolge: i + 1, aktiv: true, geaendert_am: ZEIT, rev: 0 }));
  filter: GespeicherterFilter[] = [];
  abrechnungen: Abrechnung[] = [];
  pruefstand: Pruefstand[] = [
    { person: 'A', geprueft_bis: '', geaendert_von: '', geaendert_am: '', rev: 0 },
    { person: 'B', geprueft_bis: '', geaendert_von: '', geaendert_am: '', rev: 0 },
  ];
  einstellungen: Einstellungen = { ...EINSTELLUNGEN_STANDARD };
  belege = new Map<string, { mime: string; bild_base64: string }>();
  /** Antworten je `op_id` (Wiederholbarkeit). */
  ops = new Map<string, unknown>();
  /** Gültige Sitzungstoken → Person. */
  sitzungen = new Map<string, Person>();
  zaehlerSitzung = 0;
  aufrufe: Aufruf[] = [];
  /** IDs, die der nächste `sync` als heute gebucht meldet. */
  neuGebucht: string[] = [];

  // Störungen
  offline = false;
  html = false;
  /** Verarbeitet die nächste Anfrage, verwirft aber die Antwort (wie E9). */
  verwerfeNaechsteAntwort = false;
  /** Antwortet nie (für die Zeitgrenze). */
  haengt = false;
  /** Liefert bei der nächsten Antwort `sitzung_neu`. */
  sitzungNeu: string | null = null;
  /** Einmalige Fehler je Aktion. */
  einmalFehler = new Map<string, Fehlercode>();

  /** Meldet direkt eine Sitzung an (ohne `anmelden`). */
  gibSitzung(person: Person = 'A'): string {
    const token = `S-${person}-${++this.zaehlerSitzung}`;
    this.sitzungen.set(token, person);
    return token;
  }

  aufrufeVon(aktion: string): Aufruf[] {
    return this.aufrufe.filter((a) => a.aktion === aktion);
  }

  /** Ändert einen Eintrag „von der anderen Person“ direkt im Server. */
  aendereDirekt(id: string, felder: Partial<Eintrag>): Eintrag {
    const alt = this.eintraege.get(id);
    if (!alt) throw new Error('unbekannt');
    const neu = { ...alt, ...felder, version: alt.version + 1, rev: ++this.rev, geaendert_von: 'B' as Person };
    this.eintraege.set(id, neu);
    return neu;
  }

  readonly fetch = async (_url: unknown, init?: { method?: string; headers?: Record<string, string>; body?: string; signal?: AbortSignal }): Promise<Response> => {
    const body = String(init?.body ?? '');
    const umschlag = JSON.parse(body) as AnfrageUmschlag;
    this.aufrufe.push({
      aktion: umschlag.aktion,
      sitzung: umschlag.sitzung,
      daten: (umschlag.daten ?? {}) as Record<string, unknown>,
      body,
      headers: { ...(init?.headers ?? {}) },
      method: init?.method ?? 'GET',
    });
    if (this.offline) throw new TypeError('Failed to fetch');
    if (this.haengt) {
      return new Promise<Response>((_, nein) => {
        init?.signal?.addEventListener('abort', () => nein(new DOMException('abgebrochen', 'AbortError')));
      });
    }
    if (this.html) return antwortText('<!DOCTYPE html><html><body>Fehler</body></html>');
    const antwort = this.verarbeite(umschlag);
    if (this.verwerfeNaechsteAntwort) {
      this.verwerfeNaechsteAntwort = false;
      throw new TypeError('Antwort verloren');
    }
    return antwortText(JSON.stringify(antwort));
  };

  verarbeite(u: AnfrageUmschlag): AntwortUmschlag {
    try {
      if (u.v !== API_VERSION) throw new Fehler('API_VERSION', 'Version');
      const einmal = this.einmalFehler.get(u.aktion);
      if (einmal) {
        this.einmalFehler.delete(u.aktion);
        throw new Fehler(einmal, 'gespielt');
      }
      if (u.aktion === 'anmelden') return this.ok(this.anmelden(u.daten as { id_token: string }));
      const person = this.sitzungen.get(u.sitzung);
      if (!person) throw new Fehler('NICHT_ANGEMELDET', 'Bitte anmelden.');
      const d = (u.daten ?? {}) as Record<string, unknown>;
      const opId = typeof d['op_id'] === 'string' ? d['op_id'] : null;
      if (opId && this.ops.has(opId)) return this.ok(this.ops.get(opId));
      const daten = this.aktion(u.aktion, d, person);
      if (opId) this.ops.set(opId, daten);
      return this.ok(daten);
    } catch (e) {
      if (e instanceof Fehler) return { ok: false, fehler: { code: e.code, text: e.message, ...(e.details ? { details: e.details } : {}) } };
      return { ok: false, fehler: { code: 'SERVER', text: String(e) } };
    }
  }

  private ok(daten: unknown): AntwortUmschlag {
    const a: AntwortUmschlag = { ok: true, daten: daten as never, server_zeit: ZEIT };
    if (this.sitzungNeu) {
      a.sitzung_neu = this.sitzungNeu;
      this.sitzungen.set(this.sitzungNeu, 'A');
      this.sitzungNeu = null;
    }
    return a;
  }

  private anmelden(d: { id_token: string }) {
    if (d.id_token === 'drossel') throw new Fehler('NICHT_ANGEMELDET', 'Zu viele Versuche.', { grund: 'DROSSEL' });
    if (d.id_token === 'dev:C') throw new Fehler('NICHT_ERLAUBT', 'Kein Zugriff.');
    if (d.id_token !== 'dev:A' && d.id_token !== 'dev:B') throw new Fehler('NICHT_ANGEMELDET', 'Token ungültig.');
    const person: Person = d.id_token === 'dev:A' ? 'A' : 'B';
    return { sitzung: this.gibSitzung(person), person, namen: { A: 'Erste', B: 'Zweite' }, gueltig_bis: '2027-01-16T09:00:00Z' };
  }

  private aktion(aktion: string, d: Record<string, unknown>, person: Person): unknown {
    switch (aktion) {
      case 'sync':
        return this.sync(Number(d['seit_rev'] ?? 0));
      case 'eintrag_speichern':
        return this.speichere(d as never, person, String(d['op_id']));
      case 'eintrag_loeschen': {
        const e = this.eintraege.get(String(d['id']));
        if (!e) throw new Fehler('NICHT_GEFUNDEN', 'unbekannt');
        if (e.abrechnung_id) throw new Fehler('GESPERRT', 'abgerechnet');
        if (d['basis_version'] !== e.version) throw new Fehler('KONFLIKT', 'geändert', { aktuell: ohneOp(e) });
        const neu = { ...e, geloescht: Boolean(d['geloescht']), version: e.version + 1, rev: ++this.rev, letzte_op_id: String(d['op_id']) };
        this.eintraege.set(neu.id, neu);
        return { eintrag: ohneOp(neu), rev: this.rev };
      }
      case 'kategorien_speichern': {
        for (const k of (d['kategorien'] as Kategorie[]) ?? []) this.kategorien = ersetze(this.kategorien, { ...k, geaendert_am: ZEIT, rev: ++this.rev }, 'id');
        return { kategorien: this.kategorien, rev: this.rev };
      }
      case 'zahlungsarten_speichern': {
        for (const z of (d['zahlungsarten'] as Zahlungsart[]) ?? []) this.zahlungsarten = ersetze(this.zahlungsarten, { ...z, geaendert_am: ZEIT, rev: ++this.rev }, 'id');
        return { zahlungsarten: this.zahlungsarten, rev: this.rev };
      }
      case 'filter_speichern': {
        const f = { ...(d['filter'] as GespeicherterFilter), geaendert_von: person, geaendert_am: ZEIT, rev: ++this.rev };
        this.filter = ersetze(this.filter, f, 'id');
        return { filter: f, rev: this.rev };
      }
      case 'einstellungen_speichern': {
        this.einstellungen = { ...this.einstellungen, ...(d['werte'] as Partial<Einstellungen>) };
        this.rev++;
        return { einstellungen: this.einstellungen, rev: this.rev };
      }
      case 'konto_geprueft_setzen': {
        const p = { person: d['person'] as Person, geprueft_bis: String(d['geprueft_bis']), geaendert_von: person, geaendert_am: ZEIT, rev: ++this.rev };
        this.pruefstand = ersetze(this.pruefstand, p, 'person');
        return { pruefstand: this.pruefstand, rev: this.rev };
      }
      case 'beleg_auslesen': {
        const id = `drive-${this.belege.size + 1}`;
        this.belege.set(id, { mime: String(d['mime']), bild_base64: String(d['bild_base64']) });
        return { beleg_datei_id: id, vorschlag: null, ki_fehler: null };
      }
      case 'beleg_holen': {
        const b = this.belege.get(String(d['beleg_datei_id']));
        if (!b) throw new Fehler('NICHT_GEFUNDEN', 'unbekannt');
        return b;
      }
      default:
        this.rev++;
        return { rev: this.rev };
    }
  }

  private speichere(d: { basis_version: number | null; eintrag: EintragEingabe }, person: Person, opId: string) {
    const e = d.eintrag;
    const fehler = pruefeEintrag(e, this.kategorien, this.zahlungsarten, this.heute, { neu: d.basis_version === null });
    if (fehler.length) throw new Fehler('UNGUELTIG', 'ungültig', { felder: fehler });
    const alt = this.eintraege.get(e.id);
    if (alt) {
      if (d.basis_version === null) throw new Fehler('KONFLIKT', 'schon angelegt', { aktuell: ohneOp(alt) });
      if (alt.abrechnung_id) {
        const erlaubt = AENDERBAR_NACH_ABRECHNUNG as readonly string[];
        for (const k of Object.keys(e) as (keyof EintragEingabe)[]) {
          if (!erlaubt.includes(k) && (alt as unknown as Record<string, unknown>)[k] !== e[k]) throw new Fehler('GESPERRT', 'abgerechnet');
        }
      }
      if (d.basis_version !== alt.version) throw new Fehler('KONFLIKT', 'geändert', { aktuell: ohneOp(alt) });
    }
    const anteile = berechneAnteile(e.betrag_cent, e.bezahlt_von, e.teil_art, e.teil_a, e.teil_b);
    const neu: Eintrag & { letzte_op_id: string } = {
      ...e,
      zahlungsart_id: e.zahlungsart_id || 'konto',
      anteil_a_cent: anteile.a,
      anteil_b_cent: anteile.b,
      wiederkehrend_id: alt?.wiederkehrend_id ?? '',
      korrektur_zu: alt?.korrektur_zu ?? '',
      abrechnung_id: alt?.abrechnung_id ?? '',
      geloescht: alt?.geloescht ?? false,
      erfasst_von: alt?.erfasst_von ?? person,
      erfasst_am: alt?.erfasst_am ?? ZEIT,
      geaendert_von: person,
      geaendert_am: ZEIT,
      version: alt ? alt.version + 1 : 1,
      rev: ++this.rev,
      letzte_op_id: opId,
    };
    this.eintraege.set(neu.id, neu);
    const andere = [...this.eintraege.values()].filter((x) => x.id !== neu.id).map(ohneOp);
    return { eintrag: ohneOp(neu), moegliche_duplikate: findeDuplikate(neu, andere).map((x) => x.id), rev: this.rev };
  }

  private sync(seit: number) {
    const voll = seit === 0 || seit > this.rev;
    const grenze = voll ? -1 : seit;
    const neuer = <T extends { rev: number }>(liste: T[]) => liste.filter((x) => x.rev > grenze);
    return {
      rev: this.rev,
      voll,
      eintraege: neuer([...this.eintraege.values()].map(ohneOp)),
      kategorien: neuer(this.kategorien),
      zahlungsarten: neuer(this.zahlungsarten),
      filter: neuer(this.filter),
      abrechnungen: neuer(this.abrechnungen),
      pruefstand: neuer(this.pruefstand),
      wiederkehrend: [],
      neu_gebucht: this.neuGebucht,
      einstellungen: this.einstellungen,
      budgets: [],
      anlaesse: [],
      abzeichen: [],
      wuensche: [],
    };
  }
}

function ohneOp(e: Eintrag & { letzte_op_id?: string }): Eintrag {
  const { letzte_op_id: _weg, ...rest } = e;
  return rest;
}

function ersetze<T>(liste: T[], neu: T, schluessel: keyof T): T[] {
  const i = liste.findIndex((x) => x[schluessel] === neu[schluessel]);
  if (i < 0) return [...liste, neu];
  const kopie = [...liste];
  kopie[i] = neu;
  return kopie;
}

function antwortText(text: string): Response {
  return { ok: true, status: 200, text: async () => text } as unknown as Response;
}
