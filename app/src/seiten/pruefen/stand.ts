/**
 * Wann dieser Bildschirm zuletzt erfolgreich abgeglichen hat (für „Stand von 09:12“ und
 * „Stand älter als 1 Stunde → von selbst abgleichen“). Der Zustand (2D) bietet keinen Zeitpunkt des
 * letzten Abgleichs an; deshalb merken sich Prüfen und Abrechnung ihn hier selbst (Bericht 3C).
 */
import { signal } from '@preact/signals';
import { gleicheAb, netz } from '../../zustand/index';

/** Millisekunden seit 1970 oder `null`, wenn in dieser Sitzung noch nicht abgeglichen. */
export const abgeglichenUm = signal<number | null>(null);

export const EINE_STUNDE_MS = 60 * 60 * 1000;

let uhr: () => number = Date.now;

/** Nur für Tests. */
export function setzeUhr(neu: (() => number) | null): void {
  uhr = neu ?? Date.now;
}

export function jetzt(): number {
  return uhr();
}

/** Gleicht ab. Liefert `true`, wenn der Server erreichbar war. Wirft nie. */
export async function holeStand(): Promise<boolean> {
  await gleicheAb();
  const ok = netz.value === 'online';
  if (ok) abgeglichenUm.value = uhr();
  return ok;
}

/** Wahr, wenn online und der letzte Abgleich fehlt oder älter als eine Stunde ist. */
export function standVeraltet(): boolean {
  if (netz.value !== 'online') return false;
  const um = abgeglichenUm.value;
  return um === null || uhr() - um > EINE_STUNDE_MS;
}
