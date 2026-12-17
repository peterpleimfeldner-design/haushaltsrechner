/**
 * Die Ansichten der Auswertung (Teil 3, B6) zum Einhängen durch den Rahmen (Agent 3D).
 * Reihenfolge = Reihenfolge der Chips. Jede Komponente bekommt `AnsichtProps` aus `../vertrag`.
 * Die Einzelkategorie ist Teil der Ansicht „Kategorien“ (und der Verlauf eines Händlers Teil von „Händler“).
 * Welle 3, Agent 3F.
 */
import type { AuswertungsAnsicht } from '@haushalt/shared/typen';
import type { ComponentType } from 'preact';
import type { AnsichtProps } from '../vertrag';
import { Haendler } from './Haendler';
import { Kategorien } from './Kategorien';
import { Liste } from './Liste';
import { Ueberblick } from './Ueberblick';
import { Verlauf } from './Verlauf';

export interface AnsichtEintrag {
  id: AuswertungsAnsicht;
  titel: string;
  Komponente: ComponentType<AnsichtProps>;
}

export const ANSICHTEN: readonly AnsichtEintrag[] = [
  { id: 'ueberblick', titel: 'Überblick', Komponente: Ueberblick },
  { id: 'kategorien', titel: 'Kategorien', Komponente: Kategorien },
  { id: 'verlauf', titel: 'Verlauf', Komponente: Verlauf },
  { id: 'haendler', titel: 'Händler', Komponente: Haendler },
  { id: 'liste', titel: 'Liste', Komponente: Liste },
];

export { Haendler, Kategorien, Liste, Ueberblick, Verlauf };

/** Koordination Welle 3: Form, die der Rahmen (3D, `../register.ts`) erwartet. */
export const ansichten = ANSICHTEN.map((a) => ({ id: a.id, name: a.titel, ansicht: a.Komponente }));
