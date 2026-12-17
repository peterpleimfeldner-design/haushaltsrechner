/**
 * Baustein `Avatar` (Teil 3, 3.7 und 3.15): runde Fläche in der Personenfarbe mit den Initialen
 * (Standard) oder einem der zehn eigenen Zeichen. Größen 24, 40 und 72 px.
 *
 * Der Name steht in der Oberfläche immer neben dem Avatar; das Avatar trägt nie allein die
 * Bedeutung. Für Vorleseprogramme trägt es trotzdem den Namen.
 */
import type { Person } from '@haushalt/shared/typen';
import { AVATAR_ZEICHEN } from './zeichen';

export type AvatarGroesse = 24 | 40 | 72;

export interface AvatarEigenschaften {
  person: Person;
  /** Anzeigename der Person, z. B. „Peter“. */
  name: string;
  /** Gespeicherte Kennung (`avatar_A` / `avatar_B`). Fehlt sie oder ist sie unbekannt: Initialen. */
  kennung?: string;
  groesse?: AvatarGroesse;
}

/** Erster Buchstabe des Namens in Großschrift; „?“, wenn der Name leer ist. */
export function initialen(name: string): string {
  const erstes = [...name.trim()][0];
  return erstes ? erstes.toLocaleUpperCase('de-AT') : '?';
}

function istZeichen(kennung: string | undefined): kennung is keyof typeof AVATAR_ZEICHEN {
  return kennung !== undefined && Object.hasOwn(AVATAR_ZEICHEN, kennung);
}

export function Avatar({ person, name, kennung, groesse = 40 }: AvatarEigenschaften) {
  const klein = person === 'A' ? 'a' : 'b';
  const Zeichen = istZeichen(kennung) ? AVATAR_ZEICHEN[kennung] : null;
  return (
    <span
      class={`avatar avatar-${klein}`}
      role="img"
      aria-label={name}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flex: 'none',
        width: `${groesse}px`,
        height: `${groesse}px`,
        borderRadius: '50%',
        overflow: 'hidden',
        background: `var(--${klein})`,
        color: `var(--auf-${klein})`,
        fontFamily: 'var(--schrift-zahl)',
        fontWeight: 700,
        fontSize: `${Math.round(groesse * 0.45)}px`,
        lineHeight: 1,
      }}
    >
      {Zeichen ? <Zeichen /> : <span aria-hidden="true">{initialen(name)}</span>}
    </span>
  );
}
