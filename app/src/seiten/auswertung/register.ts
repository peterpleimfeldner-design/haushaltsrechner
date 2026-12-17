/**
 * Registrierung der Ansichten der Auswertung (B6). Welle 3, Agent 3D.
 *
 * So hängt Agent 3F seine Ansichten ein: Das Modul `ansichten/index.ts` (oder `.tsx`) exportiert
 *
 *   export const ansichten: readonly AnsichtEintrag[] = [
 *     { id: 'ueberblick', name: 'Überblick', ansicht: Ueberblick },
 *     …
 *   ];
 *
 * mit `import type { AnsichtEintrag } from '../register'`. Jede `ansicht` bekommt `AnsichtProps` aus `vertrag.ts`.
 * Der Rahmen lädt das Modul per `import.meta.glob` (eigener Bündelteil). Fehlt es oder fehlt eine der fünf
 * Grund-Ansichten, zeigt der Rahmen an ihrer Stelle einen Platzhalter; der Build gelingt auch ohne 3F.
 * Ansichten der Erweiterungen (`auswertungAnsichten`) folgen nach den fünf Grund-Ansichten.
 */
import type { AuswertungsAnsicht } from '@haushalt/shared/typen';
import type { Komponente } from '../../router';
import type { AnsichtProps } from './vertrag';

export interface AnsichtEintrag {
  id: AuswertungsAnsicht | string;
  name: string;
  ansicht: Komponente<AnsichtProps>;
}

/** Ein Chip der Ansichten; `ansicht: null` = noch nicht gebaut (Platzhalter). */
export interface AnsichtWahl {
  id: string;
  name: string;
  ansicht: Komponente<AnsichtProps> | null;
}

export const GRUND_ANSICHTEN: readonly { id: AuswertungsAnsicht; name: string }[] = [
  { id: 'ueberblick', name: 'Überblick' },
  { id: 'kategorien', name: 'Kategorien' },
  { id: 'verlauf', name: 'Verlauf' },
  { id: 'haendler', name: 'Händler' },
  { id: 'liste', name: 'Liste' },
];

type AnsichtenModul = { ansichten?: readonly AnsichtEintrag[] };

const module = import.meta.glob<AnsichtenModul>('./ansichten/index.{ts,tsx}');

let lader: () => Promise<readonly AnsichtEintrag[]> = async () => {
  const laden = Object.values(module)[0];
  if (!laden) return [];
  try {
    return (await laden()).ansichten ?? [];
  } catch {
    return [];
  }
};

/** Für Tests: eigene Ansichten statt des Moduls von 3F. */
export function setzeAnsichtenLader(neu: () => Promise<readonly AnsichtEintrag[]>): void {
  lader = neu;
}

export function ladeAnsichten(): Promise<readonly AnsichtEintrag[]> {
  return lader();
}

/** Fünf Grund-Ansichten (gebaut oder Platzhalter), dann die der Erweiterungen. */
export function ansichtenListe(gebaut: readonly AnsichtEintrag[], zusatz: readonly AnsichtEintrag[]): AnsichtWahl[] {
  const grund: AnsichtWahl[] = GRUND_ANSICHTEN.map((g) => {
    const x = gebaut.find((a) => a.id === g.id);
    return { id: g.id, name: x?.name ?? g.name, ansicht: x?.ansicht ?? null };
  });
  const weitere = [...gebaut.filter((a) => !GRUND_ANSICHTEN.some((g) => g.id === a.id)), ...zusatz]
    .filter((a, i, alle) => alle.findIndex((b) => b.id === a.id) === i && !GRUND_ANSICHTEN.some((g) => g.id === a.id))
    .map((a) => ({ id: a.id, name: a.name, ansicht: a.ansicht }));
  return [...grund, ...weitere];
}
