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
