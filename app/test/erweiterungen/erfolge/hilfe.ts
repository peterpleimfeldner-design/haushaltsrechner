/**
 * Hilfen für die Tests der Erfolge (Welle 5, Agent 5D): eine Attrappe der Datenquelle, die die drei Aktionen
 * der Erfolge im Bestand nachspielt und jeden Aufruf mitschreibt. Endet nicht auf `.test.ts`.
 */
import type { AbzeichenZeile, Eintrag, Person, Wunsch, WunschEingabe } from '@haushalt/shared/typen';
import { attrappe, eintrag, type Attrappe } from '../../seiten/eintraege/hilfen';

export function zeile(abzeichen_id: AbzeichenZeile['abzeichen_id'], empfaenger: Person, teil: Partial<AbzeichenZeile> = {}): AbzeichenZeile {
  return {
    id: `${abzeichen_id}-${empfaenger}`, abzeichen_id, empfaenger, team: false, erreicht_am: '2026-11-14', wunsch_text: '', status: 'wunsch_fehlt',
    eingeloest_am: '', geaendert_von: empfaenger, geaendert_am: '2026-11-14T10:00:00Z', rev: 1, ...teil,
  };
}

export function wunsch(id: string, person: Person, text: string, geloescht = false): Wunsch {
  return { id, person, text, geloescht, geaendert_am: '2026-11-01T10:00:00Z', rev: 1 };
}

/** `anzahl` Einträge von `person` mit oder ohne Foto. */
export function belege(anzahl: number, person: Person, foto: boolean, praefix: string): Eintrag[] {
  return Array.from({ length: anzahl }, (_, i) =>
    eintrag({ id: `${praefix}${i}`, erfasst_von: person, bezahlt_von: person, beleg_datei_id: foto ? `d-${praefix}${i}` : '', erfasst_am: `2026-11-0${1 + (i % 9)}T10:00:00.000Z` }),
  );
}

/** Attrappe mit Erfolgs-Aktionen; ohne eigene Einträge, wenn `eintraege` gesetzt ist. */
export function erfolgsQuelle(opt: Parameters<typeof attrappe>[0] = {}): Attrappe {
  const q = attrappe(opt);
  const basis = q.fuehreAus;
  q.fuehreAus = (async (aktion: string, daten: unknown) => {
    const d = daten as Record<string, unknown>;
    if (aktion === 'abzeichen_pruefen') {
      q.aufrufe.push({ aktion, daten });
      return { ok: true, daten: { neu: [], rev: 1 } };
    }
    if (aktion === 'wunsch_speichern') {
      q.aufrufe.push({ aktion, daten });
      const w = d['wunsch'] as WunschEingabe;
      const neu = { ...w, geaendert_am: '2026-12-01T10:00:00Z', rev: 2 };
      const i = q.bestand.wuensche.findIndex((x) => x.id === w.id);
      if (i >= 0) q.bestand.wuensche[i] = neu;
      else q.bestand.wuensche.push(neu);
      return { ok: true, daten: { wunsch: neu, rev: 2 } };
    }
    if (aktion === 'belohnung_speichern') {
      q.aufrufe.push({ aktion, daten });
      const z = q.bestand.abzeichen.find((x) => x.id === d['id'])!;
      if (d['schritt'] === 'wunsch') {
        const w = q.bestand.wuensche.find((x) => x.id === d['wunsch_id']);
        z.wunsch_text = w?.text ?? 'Gezogen';
        z.status = 'offen';
      } else {
        z.status = 'eingeloest';
        z.eingeloest_am = '2026-12-01';
      }
      return { ok: true, daten: { abzeichen: z, rev: 3 } };
    }
    return basis(aktion as never, daten as never);
  }) as Attrappe['fuehreAus'];
  return q;
}

export function aufrufeVon(q: Attrappe, aktion: string): unknown[] {
  return q.aufrufe.filter((a) => a.aktion === aktion).map((a) => a.daten);
}
