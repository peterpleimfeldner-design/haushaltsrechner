/**
 * Entwurf des Erfassen-Blatts (Teil 1, 1.10 Bildverkleinerung Punkt 5; Test U14).
 * Vor dem Öffnen der Kamera sichert die Seite ihren Stand; Android beendet die App manchmal, während die
 * Kamera offen ist. Beim nächsten Öffnen von „Neuer Eintrag“ kommt der Stand zurück.
 *
 * Abweichung vom Plan: Der Plan nennt den IndexedDB-Speicher `entwurf` in `daten/db.ts`. Den dürfen die
 * Bildschirme nicht direkt nutzen, und der Zustand bietet keinen Zugang. Der Entwurf enthält nur Text
 * (das Foto selbst liegt nach dem Lesen in der Datenquelle), deshalb reicht `localStorage`.
 * In der Vorführung wird nichts gespeichert (kein Schreiben im Handy).
 */
import { quellenArt } from '../../zustand/index';
import type { Formular } from './formular';

export const ENTWURF_SCHLUESSEL = 'hr.erfassen.entwurf';

/** Ein Entwurf älter als einen Tag ist wertlos (Datum „heute“ stimmt nicht mehr sicher). */
const HOECHSTENS_MS = 24 * 60 * 60 * 1000;

interface Gespeichert {
  v: 1;
  am: number;
  formular: Formular;
}

export function sichereEntwurf(f: Formular): void {
  if (quellenArt.value === 'vorfuehrung') return;
  try {
    const wert: Gespeichert = { v: 1, am: Date.now(), formular: f };
    localStorage.setItem(ENTWURF_SCHLUESSEL, JSON.stringify(wert));
  } catch {
    // Voller oder gesperrter Speicher: Der Entwurf ist eine Hilfe, kein Muss.
  }
}

export function leseEntwurf(): Formular | null {
  if (quellenArt.value === 'vorfuehrung') return null;
  try {
    const roh = localStorage.getItem(ENTWURF_SCHLUESSEL);
    if (!roh) return null;
    const wert = JSON.parse(roh) as Partial<Gespeichert>;
    if (wert.v !== 1 || typeof wert.am !== 'number' || !wert.formular || Date.now() - wert.am > HOECHSTENS_MS) {
      loescheEntwurf();
      return null;
    }
    return wert.formular;
  } catch {
    return null;
  }
}

export function loescheEntwurf(): void {
  try {
    localStorage.removeItem(ENTWURF_SCHLUESSEL);
  } catch {
    // nichts zu tun
  }
}

// ───── Letzter Tag beim Nachtragen ─────

export const LETZTER_TAG_SCHLUESSEL = 'hr.erfassen.letzter_tag';
/** So lange gilt der Tag des letzten Eintrags als „man trägt gerade nach“. */
export const LETZTER_TAG_MS = 30 * 60 * 1000;

/**
 * Merkt den Tag eines eben gespeicherten Eintrags. Wer einen ganzen Monat nachträgt, gibt oft mehrere Belege
 * vom selben Tag ein; der nächste „Neue Eintrag“ beginnt dann bei diesem Tag statt bei heute (Rückmeldung 18.12.2026).
 */
export function merkeLetztenTag(datum: string, heute: string): void {
  if (quellenArt.value === 'vorfuehrung') return;
  try {
    if (datum === heute) sessionStorage.removeItem(LETZTER_TAG_SCHLUESSEL);
    else sessionStorage.setItem(LETZTER_TAG_SCHLUESSEL, JSON.stringify({ datum, am: Date.now() }));
  } catch {
    // nur eine Hilfe
  }
}

/** Tag des letzten Eintrags, wenn er vor heute liegt und vor höchstens 30 Minuten gespeichert wurde. */
export function leseLetztenTag(heute: string, jetzt = Date.now()): string | null {
  if (quellenArt.value === 'vorfuehrung') return null;
  try {
    const roh = sessionStorage.getItem(LETZTER_TAG_SCHLUESSEL);
    if (!roh) return null;
    const w = JSON.parse(roh) as { datum?: unknown; am?: unknown };
    if (typeof w.datum !== 'string' || typeof w.am !== 'number') return null;
    if (jetzt - w.am > LETZTER_TAG_MS || w.datum >= heute) return null;
    return w.datum;
  } catch {
    return null;
  }
}
