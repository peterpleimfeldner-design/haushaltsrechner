import { describe, expect, it, vi } from 'vitest';
import { darfNeuLaden, fangeLadefehlerAb, LadeFehler, ladeSeiteSicher } from '../src/seitenladen';

function speicher() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
}
const Seite = () => null;

describe('Seiten sicher nachladen (Hängen nach neuer Fassung)', () => {
  it('lädt normal', async () => {
    expect(await ladeSeiteSicher(async () => Seite)).toBe(Seite);
  });

  it('zweiter Versuch, wenn der erste scheitert', async () => {
    const laden = vi.fn().mockRejectedValueOnce(new Error('weg')).mockResolvedValueOnce(Seite);
    const neuLaden = vi.fn();
    expect(await ladeSeiteSicher(laden, { neuLaden, speicher: speicher() })).toBe(Seite);
    expect(neuLaden).not.toHaveBeenCalled();
  });

  it('fehlt der Teil ganz: einmal neu laden, sonst Fehlerseite statt Hängen', async () => {
    const laden = vi.fn().mockRejectedValue(new TypeError('Failed to fetch dynamically imported module'));
    const neuLaden = vi.fn();
    const sp = speicher();
    let t = 1_000_000;
    const opt = { neuLaden, speicher: sp, jetzt: () => t };
    expect(await ladeSeiteSicher(laden, opt)).toBe(LadeFehler);
    expect(neuLaden).toHaveBeenCalledTimes(1);
    // gleich danach nicht noch einmal (keine Schleife)
    expect(await ladeSeiteSicher(laden, opt)).toBe(LadeFehler);
    expect(neuLaden).toHaveBeenCalledTimes(1);
    t += 61_000;
    await ladeSeiteSicher(laden, opt);
    expect(neuLaden).toHaveBeenCalledTimes(2);
  });

  it('ohne Sitzungsspeicher kein Neuladen', () => {
    expect(darfNeuLaden({ speicher: null })).toBe(false);
  });

  it('vite:preloadError löst einmal das Neuladen aus', () => {
    const neuLaden = vi.fn();
    fangeLadefehlerAb(window, { neuLaden, speicher: speicher(), jetzt: () => 5 });
    const e = new Event('vite:preloadError', { cancelable: true });
    window.dispatchEvent(e);
    expect(neuLaden).toHaveBeenCalledTimes(1);
    expect(e.defaultPrevented).toBe(true);
  });
});
