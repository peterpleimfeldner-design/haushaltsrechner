import type { Anfrage, Antwort, FeldFehler } from '@haushalt/shared/api';
import { BUDGET_GESAMT, type Budget, type BudgetEingabe, type Person } from '@haushalt/shared/typen';
import { liesBlatt, naechsteRev } from '../tabellenzugriff';
import type { AktionsKontext, Zeile } from '../umgebung';
import { angemeldet, einmalig, istObjekt, istText, opIdVon, ungueltig } from './gemeinsam_2b';

/** Höchstes Budget je Monat (wie der größte Betrag eines Eintrags). */
const HOECHSTENS_CENT = 9_999_999;
const MONAT = /^\d{4}-(0[1-9]|1[0-2])$/;

function zeileZuBudget(z: Zeile): Budget {
  return {
    kategorie_id: String(z.kategorie_id), ab_monat: String(z.ab_monat), monat_cent: Number(z.monat_cent),
    geaendert_von: z.geaendert_von as Person, geaendert_am: String(z.geaendert_am), rev: Number(z.rev),
  };
}

/**
 * Aktion `budget_speichern` (Teil 1, 1.12): legt Budgets an oder ändert sie. Schlüssel ist Kategorie + `ab_monat`;
 * gleicher Schlüssel überschreibt, ein neuer Monat ergänzt eine Zeile (frühere Monate behalten ihr Budget).
 * Der Server prüft nur, dass die Kategorie existiert (oder `*` ist). Antwort: die gespeicherten Zeilen.
 * Wiederholung: Zwischenspeicher und dauerhaft über die Spalte `letzte_op_id`.
 */
export function budgetSpeichern(kontext: AktionsKontext, daten: Anfrage['budget_speichern']): Antwort['budget_speichern'] {
  const person = angemeldet(kontext);
  const op_id = opIdVon(daten);
  const roh: unknown = daten.budgets;
  if (!Array.isArray(roh) || roh.length === 0) throw ungueltig('Die Liste fehlt oder ist leer.', [{ feld: 'budgets', grund: 'leer' }]);
  if (roh.length > 200) throw ungueltig('Die Liste ist zu lang.', [{ feld: 'budgets', grund: 'zu_lang' }]);

  const felder: FeldFehler[] = [];
  const eingaben: BudgetEingabe[] = [];
  const gesehen = new Set<string>();
  roh.forEach((b: unknown, i) => {
    const pfad = `budgets[${i}]`;
    if (!istObjekt(b)) {
      felder.push({ feld: pfad, grund: 'kein_objekt' });
      return;
    }
    const vorher = felder.length;
    if (!istText(b.kategorie_id) || b.kategorie_id.trim() === '' || b.kategorie_id.length > 100) felder.push({ feld: `${pfad}.kategorie_id`, grund: 'fehlt' });
    if (!istText(b.ab_monat) || !MONAT.test(b.ab_monat)) felder.push({ feld: `${pfad}.ab_monat`, grund: 'format' });
    if (!Number.isInteger(b.monat_cent) || (b.monat_cent as number) < 0 || (b.monat_cent as number) > HOECHSTENS_CENT) felder.push({ feld: `${pfad}.monat_cent`, grund: 'zahl' });
    if (felder.length > vorher) return;
    const schluessel = `${b.kategorie_id as string}|${b.ab_monat as string}`;
    if (gesehen.has(schluessel)) {
      felder.push({ feld: pfad, grund: 'doppelt' });
      return;
    }
    gesehen.add(schluessel);
    eingaben.push({ kategorie_id: b.kategorie_id as string, ab_monat: b.ab_monat as string, monat_cent: b.monat_cent as number });
  });
  if (felder.length > 0) throw ungueltig('Die Budgets enthalten ungültige Angaben.', felder);

  return einmalig(kontext, op_id, () => {
    const { tabellen } = kontext.umgebung;
    const zeilen = liesBlatt(tabellen, 'Budgets');

    // Schon mit dieser op_id geschrieben (Zwischenspeicher abgelaufen): dieselbe Antwort ohne Schreiben.
    const frueher = zeilen.filter((z) => z.letzte_op_id === op_id);
    if (frueher.length > 0) {
      const budgets = eingaben.map((e) => frueher.find((z) => z.kategorie_id === e.kategorie_id && z.ab_monat === e.ab_monat)).filter((z): z is Zeile => !!z).map(zeileZuBudget);
      return { budgets, rev: Math.max(...budgets.map((x) => x.rev)) };
    }

    const kategorien = new Set(liesBlatt(tabellen, 'Kategorien').map((z) => String(z.id)));
    eingaben.forEach((e, i) => {
      if (e.kategorie_id !== BUDGET_GESAMT && !kategorien.has(e.kategorie_id)) felder.push({ feld: `budgets[${i}].kategorie_id`, grund: 'unbekannt' });
    });
    if (felder.length > 0) throw ungueltig('Diese Kategorie gibt es nicht.', felder);

    const rev = naechsteRev(tabellen);
    const budgets: Budget[] = [];
    const neu: Zeile[] = [];
    for (const e of eingaben) {
      const budget: Budget = { ...e, geaendert_von: person, geaendert_am: kontext.jetzt_text, rev };
      const zeile: Zeile = { ...budget, letzte_op_id: op_id };
      const i = zeilen.findIndex((z) => z.kategorie_id === e.kategorie_id && z.ab_monat === e.ab_monat);
      if (i >= 0) {
        tabellen.schreibe('Budgets', i + 1, zeile);
        zeilen[i] = zeile;
      } else {
        neu.push(zeile);
      }
      budgets.push(budget);
    }
    if (neu.length > 0) tabellen.haengeAn('Budgets', neu);
    tabellen.spuele();
    return { budgets, rev };
  });
}
