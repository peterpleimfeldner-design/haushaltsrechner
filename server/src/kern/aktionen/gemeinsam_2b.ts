/**
 * Gemeinsame Bausteine der Aktionen von Agent 2B (Abrechnung, Stammdaten, Einstellungen, Prüfstand, Abmelden).
 *
 * Wiederholbarkeit (Teil 1, 1.6): Jede Aktion läuft unter der Sperre. Die Antwort wird unter `op_<op_id>`
 * sechs Stunden im Zwischenspeicher gehalten; dieselbe `op_id` liefert dann dieselbe Antwort, ohne zu schreiben.
 * Blätter mit Spalte `letzte_op_id` (Filter, Abrechnungen) prüfen zusätzlich dauerhaft über diese Spalte,
 * weil Blätter ohne diese Spalte (Kategorien, Zahlungsarten, Einstellungen, Prüfstand) nur den Zwischenspeicher haben.
 */
import type { FeldFehler } from '@haushalt/shared/api';
import type { Abrechnung, Person } from '@haushalt/shared/typen';
import { liesBlatt, naechsteRev } from '../tabellenzugriff';
import { AktionsFehler, type AktionsKontext, type Zeile } from '../umgebung';

/** Höchste Frist von CacheService. */
const MERKER_SEKUNDEN = 21_600;

export function istText(wert: unknown): wert is string {
  return typeof wert === 'string';
}

export function istObjekt(wert: unknown): wert is Record<string, unknown> {
  return typeof wert === 'object' && wert !== null && !Array.isArray(wert);
}

export function ungueltig(text: string, felder: FeldFehler[]): AktionsFehler {
  return new AktionsFehler('UNGUELTIG', text, { felder });
}

/** Die angemeldete Person; ohne Person (nur bei `anmelden` möglich) → `NICHT_ANGEMELDET`. */
export function angemeldet(kontext: AktionsKontext): Person {
  if (kontext.person !== 'A' && kontext.person !== 'B') throw new AktionsFehler('NICHT_ANGEMELDET', 'Bitte anmelden.');
  return kontext.person;
}

/** Prüft, dass `daten` ein Objekt mit nicht leerer `op_id` ist, und liefert die `op_id`. */
export function opIdVon(daten: unknown): string {
  const op_id = istObjekt(daten) ? daten.op_id : undefined;
  if (!istText(op_id) || op_id.trim() === '' || op_id.length > 100) {
    throw ungueltig('Die Anfrage hat keine gültige op_id.', [{ feld: 'op_id', grund: 'fehlt' }]);
  }
  return op_id;
}

/**
 * Führt `arbeit` unter der Sperre aus und merkt sich die Antwort unter der `op_id`.
 * Liegt für die `op_id` schon eine Antwort vor, kommt sie ohne Schreiben zurück.
 */
export function einmalig<T>(kontext: AktionsKontext, op_id: string, arbeit: () => T): T {
  const { sperre, zwischenspeicher } = kontext.umgebung;
  const schluessel = `op_${op_id}`;
  return sperre.mit(() => {
    const gemerkt = zwischenspeicher.hole(schluessel);
    if (gemerkt !== null) return JSON.parse(gemerkt) as T;
    const antwort = arbeit();
    try {
      zwischenspeicher.setze(schluessel, JSON.stringify(antwort), MERKER_SEKUNDEN);
    } catch {
      // Zu große Antwort oder Ausfall des Zwischenspeichers: Die Aktion ist trotzdem gelungen.
    }
    return antwort;
  });
}

// ───────────────────────── Abrechnungen ─────────────────────────

export function zeileZuAbrechnung(z: Zeile): Abrechnung {
  return {
    id: String(z.id),
    von_datum: String(z.von_datum),
    bis_datum: String(z.bis_datum),
    anzahl: Number(z.anzahl),
    summe_cent: Number(z.summe_cent),
    bezahlt_a_cent: Number(z.bezahlt_a_cent),
    bezahlt_b_cent: Number(z.bezahlt_b_cent),
    anteil_a_cent: Number(z.anteil_a_cent),
    anteil_b_cent: Number(z.anteil_b_cent),
    saldo_cent: Number(z.saldo_cent),
    abgeschlossen_von: z.abgeschlossen_von as Person,
    abgeschlossen_am: String(z.abgeschlossen_am),
    ausgeglichen_am: String(z.ausgeglichen_am),
    status: z.status === 'zurueckgenommen' ? 'zurueckgenommen' : 'abgeschlossen',
    rev: Number(z.rev),
  };
}

export function abrechnungZuZeile(a: Abrechnung, letzte_op_id: string): Zeile {
  return { ...a, letzte_op_id };
}

/** Sucht eine Abrechnung über die ID; liefert Zeilennummer (ab 1) und normalisierte Zeile. */
export function findeAbrechnung(kontext: AktionsKontext, id: string): { nr: number; zeile: Zeile } | null {
  const zeilen = liesBlatt(kontext.umgebung.tabellen, 'Abrechnungen');
  const i = zeilen.findIndex((z) => z.id === id);
  return i < 0 ? null : { nr: i + 1, zeile: zeilen[i]! };
}

/** Prüft die gemeinsame Form `{ op_id, id }` und liefert die ID. */
export function abrechnungsIdVon(daten: unknown): string {
  const id = istObjekt(daten) ? daten.id : undefined;
  if (!istText(id) || id.trim() === '') throw ungueltig('Die Abrechnung fehlt.', [{ feld: 'id', grund: 'fehlt' }]);
  return id;
}

// ───────────────────────── Kategorien und Zahlungsarten ─────────────────────────

/** Eine Zeile der Blätter `Kategorien` und `Zahlungsarten` (gleiche Spalten). */
export interface StammZeile {
  id: string;
  name: string;
  symbol: string;
  reihenfolge: number;
  aktiv: boolean;
  geaendert_am: string;
  rev: number;
}

type StammEingabe = Pick<StammZeile, 'id' | 'name' | 'symbol' | 'reihenfolge' | 'aktiv'>;

function zeileZuStamm(z: Zeile): StammZeile {
  return {
    id: String(z.id), name: String(z.name), symbol: String(z.symbol), reihenfolge: Number(z.reihenfolge),
    aktiv: z.aktiv === true, geaendert_am: String(z.geaendert_am), rev: Number(z.rev),
  };
}

/**
 * Gemeinsamer Ablauf von `kategorien_speichern` und `zahlungsarten_speichern`: Anlegen, Umbenennen,
 * Reihenfolge und Abschalten in einem Zug. Geprüft wird jede Eingabe gegen die Liste nach der Änderung
 * (so darf ein Name wandern, wenn die alte Zeile im selben Zug abgeschaltet wird). Liefert die ganze Liste.
 */
export function speichereStammliste(
  kontext: AktionsKontext,
  daten: unknown,
  blatt: 'Kategorien' | 'Zahlungsarten',
  feld: 'kategorien' | 'zahlungsarten',
  pruefe: (eintrag: StammEingabe, alle: readonly StammEingabe[]) => FeldFehler[],
): { liste: StammZeile[]; rev: number } {
  angemeldet(kontext);
  const op_id = opIdVon(daten);
  const roh = (daten as Record<string, unknown>)[feld];
  if (!Array.isArray(roh) || roh.length === 0) throw ungueltig('Die Liste fehlt oder ist leer.', [{ feld, grund: 'leer' }]);

  const felder: FeldFehler[] = [];
  const eingaben: StammEingabe[] = [];
  const gesehen = new Set<string>();
  roh.forEach((e: unknown, i) => {
    const pfad = `${feld}[${i}]`;
    if (!istObjekt(e)) {
      felder.push({ feld: pfad, grund: 'kein_objekt' });
      return;
    }
    const vorher = felder.length;
    if (!istText(e.id) || e.id.trim() === '' || e.id.length > 100) felder.push({ feld: `${pfad}.id`, grund: 'fehlt' });
    else if (gesehen.has(e.id)) felder.push({ feld: `${pfad}.id`, grund: 'doppelt' });
    if (!istText(e.name)) felder.push({ feld: `${pfad}.name`, grund: 'leer' });
    if (!istText(e.symbol) || e.symbol.trim() === '' || e.symbol.length > 40) felder.push({ feld: `${pfad}.symbol`, grund: 'fehlt' });
    if (!Number.isInteger(e.reihenfolge)) felder.push({ feld: `${pfad}.reihenfolge`, grund: 'zahl' });
    if (typeof e.aktiv !== 'boolean') felder.push({ feld: `${pfad}.aktiv`, grund: 'wahrheitswert' });
    if (felder.length > vorher) return;
    gesehen.add(e.id as string);
    eingaben.push({
      id: e.id as string, name: (e.name as string).trim(), symbol: e.symbol as string,
      reihenfolge: e.reihenfolge as number, aktiv: e.aktiv as boolean,
    });
  });
  if (felder.length > 0) throw ungueltig('Die Liste enthält ungültige Angaben.', felder);

  return einmalig(kontext, op_id, () => {
    const { tabellen } = kontext.umgebung;
    const bestand = liesBlatt(tabellen, blatt).map(zeileZuStamm);
    const nachher: StammEingabe[] = bestand.map((b) => eingaben.find((e) => e.id === b.id) ?? b);
    for (const e of eingaben) if (!bestand.some((b) => b.id === e.id)) nachher.push(e);

    eingaben.forEach((e, i) => {
      for (const f of pruefe(e, nachher)) felder.push({ feld: `${feld}[${i}].${f.feld}`, grund: f.grund });
    });
    if (felder.length > 0) throw ungueltig('Die Liste enthält ungültige Angaben.', felder);

    const rev = naechsteRev(tabellen);
    const neu: StammZeile[] = [];
    for (const e of eingaben) {
      const zeile: StammZeile = { ...e, geaendert_am: kontext.jetzt_text, rev };
      const i = bestand.findIndex((b) => b.id === e.id);
      if (i >= 0) {
        tabellen.schreibe(blatt, i + 1, { ...zeile });
        bestand[i] = zeile;
      } else {
        neu.push(zeile);
      }
    }
    if (neu.length > 0) tabellen.haengeAn(blatt, neu.map((z) => ({ ...z })));
    tabellen.spuele();
    return { liste: [...bestand, ...neu], rev };
  });
}
