/** Service Worker: App-Hülle und Schriften offline, neue Version nur auf Wunsch, kein Push, Basis `/haushaltsrechner/`. */
import { describe, expect, it } from 'vitest';
import { anfrage, erzeugeSw, gebauteApp, neuesFenster, SW_CODE } from './sw-hilfen';

const SCOPE = 'https://peterpleimfeldner-design.github.io/haushaltsrechner/';
const a = (p: string) => new URL(p, SCOPE).href;

async function eingerichtet(v = 'v1') {
  const sw = erzeugeSw(SCOPE);
  for (const [k, w] of gebauteApp(SCOPE, v)) sw.netz.set(k, w);
  await sw.sende('install');
  await sw.sende('activate');
  return sw;
}

describe('Service Worker', () => {
  it('findet alle Bündelteile über Skripte und Stile, aber nur die Schriften des Standard-Aussehens', async () => {
    const sw = erzeugeSw(SCOPE);
    const app = gebauteApp(SCOPE, 'v1');
    const { pflicht, schriften } = await sw.intern.findeDateien(app.get(a('./'))!, async (url) => app.get(url) ?? '');
    expect(pflicht.sort()).toEqual(
      [a('thema-start.js'), a('assets/index-v1.js'), a('assets/index-v1.css'), a('assets/start-v1.js'), a('assets/knopf-v1.js'), a('assets/vorfuehrung-v1.js')].sort(),
    );
    expect(schriften.sort()).toEqual([a('assets/atkinson-hyperlegible-next-latin-wght-normal-v1.woff2'), a('assets/bricolage-grotesque-latin-wght-normal-v1.woff2')]);
  });

  it('legt beim Einrichten die ganze Hülle unter /haushaltsrechner/ in den Vorrat', async () => {
    const sw = await eingerichtet();
    const huelle = sw.speicher.urls('hr-huelle-v1');
    expect(huelle).toContain(a('./'));
    expect(huelle).toContain(a('assets/knopf-v1.js'));
    expect(huelle).toContain(a('manifest.webmanifest'));
    expect(huelle.every((u) => u.startsWith(SCOPE))).toBe(true);
    expect(sw.speicher.urls('hr-schriften-v1')).toHaveLength(2);
  });

  it('startet ohne Netz: Seite, Skripte und Schriften kommen aus dem Vorrat', async () => {
    const sw = await eingerichtet();
    sw.online = false;
    const seite = await sw.sende('fetch', { request: anfrage(`${SCOPE}#/erfassen`, 'navigate') });
    expect(seite.antwort?.status).toBe(200);
    expect(await seite.antwort!.text()).toContain('index-v1.js');
    for (const datei of ['assets/index-v1.js', 'assets/vorfuehrung-v1.js', 'assets/index-v1.css', 'assets/bricolage-grotesque-latin-wght-normal-v1.woff2']) {
      const r = await sw.sende('fetch', { request: anfrage(a(datei)) });
      expect(r.antwort?.status, datei).toBe(200);
    }
  });

  it('nimmt eine fremde Schrift beim ersten Laden in den Vorrat', async () => {
    const sw = await eingerichtet();
    const datei = a('assets/fraunces-latin-soft-normal-v1.woff2');
    expect(sw.speicher.urls('hr-schriften-v1')).not.toContain(datei);
    await sw.sende('fetch', { request: anfrage(datei) });
    expect(sw.speicher.urls('hr-schriften-v1')).toContain(datei);
    sw.online = false;
    expect((await sw.sende('fetch', { request: anfrage(datei) })).antwort?.status).toBe(200);
  });

  it('fasst Google, den Server und andere Herkunft nie an, auch keine Schreibaufrufe', async () => {
    const sw = await eingerichtet();
    for (const url of ['https://accounts.google.com/gsi/client', 'https://script.google.com/macros/s/x/exec', 'https://peterpleimfeldner-design.github.io/anderes/']) {
      expect((await sw.sende('fetch', { request: anfrage(url) })).beantwortet, url).toBe(false);
    }
    expect((await sw.sende('fetch', { request: anfrage(a('assets/index-v1.js'), 'cors', 'POST') })).beantwortet).toBe(false);
  });

  it('meldet eine neue Fassung, wechselt aber erst auf Wunsch', async () => {
    const sw = await eingerichtet('v1');
    const fenster = neuesFenster();
    sw.fenster.push(fenster, neuesFenster());
    for (const [k, w] of gebauteApp(SCOPE, 'v2')) sw.netz.set(k, w);
    await sw.intern.pruefeNeueVersion();
    expect(fenster.nachrichten).toContainEqual({ art: 'version_bereit' });
    // Noch läuft die alte Hülle.
    const vorher = await sw.sende('fetch', { request: anfrage(SCOPE, 'navigate') });
    expect(await vorher.antwort!.text()).toContain('index-v1.js');

    const port = neuesFenster();
    await sw.sende('message', { data: { art: 'aktiviere' }, ports: [port] });
    expect(port.nachrichten).toEqual([{ art: 'aktiviert', ok: true }]);
    const huelle = sw.speicher.urls('hr-huelle-v1');
    expect(huelle).toContain(a('assets/index-v2.js'));
    expect(huelle).not.toContain(a('assets/index-v1.js'));
    sw.online = false;
    const nachher = await sw.sende('fetch', { request: anfrage(SCOPE, 'navigate') });
    expect(await nachher.antwort!.text()).toContain('index-v2.js');
  });

  it('übernimmt die neue Fassung beim Kaltstart ohne offenes Fenster', async () => {
    const sw = await eingerichtet('v1');
    for (const [k, w] of gebauteApp(SCOPE, 'v2')) sw.netz.set(k, w);
    await sw.intern.pruefeNeueVersion();
    sw.online = false;
    const r = await sw.sende('fetch', { request: anfrage(SCOPE, 'navigate') });
    expect(await r.antwort!.text()).toContain('index-v2.js');
  });

  it('bleibt bei gleicher Fassung still und ohne Netz ohne Fehler', async () => {
    const sw = await eingerichtet('v1');
    const f = neuesFenster();
    sw.fenster.push(f);
    await sw.intern.pruefeNeueVersion();
    sw.online = false;
    await sw.intern.pruefeNeueVersion();
    expect(f.nachrichten).toEqual([]);
    expect(await sw.speicher.has('hr-huelle-neu')).toBe(false);
  });

  it('eine unvollständige neue Fassung wird nicht angeboten', async () => {
    const sw = await eingerichtet('v1');
    const f = neuesFenster();
    sw.fenster.push(f);
    const v2 = gebauteApp(SCOPE, 'v2');
    v2.delete(a('assets/knopf-v2.js'));
    for (const [k, w] of v2) sw.netz.set(k, w);
    await sw.intern.pruefeNeueVersion();
    expect(f.nachrichten).toEqual([]);
    expect(await sw.intern.aktiviere()).toBe(false);
  });

  it('kennt keinen Push und keine Mitteilungen (Z6)', () => {
    expect(SW_CODE).not.toMatch(/PushManager|addEventListener\(\s*['"]push|showNotification|firebase/);
  });
});
