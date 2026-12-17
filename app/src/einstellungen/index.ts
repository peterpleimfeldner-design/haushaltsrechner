/**
 * Einstellungen am Gerät (Teil 1, 1.10): ein Eintrag `hr.einstellungen` in `localStorage`.
 * Lesen überlebt kaputtes JSON und ergänzt fehlende oder ungültige Felder mit den Standardwerten.
 * Ohne nutzbaren Speicher (z. B. privater Modus) gelten die Standardwerte, Schreiben wirft nie.
 */
import type { Filter } from '@haushalt/shared/typen';
import {
  EINSTELLUNGEN_SCHLUESSEL,
  STANDARD_EINSTELLUNGEN,
  THEMEN,
  type Einstellungen,
  type Modus,
  type ThemaId,
} from './typen';

export * from './typen';

type Roh = Record<string, unknown>;

const MODI: readonly Modus[] = ['system', 'hell', 'dunkel'];

function istObjekt(wert: unknown): wert is Roh {
  return typeof wert === 'object' && wert !== null && !Array.isArray(wert);
}

function objekt(wert: unknown): Roh {
  return istObjekt(wert) ? wert : {};
}

function wahrheit(wert: unknown, standard: boolean): boolean {
  return typeof wert === 'boolean' ? wert : standard;
}

function texte(wert: unknown): string[] {
  return Array.isArray(wert) ? wert.filter((x): x is string => typeof x === 'string') : [];
}

function textOderNull(wert: unknown): string | null {
  return typeof wert === 'string' ? wert : null;
}

/** Macht aus beliebigen Daten gültige Einstellungen; jede Liste ist neu (keine geteilten Standardwerte). */
export function normalisiere(roh: unknown): Einstellungen {
  const e = objekt(roh);
  const s = STANDARD_EINSTELLUNGEN;
  const tour = objekt(e['tour']);
  const tipps = objekt(e['tipps']);
  const zusatz = objekt(e['zusatz']);
  const auswertung = objekt(e['auswertung']);
  const version = tour['gesehen_version'];
  return {
    v: 1,
    thema: THEMEN.includes(e['thema'] as ThemaId) ? (e['thema'] as ThemaId) : s.thema,
    modus: MODI.includes(e['modus'] as Modus) ? (e['modus'] as Modus) : s.modus,
    bewegung_reduzieren: wahrheit(e['bewegung_reduzieren'], s.bewegung_reduzieren),
    tour: {
      gesehen_version: typeof version === 'number' && Number.isFinite(version) ? version : null,
      am: textOderNull(tour['am']),
    },
    tipps: { aus: wahrheit(tipps['aus'], s.tipps.aus), gesehen: texte(tipps['gesehen']) },
    zusatz: {
      rueckblick_gesehen: texte(zusatz['rueckblick_gesehen']),
      sparhinweis_weg: Array.isArray(zusatz['sparhinweis_weg'])
        ? zusatz['sparhinweis_weg']
            .filter(istObjekt)
            .filter((x) => typeof x['schluessel'] === 'string' && typeof x['monat'] === 'string')
            .map((x) => ({ schluessel: x['schluessel'] as string, monat: x['monat'] as string }))
        : [],
      budget_gezeigt: texte(zusatz['budget_gezeigt']),
      abzeichen_gemeldet: texte(zusatz['abzeichen_gemeldet']),
      stand_als_seilzug: wahrheit(zusatz['stand_als_seilzug'], s.zusatz.stand_als_seilzug),
    },
    auswertung: {
      ansicht: typeof auswertung['ansicht'] === 'string' ? auswertung['ansicht'] : s.auswertung.ansicht,
      // Den Filter prüft die Auswertung beim Anwenden; hier zählt nur, dass es ein Objekt ist.
      filter: istObjekt(auswertung['filter']) ? (auswertung['filter'] as unknown as Filter) : null,
    },
  };
}

/** Liest die Einstellungen dieses Geräts. Wirft nie. */
export function leseEinstellungen(): Einstellungen {
  try {
    const roh = localStorage.getItem(EINSTELLUNGEN_SCHLUESSEL);
    return normalisiere(roh === null ? null : JSON.parse(roh));
  } catch {
    return normalisiere(null);
  }
}

type Beobachter = (einstellungen: Einstellungen) => void;
const beobachter = new Set<Beobachter>();

function melde(aktuell: Einstellungen): void {
  for (const b of [...beobachter]) b(aktuell);
}

/** Schreibt die Einstellungen und meldet sie allen Beobachtern. Wirft nie. */
export function schreibeEinstellungen(einstellungen: Einstellungen): void {
  const neu = normalisiere(einstellungen);
  try {
    localStorage.setItem(EINSTELLUNGEN_SCHLUESSEL, JSON.stringify(neu));
  } catch {
    // Speicher voll oder gesperrt: Die Beobachter wenden die Wahl trotzdem an, sie gilt bis zum Neuladen.
  }
  melde(neu);
}

/** Liest, ändert und schreibt in einem Schritt. Liefert die neuen Einstellungen. */
export function aendereEinstellungen(aenderung: (alt: Einstellungen) => Einstellungen): Einstellungen {
  const neu = normalisiere(aenderung(leseEinstellungen()));
  schreibeEinstellungen(neu);
  return neu;
}

function beiSpeicherAenderung(ereignis: StorageEvent): void {
  if (ereignis.key === EINSTELLUNGEN_SCHLUESSEL || ereignis.key === null) melde(leseEinstellungen());
}

/**
 * Meldet jede Änderung, auch aus einem anderen Tab derselben App (Ereignis `storage`).
 * Liefert eine Funktion zum Abmelden.
 */
export function beobachteEinstellungen(fn: Beobachter): () => void {
  if (beobachter.size === 0 && typeof window !== 'undefined') window.addEventListener('storage', beiSpeicherAenderung);
  beobachter.add(fn);
  return () => {
    beobachter.delete(fn);
    if (beobachter.size === 0 && typeof window !== 'undefined') {
      window.removeEventListener('storage', beiSpeicherAenderung);
    }
  };
}
