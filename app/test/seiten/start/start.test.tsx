/**
 * B1 Start (Welle 3, Agent 3B): U26 (Satz aus Sicht der Person, Seilzug an der berechneten Stelle, nach
 * dem Speichern an der neuen, schlichte Fassung) und U12 (leer, lädt, Fehler, offline).
 * Die Zahlen kommen aus `testdaten/erzeugt/erwartet.json` (zweite Rechnung).
 */
import { aendereEinstellungen } from '../../../src/einstellungen/index';
import { cleanup, fireEvent, render } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { STANDARD_EINSTELLUNGEN, schreibeEinstellungen } from '../../../src/einstellungen/index';
import StartSeite from '../../../src/seiten/start/index';
import { ANKER } from '../../../src/tour/anker';
import { speichereEintrag } from '../../../src/zustand/aktionen';
import { setzeAktiveQuelle } from '../../../src/zustand/index';
import { ERWARTET, eintrag, kurz, mitAttrappe, text, testEintraege } from '../eintraege/hilfen';

const soll = ERWARTET.offene_abrechnung['2026-11-30'];

/** Stelle des Knotens in Prozent, unabhängig von `standAnzeige` gerechnet: 50 + Auslenkung / 20. */
function sollStelle(saldo: number, summe: number): string {
  const promille = Math.max(-1000, Math.min(1000, Math.round((saldo * 1000) / Math.abs(summe))));
  return `${Math.round((50 + promille / 20) * 10) / 10}%`;
}

function stelle(c: HTMLElement): string | undefined {
  return (c.querySelector('.seilzug') as HTMLElement | null)?.style.getPropertyValue('--stelle');
}

function zeige() {
  return render(<StartSeite params={{}} />).container as HTMLElement;
}

beforeEach(() => {
  localStorage.clear();
  schreibeEinstellungen({ ...STANDARD_EINSTELLUNGEN, bewegung_reduzieren: true });
});
afterEach(async () => {
  cleanup();
  await setzeAktiveQuelle(null);
  localStorage.clear();
});

describe('U26 Stand aus Sicht der angemeldeten Person', () => {
  it('Peter: „Du bekommst … von Sabine“ mit den Zahlen aus erwartet.json', async () => {
    await mitAttrappe({ person: 'A' });
    const c = zeige();
    const stand = c.querySelector(`[data-tour="${ANKER.saldo}"]`);
    expect(stand).not.toBeNull();
    expect(soll.saldo_cent).toBe(77727);
    expect(text(stand?.querySelector('.stand-vorlesen'))).toBe('Du bekommst 777,27 € von Sabine.');
    expect(text(c)).toContain(`aus ${soll.anzahl} offenen Einträgen, zusammen 6.718,65 €`);
    expect(stelle(c)).toBe(sollStelle(soll.saldo_cent, soll.summe_cent));
    expect(stelle(c)).toBe('55.8%');
  });

  it('Sabine: „Du zahlst … an Peter“, derselbe Betrag und dieselbe Stelle', async () => {
    await mitAttrappe({ person: 'B' });
    const c = zeige();
    expect(text(c.querySelector('.stand-vorlesen'))).toBe('Du zahlst 777,27 € an Peter.');
    expect(stelle(c)).toBe('55.8%');
  });

  it('„Ihr seid quitt“: Knoten auf der Marke', async () => {
    await mitAttrappe({ eintraege: testEintraege().map((e) => ({ ...e, abrechnung_id: e.abrechnung_id || 'AB9' })) });
    const c = zeige();
    expect(text(c.querySelector('.stand-vorlesen'))).toBe('Ihr seid quitt.');
    expect(c.querySelector('.seilzug')?.getAttribute('data-zustand')).toBe('quitt');
    expect(text(c)).toContain('Keine offenen Einträge.');
  });

  it('nach dem Speichern steht der Knoten an der neuen Stelle und der Betrag stimmt', async () => {
    await mitAttrappe({ person: 'A' });
    const c = zeige();
    // OMV 64,37 €, Peter hat bezahlt, nur Sabine trägt es.
    await speichereEintrag(
      {
        id: 'neu-omv',
        datum: '2026-12-01',
        betrag_cent: 6437,
        haendler: 'OMV',
        kategorie_id: 'tanken',
        bezahlt_von: 'A',
        teil_art: 'V',
        teil_a: 0,
        teil_b: 1,
        anlass: '',
        notiz: '',
        beleg_datei_id: '',
        quelle: 'hand',
        kein_duplikat: false,
      },
      null,
    );
    await kurz();
    const saldo = soll.saldo_cent + 6437;
    const summe = soll.summe_cent + 6437;
    expect(stelle(c)).toBe(sollStelle(saldo, summe));
    expect(stelle(c)).not.toBe('55.8%');
    expect(text(c.querySelector('.stand-vorlesen'))).toBe('Du bekommst 841,64 € von Sabine.');
    expect(text(c)).toContain(`aus ${soll.anzahl + 1} offenen Einträgen`);
    // Die neue Zeile steht oben in „Zuletzt“.
    expect(text(c.querySelector('.start-zuletzt .zeile'))).toContain('OMV');
  });

  it('schlichte Fassung: Satz, Betrag und einfacher Teilungsbalken der Anteile statt Seilzug', async () => {
    schreibeEinstellungen({ ...STANDARD_EINSTELLUNGEN, zusatz: { ...STANDARD_EINSTELLUNGEN.zusatz, stand_als_seilzug: false } });
    await mitAttrappe({ person: 'A' });
    const c = zeige();
    expect(c.querySelector('.seilzug')).toBeNull();
    const balken = c.querySelector('[data-tour="saldo"] .teilungsbalken');
    expect(balken?.getAttribute('aria-label')).toBe('Peter 3.040,12 €, Sabine 3.678,53 €');
    expect(soll.anteil_a_cent).toBe(304012);
    expect(text(c.querySelector('.stand-vorlesen'))).toBe('Du bekommst 777,27 € von Sabine.');
  });

  it('der Seilzug ist für Vorleseprogramme stumm, der Satz steht als Text da', async () => {
    await mitAttrappe();
    const c = zeige();
    expect(c.querySelector('.seilzug')?.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('U12 Start: Zustände', () => {
  it('lädt: Gerippe, solange kein Bestand da ist', () => {
    const c = zeige();
    expect(c.querySelector('.gerippe')).not.toBeNull();
  });

  it('leer: Satz und Knopf „Ersten Beleg eintragen“ öffnet Erfassen', async () => {
    await mitAttrappe({ eintraege: [] });
    const c = zeige();
    expect(text(c)).toContain('Noch keine Einträge. Tippe unten auf das Plus und trage deinen ersten Beleg ein.');
    const knopf = [...c.querySelectorAll('button')].find((b) => text(b) === 'Ersten Beleg eintragen')!;
    fireEvent.click(knopf);
    await kurz();
    expect(location.hash).toBe('#/erfassen');
  });

  it('offline: Stand und „Abrechnen“ bleiben bedienbar', async () => {
    const q = await mitAttrappe();
    q.netz.value = 'offline';
    const c = zeige();
    expect(text(c)).toContain('Du bekommst');
    const abrechnen = [...c.querySelectorAll('button')].find((b) => text(b) === 'Abrechnen') as HTMLButtonElement;
    expect(abrechnen.disabled).toBe(false);
  });

  it('Fehler beim Abgleich: Band mit „Noch einmal“', async () => {
    const q = await mitAttrappe();
    q.hinweise.value = [{ id: 'f1', art: 'fehler', text: 'Die Daten konnten nicht aktualisiert werden.' }];
    const c = zeige();
    const band = c.querySelector('.band');
    expect(text(band)).toContain('Die Daten konnten nicht aktualisiert werden.');
    expect(text(band)).toContain('Noch einmal');
  });
});

describe('Start: Hinweiszeilen und „Zuletzt“', () => {
  it('„Zuletzt“ zeigt die 5 zuletzt erfassten Einträge und „Alle ansehen“', async () => {
    await mitAttrappe();
    const c = zeige();
    const zeilen = c.querySelectorAll('.start-zuletzt .zeile');
    expect(zeilen).toHaveLength(5);
    const juengster = testEintraege()
      .filter((e) => !e.geloescht)
      .sort((a, b) => (a.erfasst_am < b.erfasst_am ? 1 : -1))[0]!;
    expect(zeilen[0]!.querySelector('a')?.getAttribute('href')).toBe(`#/eintrag/${encodeURIComponent(juengster.id)}`);
    expect(c.querySelector('a[href="#/eintraege"]')).not.toBeNull();
  });

  it('„Vielleicht doppelt“ nennt die Zahl der Paare', async () => {
    await mitAttrappe();
    const c = zeige();
    expect(text(c)).toContain(`Vielleicht doppelt: ${ERWARTET.moegliche_doppelte.length}`);
  });

  it('keine Hinweiszeile ohne Bedarf', async () => {
    // Die Rückblick-Karte für November gilt als gesehen (sonst erscheint sie zu Recht am 01.12.).
    aendereEinstellungen((e) => ({ ...e, zusatz: { ...e.zusatz, rueckblick_gesehen: ['2026-11'] } }));
    await mitAttrappe({ eintraege: [eintrag({ id: 'e1' })] });
    const c = zeige();
    expect(text(c)).not.toContain('Vielleicht doppelt');
    expect(c.querySelector('.start-hinweise')).toBeNull();
  });

  it('automatisch gebuchte Einträge: Zeile bis zum Antippen', async () => {
    const q = await mitAttrappe({ eintraege: [eintrag({ id: 'strom', haendler: 'Energie AG' })] });
    q.hinweise.value = [{ id: 'w1', art: 'wiederkehrend', text: 'Energie AG 89,00 € wurde heute automatisch eingetragen.', ids: ['strom'] }];
    const c = zeige();
    const zeile = [...c.querySelectorAll('.start-hinweise a, .start-hinweise button')].find((x) => text(x).includes('Energie AG'))!;
    expect(zeile).toBeTruthy();
    fireEvent.click(zeile);
    await kurz();
    expect(q.hinweise.value).toHaveLength(0);
  });

  it('Kopf: Avatar und „Hallo Peter“, „?“ trägt den Anker der Hilfe, Zahnrad führt zu „Mehr“', async () => {
    await mitAttrappe();
    const c = zeige();
    expect(text(c.querySelector('.start-kopf'))).toContain('Hallo Peter');
    expect(c.querySelector('.start-kopf .avatar')).not.toBeNull();
    expect(c.querySelector(`[data-tour="${ANKER.hilfe}"]`)).not.toBeNull();
    expect(c.querySelector('a[href="#/mehr"]')).not.toBeNull();
  });
});
