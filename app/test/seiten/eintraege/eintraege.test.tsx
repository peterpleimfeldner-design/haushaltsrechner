/**
 * B3 Einträge (Welle 3, Agent 3B): U7 (Filter, Monatssummen, Zustände), U12 (leer, lädt, Fehler, offline)
 * und U24 („Liste als CSV speichern“ übergibt genau die gezeigten Einträge).
 */
import { cleanup, fireEvent, render } from '@testing-library/preact';
import { leererFilter } from '@haushalt/shared/filter';
import { zeigeBetrag } from '@haushalt/shared/geld';
import type { Eintrag, Filter } from '@haushalt/shared/typen';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import testfilter from '../../../../testdaten/testfilter.json';
import { STANDARD_EINSTELLUNGEN, leseEinstellungen, schreibeEinstellungen } from '../../../src/einstellungen/index';
import EintraegeSeite from '../../../src/seiten/eintraege/index';
import { listenFilter, setzeListenFilter, STANDARD_LISTENFILTER } from '../../../src/seiten/eintraege/zustand';
import { setzeAktiveQuelle } from '../../../src/zustand/index';
import { leseCsv } from '../../export/hilfe';
import { ERWARTET, HEUTE, eintrag, kurz, mitAttrappe, text, testEintraege } from './hilfen';

const gibAus = vi.hoisted(() => vi.fn(async (_blob: Blob, _name: string) => 'heruntergeladen' as const));
vi.mock('../../../src/export/ausgabe', () => ({ gibAus }));
const melde = vi.hoisted(() => vi.fn());
vi.mock('../../../src/tipps/index', () => ({ melde }));

function zeige() {
  return render(<EintraegeSeite params={{}} />).container as HTMLElement;
}

function knopf(c: HTMLElement, name: string): HTMLButtonElement {
  const k = [...c.ownerDocument.querySelectorAll('button')].find((b) => text(b) === name || b.getAttribute('aria-label') === name);
  if (!k) throw new Error(`Knopf „${name}“ fehlt`);
  return k as HTMLButtonElement;
}

const offen = (l: Eintrag[]) => l.filter((e) => !e.geloescht && e.abrechnung_id === '');
const summe = (l: Eintrag[]) => l.reduce((s, e) => s + e.betrag_cent, 0);
const euro = (cent: number) => zeigeBetrag(cent).replace(/\u00a0/g, ' ');

beforeEach(() => {
  localStorage.clear();
  schreibeEinstellungen({ ...STANDARD_EINSTELLUNGEN, bewegung_reduzieren: true });
  setzeListenFilter(STANDARD_LISTENFILTER());
  gibAus.mockClear();
  melde.mockClear();
});
afterEach(async () => {
  cleanup();
  await setzeAktiveQuelle(null);
  localStorage.clear();
});

describe('U7 Liste: Sortierung, Monatssummen, Filter', () => {
  it('zeigt zuerst die offenen Einträge, nach Datum absteigend, mit Monatssummen', async () => {
    await mitAttrappe();
    const c = zeige();
    const soll = offen(testEintraege());
    expect(soll).toHaveLength(ERWARTET.offene_abrechnung['2026-11-30'].anzahl);
    expect(text(c.querySelector('.liste-summe'))).toBe(`${soll.length} Einträge, ${euro(summe(soll))}`);
    const gruppen = [...c.querySelectorAll('.monat')];
    expect(text(gruppen[0]!.querySelector('.monat-titel'))).toBe('November 2026');
    const nov = soll.filter((e) => e.datum.startsWith('2026-11'));
    expect(text(gruppen[0]!.querySelector('.monat-summe'))).toBe(euro(summe(nov)));
    expect(gruppen[0]!.querySelectorAll('.zeile')).toHaveLength(nov.length);
    // Absteigend nach Datum
    const neuester = [...nov].sort((a, b) => (a.datum < b.datum ? 1 : -1))[0]!;
    expect(text(gruppen[0]!.querySelector('.zeile'))).toContain(neuester.haendler);
  });

  it('„Alle“ und „Abgerechnet“ schalten den Status', async () => {
    await mitAttrappe();
    const c = zeige();
    fireEvent.click(knopf(c, 'Alle'));
    await kurz();
    const alle = testEintraege().filter((e) => !e.geloescht);
    expect(text(c.querySelector('.liste-summe'))).toBe(`${alle.length} Einträge, ${euro(summe(alle))}`);
    fireEvent.click(knopf(c, 'Abgerechnet'));
    await kurz();
    const ab = alle.filter((e) => e.abrechnung_id !== '');
    expect(text(c.querySelector('.liste-summe'))).toBe(`${ab.length} Einträge, ${euro(summe(ab))}`);
    expect(c.querySelector('.zeile')?.getAttribute('data-status')).toBe('abgerechnet');
  });

  it('Testfilter FA bis FH: Zahl und Summe = erwartet.json', async () => {
    await mitAttrappe();
    const c = zeige();
    for (const [name, t] of Object.entries(testfilter.filter)) {
      setzeListenFilter(t.filter as Filter);
      await kurz();
      const soll = (ERWARTET.testfilter as Record<string, { ids: string[]; kennzahlen: { summe_cent: number } }>)[name]!;
      expect(text(c.querySelector('.liste-summe')), name).toBe(
        `${soll.ids.length} ${soll.ids.length === 1 ? 'Eintrag' : 'Einträge'}, ${euro(soll.kennzahlen.summe_cent)}`,
      );
    }
  });

  it('FilterBlatt: Wahl ändert die Trefferzahl sofort, Leiste zeigt das Kriterium, ✕ entfernt es', async () => {
    await mitAttrappe();
    const c = zeige();
    fireEvent.click(knopf(c, 'Filter hinzufügen'));
    await kurz();
    const bar = offen(testEintraege()).filter((e) => e.zahlungsart_id === 'bar');
    fireEvent.click(knopf(c, 'Bar'));
    await kurz();
    const zeigen = knopf(c, `${bar.length} Einträge zeigen`);
    fireEvent.click(zeigen);
    await kurz();
    expect(text(c.querySelector('.filterleiste'))).toContain('Bar');
    expect(text(c.querySelector('.liste-summe'))).toBe(`${bar.length} Einträge, ${euro(summe(bar))}`);
    fireEvent.click(knopf(c, 'Filter „Bar“ entfernen'));
    await kurz();
    expect(listenFilter.value.zahlungsarten).toEqual([]);
  });

  it('Suche schreibt in das Kriterium Text und versteht Beträge', async () => {
    await mitAttrappe({ eintraege: [eintrag({ id: 'a', haendler: 'Billa', betrag_cent: 2345 }), eintrag({ id: 'b', haendler: 'Spar', betrag_cent: 999 })] });
    const c = zeige();
    fireEvent.click(knopf(c, 'Suchen'));
    await kurz();
    const feld = c.querySelector('input[type="search"]') as HTMLInputElement;
    fireEvent.input(feld, { target: { value: '23,45' } });
    await kurz();
    expect(c.querySelectorAll('.zeile')).toHaveLength(1);
    expect(text(c.querySelector('.zeile'))).toContain('Billa');
    fireEvent.input(feld, { target: { value: 'spar' } });
    await kurz();
    expect(text(c.querySelector('.zeile'))).toContain('Spar');
  });

  it('gespeicherte Filter lassen sich anwenden, der Stern speichert den aktuellen', async () => {
    const f = { ...leererFilter({ art: 'relativ', was: 'alles' }), zahlungsarten: ['pluxee'] };
    const q = await mitAttrappe({
      filter: [{ id: 'g1', name: 'Nur Pluxee', definition: JSON.stringify(f), ansicht: 'liste', reihenfolge: 1, geloescht: false, geaendert_von: 'A', geaendert_am: '', rev: 1 }],
    });
    const c = zeige();
    fireEvent.click(knopf(c, 'Nur Pluxee'));
    await kurz();
    expect(listenFilter.value.zahlungsarten).toEqual(['pluxee']);
    expect(c.querySelector('.filterleiste-stern')?.getAttribute('aria-pressed')).toBe('true');
    // Ändern leert den Stern; Speichern legt einen neuen Filter an.
    setzeListenFilter({ ...listenFilter.value, bezahlt_von: 'A' });
    await kurz();
    expect(c.querySelector('.filterleiste-stern')?.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(knopf(c, 'Filter speichern'));
    await kurz();
    const name = c.ownerDocument.querySelector('input[name="filtername"]') as HTMLInputElement;
    expect(name.value).toContain('Pluxee');
    fireEvent.click([...c.ownerDocument.querySelectorAll('.blatt button')].find((b) => text(b) === 'Filter speichern')!);
    await kurz();
    expect(q.aufrufe.some((a) => a.aktion === 'filter_speichern')).toBe(true);
  });

  it('„In der Auswertung ansehen“ übergibt den Filter und öffnet die Auswertung', async () => {
    await mitAttrappe();
    const c = zeige();
    setzeListenFilter({ ...listenFilter.value, kategorien: ['lebensmittel'] });
    await kurz();
    fireEvent.click(knopf(c, 'In der Auswertung ansehen'));
    await kurz();
    expect(leseEinstellungen().auswertung.filter?.kategorien).toEqual(['lebensmittel']);
    expect(location.hash).toBe('#/auswertung');
  });

  it('Wischen nach links löscht, „Rückgängig“ stellt wieder her', async () => {
    const q = await mitAttrappe({ eintraege: [eintrag({ id: 'w1', haendler: 'Hofer' })] });
    const c = zeige();
    const zeile = c.querySelector('.zeile') as HTMLElement;
    fireEvent.pointerDown(zeile, { clientX: 300, clientY: 10, pointerId: 1 });
    fireEvent.pointerMove(zeile, { clientX: 150, clientY: 12, pointerId: 1 });
    fireEvent.pointerUp(zeile, { clientX: 150, clientY: 12, pointerId: 1 });
    await kurz();
    await kurz();
    expect(q.aufrufe.filter((a) => a.aktion === 'eintrag_loeschen')).toHaveLength(1);
    expect(text(c.querySelector('.hinweis'))).toContain('Gelöscht.');
    fireEvent.click(knopf(c, 'Rückgängig'));
    await kurz();
    await kurz();
    const aufrufe = q.aufrufe.filter((a) => a.aktion === 'eintrag_loeschen');
    expect(aufrufe).toHaveLength(2);
    expect((aufrufe[1]!.daten as { geloescht: boolean }).geloescht).toBe(false);
  });

  it('meldet das Tipp-Ereignis „eintraege_offen“', async () => {
    await mitAttrappe();
    zeige();
    expect(melde).toHaveBeenCalledWith('eintraege_offen');
  });
});

describe('U12 Einträge: Zustände', () => {
  it('lädt: Gerippe', () => {
    const c = zeige();
    expect(c.querySelector('.gerippe')).not.toBeNull();
  });

  it('leer ohne Filter: „Noch keine Einträge.“ und „Ersten Beleg eintragen“', async () => {
    await mitAttrappe({ eintraege: [] });
    const c = zeige();
    expect(text(c)).toContain('Noch keine Einträge.');
    fireEvent.click(knopf(c, 'Ersten Beleg eintragen'));
    await kurz();
    expect(location.hash).toBe('#/erfassen');
  });

  it('leer mit Filter: Satz und „Filter zurücksetzen“', async () => {
    await mitAttrappe();
    const c = zeige();
    setzeListenFilter({ ...listenFilter.value, text: 'gibtesnicht' });
    await kurz();
    expect(text(c)).toContain('Kein Eintrag passt zu diesem Filter.');
    fireEvent.click(knopf(c, 'Filter zurücksetzen'));
    await kurz();
    expect(listenFilter.value).toEqual(STANDARD_LISTENFILTER());
  });

  it('offline: nicht gesendete Zeilen tragen die Wolke, Fehler das Ausrufzeichen', async () => {
    const q = await mitAttrappe({ eintraege: [eintrag({ id: 'x1', datum: '2026-11-21' }), eintrag({ id: 'x2' })] });
    q.netz.value = 'offline';
    q.wartende.value = [
      { op_id: 'o1', aktion: 'eintrag_speichern', daten: {}, bezug: 'eintrag:x1', erstellt_am: '', versuche: 0, zustand: 'wartet' },
      { op_id: 'o2', aktion: 'eintrag_speichern', daten: {}, bezug: 'eintrag:x2', erstellt_am: '', versuche: 3, zustand: 'fehler' },
    ];
    const c = zeige();
    const status = [...c.querySelectorAll('.zeile')].map((z) => z.getAttribute('data-status'));
    expect(status).toEqual(['wartet', 'fehler']);
  });
});

describe('U24 Liste als CSV speichern', () => {
  it('übergibt genau die gezeigten Einträge; Summe im CSV = Summe der Liste', async () => {
    await mitAttrappe();
    const c = zeige();
    const t = testfilter.filter.FB;
    setzeListenFilter(t.filter as Filter);
    await kurz();
    fireEvent.click(knopf(c, 'Liste als CSV speichern'));
    await kurz();
    await kurz();
    expect(gibAus).toHaveBeenCalledTimes(1);
    const [blob, name] = gibAus.mock.calls[0]!;
    expect(name).toBe('Haushalt_gefiltert_2026-07-01_bis_2026-09-30.csv');
    const zeilen = leseCsv(await blob.text()).filter((z) => z.length > 1);
    const kopf = zeilen[0]!;
    const daten = zeilen.slice(1);
    const soll = ERWARTET.testfilter.FB;
    expect(daten).toHaveLength(soll.ids.length);
    const i = kopf.indexOf('Betrag');
    const cent = daten.reduce((s, z) => s + Math.round(Number(z[i]!.replace(',', '.')) * 100), 0);
    expect(cent).toBe(soll.kennzahlen.summe_cent);
  });

  it('bei „alles“ nennt der Dateiname das früheste Datum bis heute', async () => {
    await mitAttrappe({ eintraege: [eintrag({ id: 'a', datum: '2026-03-04' })] });
    const c = zeige();
    fireEvent.click(knopf(c, 'Liste als CSV speichern'));
    await kurz();
    await kurz();
    expect(gibAus.mock.calls[0]![1]).toBe(`Haushalt_gefiltert_2026-03-04_bis_${HEUTE}.csv`);
  });
});
