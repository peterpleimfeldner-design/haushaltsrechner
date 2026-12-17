/** Zufallsgenerator mit festem Startwert (mulberry32, Teil 4, 4.1). Gleicher Startwert, gleiche Folge. */
export interface Zufall {
  /** Zahl in [0, 1). */
  zahl(): number;
  /** Ganze Zahl von `min` bis `max`, beide eingeschlossen. */
  ganz(min: number, max: number): number;
  /** Wahr mit der Wahrscheinlichkeit `p`. */
  chance(p: number): boolean;
  waehle<T>(liste: readonly T[]): T;
}

export function mulberry32(startwert: number): Zufall {
  let a = startwert >>> 0;
  const zahl = (): number => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    zahl,
    ganz: (min, max) => min + Math.floor(zahl() * (max - min + 1)),
    chance: (p) => zahl() < p,
    waehle: (liste) => {
      if (liste.length === 0) throw new Error('Leere Liste');
      return liste[Math.floor(zahl() * liste.length)]!;
    },
  };
}
