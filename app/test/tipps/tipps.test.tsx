/** TU13 Tipps beim ersten Benutzen (Teil 3, 3.12). */
import { act, fireEvent, render } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { leseEinstellungen } from '../../src/einstellungen/index';
import { geheZu } from '../../src/router';
import { aktiverTipp, melde, schalteTippsAus, schliesseTipp, setzeTippsZurueck, TIPP_DAUER_MS, TIPPS, zeigeTippsWieder } from '../../src/tipps/index';
import { TippEbene, verdeckt } from '../../src/tipps/TippEbene';
import { laeuft } from '../../src/tour/index';
import { quellenArt } from '../../src/zustand/index';

beforeEach(() => {
  localStorage.clear();
  setzeTippsZurueck();
  geheZu('/erfassen', {}, { ersetzen: true });
});
afterEach(() => {
  vi.useRealTimers();
  setzeTippsZurueck();
  laeuft.value = false;
  quellenArt.value = 'echt';
});

describe('TU13 Tipps', () => {
  it('jedes Ereignis hat höchstens einen Tipp, jeder Tipp einen Text', () => {
    expect(TIPPS).toHaveLength(13);
    expect(new Set(TIPPS.map((t) => t.id)).size).toBe(13);
    for (const t of TIPPS) expect(t.text.length).toBeGreaterThan(10);
  });

  it('jeder Tipp erscheint nur einmal', () => {
    melde('erfassen_offen');
    expect(aktiverTipp.value?.id).toBe('komma');
    expect(leseEinstellungen().tipps.gesehen).toEqual(['komma']);
    schliesseTipp();
    geheZu('/', {}, { ersetzen: true });
    geheZu('/erfassen', {}, { ersetzen: true });
    melde('erfassen_offen');
    expect(aktiverTipp.value).toBeNull();
  });

  it('höchstens einer gleichzeitig, höchstens zwei je Besuch eines Bildschirms', () => {
    melde('erfassen_offen');
    melde('foto_getippt');
    expect(aktiverTipp.value?.id).toBe('komma');
    schliesseTipp();
    melde('foto_getippt');
    expect(aktiverTipp.value?.id).toBe('foto');
    schliesseTipp();
    melde('kategorie_gewaehlt');
    expect(aktiverTipp.value).toBeNull();
    geheZu('/', {}, { ersetzen: true });
    melde('kategorie_gewaehlt');
    expect(aktiverTipp.value?.id).toBe('teilung-merkt');
  });

  it('nie während der Tour und nie im Vorführmodus', () => {
    laeuft.value = true;
    melde('erfassen_offen');
    expect(aktiverTipp.value).toBeNull();
    laeuft.value = false;
    quellenArt.value = 'vorfuehrung';
    melde('erfassen_offen');
    expect(aktiverTipp.value).toBeNull();
    expect(leseEinstellungen().tipps.gesehen).toEqual([]);
  });

  it('„Tipps ausschalten“ zeigt keine mehr, „Tipps wieder zeigen“ leert die Liste', () => {
    melde('erfassen_offen');
    schliesseTipp();
    schalteTippsAus(true);
    melde('pruefen_offen');
    expect(aktiverTipp.value).toBeNull();
    schalteTippsAus(false);
    zeigeTippsWieder();
    expect(leseEinstellungen().tipps.gesehen).toEqual([]);
    geheZu('/', {}, { ersetzen: true });
    melde('erfassen_offen');
    expect(aktiverTipp.value?.id).toBe('komma');
  });

  it('„Löschen lang“ erst nach dem dritten Löschen hintereinander', () => {
    melde('loeschen_getippt');
    melde('loeschen_getippt');
    expect(aktiverTipp.value).toBeNull();
    melde('loeschen_getippt');
    expect(aktiverTipp.value?.id).toBe('loeschen-lang');
  });

  it('„Wischen“ erst ab drei Einträgen', () => {
    melde('eintraege_offen');
    expect(aktiverTipp.value).toBeNull();
  });

  it('verschwindet nach 8 Sekunden und beim nächsten Tipp irgendwohin', async () => {
    vi.useFakeTimers();
    melde('erfassen_offen');
    expect(aktiverTipp.value).not.toBeNull();
    vi.advanceTimersByTime(TIPP_DAUER_MS);
    expect(aktiverTipp.value).toBeNull();
    geheZu('/', {}, { ersetzen: true });
    melde('pruefen_offen');
    vi.advanceTimersByTime(1);
    expect(aktiverTipp.value?.id).toBe('pruefen');
    fireEvent.pointerDown(document.body);
    expect(aktiverTipp.value).toBeNull();
  });

  it('ein Tipp verschwindet beim Seitenwechsel (Stabilitätstest 18.12.: Blase über der Liste nach dem Speichern)', () => {
    melde('kategorie_gewaehlt');
    expect(aktiverTipp.value?.id).toBe('teilung-merkt');
    geheZu('/eintraege', {}, { ersetzen: true });
    expect(aktiverTipp.value).toBeNull();
  });

  it('TippEbene zeigt den Tipp als Sprechblase ohne Knopf', () => {
    melde('erfassen_offen');
    const r = render(<TippEbene />);
    expect(r.getByRole('dialog').textContent).toContain('Taschenrechner');
    expect(r.queryAllByRole('button')).toHaveLength(0);
    r.unmount();
  });

  describe('Feinschliff: Lage am Ziel', () => {
    function ziel(anker: string, top: number): { el: HTMLElement; setze: (y: number) => void } {
      const el = document.createElement('div');
      el.setAttribute('data-tour', anker);
      document.body.append(el);
      let y = top;
      el.getBoundingClientRect = () => ({ x: 0, y, left: 0, top: y, right: 300, bottom: y + 60, width: 300, height: 60, toJSON: () => ({}) }) as DOMRect;
      return { el, setze: (n) => (y = n) };
    }

    it('„teilung-merkt“ steht über der Teilung und verdeckt den Ziffernblock darunter nicht', () => {
      const z = ziel('teilung', 400);
      melde('kategorie_gewaehlt');
      const r = render(<TippEbene />);
      const blase = r.getByRole('dialog');
      expect(blase.getAttribute('data-lage')).toBe('oben');
      expect(blase.style.bottom).not.toBe('');
      expect(blase.style.top).toBe('');
      r.unmount();
      z.el.remove();
    });

    it('wandert beim Rollen mit dem Ziel mit und verschwindet, wenn das Ziel aus dem Bild ist', async () => {
      vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout', 'clearTimeout'] });
      const z = ziel('ziffernblock', 100);
      melde('erfassen_offen');
      const r = render(<TippEbene />);
      expect(r.getByRole('dialog').style.top).toBe('172px');
      z.setze(50);
      await act(async () => {
        fireEvent.scroll(document);
        vi.advanceTimersByTime(20);
      });
      expect(r.getByRole('dialog').style.top).toBe('122px');
      z.setze(-200);
      await act(async () => {
        fireEvent.scroll(document);
        vi.advanceTimersByTime(20);
      });
      expect(r.queryByRole('dialog')).toBeNull();
      expect(aktiverTipp.value?.id).toBe('komma');
      r.unmount();
      z.el.remove();
    });
  });

  it('wartet, solange etwas über dem Ziel liegt (Teilung unter dem Ziffernblock), und zeigt die Blase danach', async () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout', 'clearTimeout'] });
    const ziel = document.createElement('div');
    ziel.setAttribute('data-tour', 'teilung');
    const deckel = document.createElement('div');
    document.body.append(ziel, deckel);
    ziel.getBoundingClientRect = () => ({ x: 0, y: 600, left: 0, top: 600, right: 300, bottom: 660, width: 300, height: 60, toJSON: () => ({}) }) as DOMRect;
    const alt = document.elementFromPoint;
    let oben: Element = deckel;
    document.elementFromPoint = () => oben;
    try {
      expect(verdeckt(ziel, ziel.getBoundingClientRect())).toBe(true);
      melde('kategorie_gewaehlt');
      const r = render(<TippEbene />);
      expect(r.queryByRole('dialog')).toBeNull();
      oben = ziel;
      expect(verdeckt(ziel, ziel.getBoundingClientRect())).toBe(false);
      await act(async () => {
        fireEvent.scroll(document);
        vi.advanceTimersByTime(20);
      });
      expect(r.getByRole('dialog').textContent).toContain('zuletzt geteilt');
      r.unmount();
    } finally {
      document.elementFromPoint = alt;
      ziel.remove();
      deckel.remove();
    }
  });
});
