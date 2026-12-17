// @vitest-environment happy-dom
/** Review R2: Gegenstück zu „Vielleicht doppelt“ am Eintrag und das Verlassen eines Blatts. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { doppeltZu } from '../../../src/seiten/eintrag/index';
import { verlasseBlattSeite } from '../../../src/seiten/erfassen/hilfen';
import { eintrag } from '../erfassen/hilfen';

describe('doppeltZu', () => {
  const a = eintrag({ datum: '2026-11-21', betrag_cent: 4780, haendler: 'Billa', erfasst_am: '2026-11-21T10:00:00.000Z' as never });
  const b = eintrag({ datum: '2026-11-23', betrag_cent: 4780, haendler: 'Billa', erfasst_am: '2026-11-23T10:00:00.000Z' as never });
  const c = eintrag({ datum: '2026-11-23', betrag_cent: 999, erfasst_am: '2026-11-24T10:00:00.000Z' as never });

  it('nennt für beide Einträge des Paars den jeweils anderen und den später erfassten', () => {
    expect(doppeltZu(a, [a, b, c])).toEqual({ anderer: b, spaeter: b });
    expect(doppeltZu(b, [a, b, c])).toEqual({ anderer: a, spaeter: b });
  });

  it('kein Hinweis ohne Gegenstück oder nach „Beide stimmen“', () => {
    expect(doppeltZu(c, [a, b, c])).toBeNull();
    const bOk = { ...b, kein_duplikat: true };
    expect(doppeltZu(a, [a, bOk, c])).toBeNull();
  });
});

describe('verlasseBlattSeite', () => {
  afterEach(() => {
    vi.useRealTimers();
    history.replaceState(null, '', '#/');
  });

  it('Zurück-Taste auf der Blatt-Seite: ersetzt durch das Ziel', () => {
    history.replaceState(null, '', '#/erfassen');
    verlasseBlattSeite('/', '/erfassen');
    expect(location.hash).toBe('#/');
  });

  it('wer schon auf einer anderen Seite ist, bleibt dort', () => {
    history.replaceState(null, '', '#/hilfe');
    verlasseBlattSeite('/', '/erfassen');
    expect(location.hash).toBe('#/hilfe');
  });

  it('mit Blatt-Eintrag im Verlauf: Wechsel während des Schließens gewinnt', () => {
    vi.useFakeTimers();
    history.replaceState({ blatt: 1 }, '', '#/erfassen');
    verlasseBlattSeite('/', '/erfassen');
    history.replaceState(null, '', '#/auswertung');
    vi.advanceTimersByTime(700);
    expect(location.hash).toBe('#/auswertung');
  });
});
