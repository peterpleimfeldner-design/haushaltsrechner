/** Anmelden des Service Workers mit der Basis `/haushaltsrechner/`, Nachricht „neue Version“, Manifest-Link, Netz. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  beobachteNetz,
  bindeManifestEin,
  geraetOnline,
  ladeNeueVersion,
  neueVersionBereit,
  registriereServiceWorker,
  setzePwaZurueck,
} from '../../src/pwa/registrierung';

function attrappe() {
  const zuhoerer: Record<string, (e: unknown) => void> = {};
  const aktiv = { postMessage: vi.fn() };
  const sw = {
    controller: null as null | { postMessage: (n: unknown, p?: MessagePort[]) => void },
    addEventListener: (typ: string, fn: (e: unknown) => void) => {
      zuhoerer[typ] = fn;
    },
    register: vi.fn(async () => ({ active: aktiv })),
  };
  return { nav: { serviceWorker: sw } as unknown as Navigator, sw, zuhoerer, aktiv };
}

afterEach(() => setzePwaZurueck());

describe('registriereServiceWorker', () => {
  it('meldet ./sw.js mit dem Bereich der Seite an (GitHub Pages)', async () => {
    const { nav, sw, aktiv } = attrappe();
    const reg = await registriereServiceWorker({ aktiv: true, navigator: nav, basis: 'https://peterpleimfeldner-design.github.io/haushaltsrechner/index.html' });
    expect(reg).not.toBeNull();
    expect(sw.register).toHaveBeenCalledWith('https://peterpleimfeldner-design.github.io/haushaltsrechner/sw.js', {
      scope: 'https://peterpleimfeldner-design.github.io/haushaltsrechner/',
    });
    expect(aktiv.postMessage).toHaveBeenCalledWith({ art: 'pruefe' });
  });

  it('tut im Entwicklungsmodus und ohne Service Worker nichts', async () => {
    const { nav, sw } = attrappe();
    expect(await registriereServiceWorker({ aktiv: false, navigator: nav })).toBeNull();
    expect(sw.register).not.toHaveBeenCalled();
    expect(await registriereServiceWorker({ aktiv: true, navigator: {} as Navigator })).toBeNull();
  });

  it('scheitert die Anmeldung, läuft die App weiter', async () => {
    const { nav, sw } = attrappe();
    sw.register.mockRejectedValueOnce(new Error('kaputt'));
    expect(await registriereServiceWorker({ aktiv: true, navigator: nav, basis: 'https://x.test/' })).toBeNull();
  });

  it('„version_bereit“ zeigt das Band; „Jetzt laden“ aktiviert und lädt neu', async () => {
    const { nav, sw, zuhoerer } = attrappe();
    await registriereServiceWorker({ aktiv: true, navigator: nav, basis: 'https://x.test/' });
    zuhoerer['message']!({ data: { art: 'version_bereit' } });
    expect(neueVersionBereit.value).toBe(true);
    sw.controller = {
      postMessage: (n: unknown, ports?: MessagePort[]) => {
        expect(n).toEqual({ art: 'aktiviere' });
        ports?.[0]?.postMessage({ art: 'aktiviert', ok: true });
      },
    };
    const neuLaden = vi.fn();
    await ladeNeueVersion({ neuLaden, wartezeit_ms: 1000 });
    expect(neuLaden).toHaveBeenCalledOnce();
    expect(neueVersionBereit.value).toBe(false);
  });
});

describe('bindeManifestEin', () => {
  it('hängt Manifest und Symbole relativ an, einmal', () => {
    document.head.innerHTML = '';
    bindeManifestEin(document);
    bindeManifestEin(document);
    const links = [...document.head.querySelectorAll('link')].map((l) => `${l.rel}=${l.getAttribute('href')}`);
    expect(links).toEqual(['manifest=manifest.webmanifest', 'apple-touch-icon=icons/apple-touch-180.png', 'icon=favicon.svg']);
  });
});

describe('beobachteNetz', () => {
  it('folgt online und offline', () => {
    beobachteNetz(window);
    window.dispatchEvent(new Event('offline'));
    expect(geraetOnline.value).toBe(false);
    window.dispatchEvent(new Event('online'));
    expect(geraetOnline.value).toBe(true);
  });
});
