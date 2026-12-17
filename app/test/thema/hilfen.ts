/** Testhilfe: steuerbares `matchMedia` für Farbschema und Bewegung. */
import { vi } from 'vitest';

export interface Medien {
  dunkel: boolean;
  wenigBewegung: boolean;
  /** Ändert einen Wert und benachrichtigt alle Zuhörer der passenden Abfrage. */
  setze(art: 'dunkel' | 'wenigBewegung', wert: boolean): void;
  zuhoererAnzahl(): number;
}

export function stelleMedienEin(start: { dunkel?: boolean; wenigBewegung?: boolean } = {}): Medien {
  const zuhoerer = new Set<{ abfrage: string; fn: (e: { matches: boolean }) => void }>();
  const medien: Medien = {
    dunkel: start.dunkel ?? false,
    wenigBewegung: start.wenigBewegung ?? false,
    setze(art, wert) {
      medien[art] = wert;
      for (const z of zuhoerer) {
        const passt = art === 'dunkel' ? z.abfrage.includes('prefers-color-scheme') : z.abfrage.includes('reduced-motion');
        if (passt) z.fn({ matches: wert });
      }
    },
    zuhoererAnzahl: () => zuhoerer.size,
  };
  const trifft = (abfrage: string): boolean => {
    if (abfrage.includes('prefers-color-scheme: dark')) return medien.dunkel;
    if (abfrage.includes('prefers-reduced-motion: reduce')) return medien.wenigBewegung;
    return false;
  };
  vi.stubGlobal(
    'matchMedia',
    vi.fn((abfrage: string) => ({
      get matches() {
        return trifft(abfrage);
      },
      media: abfrage,
      addEventListener: (_t: string, fn: (e: { matches: boolean }) => void) => zuhoerer.add({ abfrage, fn }),
      removeEventListener: (_t: string, fn: (e: { matches: boolean }) => void) => {
        for (const z of zuhoerer) if (z.fn === fn && z.abfrage === abfrage) zuhoerer.delete(z);
      },
      addListener: () => undefined,
      removeListener: () => undefined,
      onchange: null,
      dispatchEvent: () => false,
    })),
  );
  return medien;
}
