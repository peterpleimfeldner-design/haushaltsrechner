/**
 * Rückmeldungen aus den ersten echten Eingaben (18.12.2026): Ziffernblock lässt sich schließen, Datum mit einem Tipp,
 * „Mehr Angaben“ mit Notiz, Speichern bleibt nach einem Fehler nicht gesperrt, Tag beim Nachtragen bleibt,
 * „+“ öffnet auch dann ein Blatt, wenn die Adresse schon „#/erfassen“ ist.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import ErfassenSeite, { DATUM_UEBERNOMMEN } from '../../../src/seiten/erfassen/index';
import { setzeVerkleinerer } from '../../../src/seiten/erfassen/beleg';
import { LETZTER_TAG_MS, LETZTER_TAG_SCHLUESSEL, leseLetztenTag, merkeLetztenTag } from '../../../src/seiten/erfassen/entwurf';
import { entferneRueckmeldung } from '../../../src/seiten/erfassen/rueckmeldung';
import { neuOeffnen } from '../../../src/router';
import { Navigation } from '../../../src/ui/Navigation';
import * as z from '../../../src/zustand/index';
import { HEUTE, eintrag, testQuelle, type TestQuelle } from './hilfen';

let q: TestQuelle;

async function starte() {
  q = testQuelle([]);
  await z.setzeAktiveQuelle(q);
  location.hash = '#/erfassen';
  render(<ErfassenSeite params={{}} />);
  await screen.findByRole('dialog', { name: 'Neuer Eintrag' });
}

const knopf = (name: string | RegExp) => screen.getByRole('button', { name });
const block = () => screen.queryByRole('group', { name: 'Ziffernblock' });
const tippe = (...tasten: string[]) => {
  for (const t of tasten) fireEvent.click(within(block()!).getByRole('button', { name: t === ',' ? 'Komma' : t }));
};
const kategorie = (name: string) => within(screen.getByRole('group', { name: 'Kategorie' })).getByRole('button', { name: new RegExp(`^${name}`) });
const gespeichert = () => q.aufrufe.filter((a) => a.aktion === 'eintrag_speichern').map((a) => a.daten);

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  setzeVerkleinerer(async (b) => b);
});
afterEach(async () => {
  cleanup();
  entferneRueckmeldung();
  await z.setzeAktiveQuelle(null);
  location.hash = '';
});

describe('Ziffernblock', () => {
  it('geht zu, sobald man woanders hintippt, und kommt mit dem Betrag zurück', async () => {
    await starte();
    tippe('1', '2');
    fireEvent.pointerDown(kategorie('Haushalt'));
    expect(block()).toBeNull();
    fireEvent.click(screen.getByRole('textbox', { name: 'Betrag' }));
    expect(block()).not.toBeNull();
  });

  it('lässt sich mit „Ziffern ausblenden“ schließen', async () => {
    await starte();
    fireEvent.click(knopf(/Ziffern ausblenden/));
    expect(block()).toBeNull();
  });
});

describe('Datum', () => {
  it('„Gestern“ setzt das Datum mit einem Tipp', async () => {
    await starte();
    fireEvent.click(knopf('Gestern'));
    tippe('5');
    fireEvent.click(kategorie('Haushalt'));
    fireEvent.click(knopf('Speichern'));
    await waitFor(() => expect(gespeichert()).toHaveLength(1));
    expect(gespeichert()[0].eintrag.datum).toBe('2026-12-16');
  });

  it('ein anderer Tag steht danach auf der Kalender-Pille', async () => {
    await starte();
    fireEvent.input(screen.getByLabelText('Datum wählen'), { target: { value: '2026-12-05' } });
    expect(screen.getByText('Sa 05.12.')).toBeTruthy();
  });

  it('der nächste Eintrag beginnt beim Tag des letzten (Nachtragen)', async () => {
    await starte();
    fireEvent.input(screen.getByLabelText('Datum wählen'), { target: { value: '2026-12-05' } });
    tippe('5');
    fireEvent.click(kategorie('Haushalt'));
    fireEvent.click(knopf('Speichern'));
    await waitFor(() => expect(gespeichert()).toHaveLength(1));
    await waitFor(() => expect(sessionStorage.getItem(LETZTER_TAG_SCHLUESSEL)).not.toBeNull());
    cleanup();
    render(<ErfassenSeite params={{}} />);
    await screen.findByRole('dialog', { name: 'Neuer Eintrag' });
    expect(screen.getByText('Sa 05.12.')).toBeTruthy();
    expect(screen.getByText(DATUM_UEBERNOMMEN)).toBeTruthy();
    fireEvent.click(knopf('Heute'));
    expect(screen.queryByText(DATUM_UEBERNOMMEN)).toBeNull();
  });

  it('merkt sich den Tag nur 30 Minuten und nur vor heute', () => {
    const jetzt = Date.now();
    merkeLetztenTag('2026-12-05', HEUTE);
    expect(leseLetztenTag(HEUTE, jetzt)).toBe('2026-12-05');
    expect(leseLetztenTag(HEUTE, jetzt + LETZTER_TAG_MS + 1000)).toBeNull();
    merkeLetztenTag(HEUTE, HEUTE);
    expect(leseLetztenTag(HEUTE, jetzt)).toBeNull();
  });
});

describe('Mehr Angaben', () => {
  it('zeigt die Notiz und speichert sie', async () => {
    await starte();
    fireEvent.click(knopf(/Mehr Angaben/));
    const notiz = screen.getByRole('textbox', { name: /Notiz/ }) as HTMLInputElement;
    fireEvent.input(notiz, { target: { value: 'Geschenk für Oma' } });
    fireEvent.click(screen.getByRole('textbox', { name: 'Betrag' }));
    tippe('2', '0');
    fireEvent.click(kategorie('Haushalt'));
    fireEvent.click(knopf('Speichern'));
    await waitFor(() => expect(gespeichert()).toHaveLength(1));
    expect(gespeichert()[0].eintrag.notiz).toBe('Geschenk für Oma');
  });
});

describe('Speichern', () => {
  it('ist nach einem abgelehnten Versuch wieder frei, sobald man etwas ändert', async () => {
    await starte();
    const echt = q.fuehreAus;
    let einmal = true;
    q.fuehreAus = (async (aktion: string, daten: unknown) => {
      if (aktion === 'eintrag_speichern' && einmal) {
        einmal = false;
        return { ok: false, code: 'UNGUELTIG', details: { felder: [{ feld: 'haendler', grund: 'zu_lang' }] } };
      }
      return echt(aktion as never, daten as never);
    }) as typeof q.fuehreAus;
    tippe('5');
    fireEvent.click(kategorie('Haushalt'));
    fireEvent.click(knopf('Speichern'));
    await screen.findByText('Bitte prüfe die markierten Felder.');
    expect(knopf('Speichern')).toHaveProperty('disabled', true);
    fireEvent.input(screen.getByRole('textbox', { name: 'Händler' }), { target: { value: 'Billa' } });
    expect(knopf('Speichern')).toHaveProperty('disabled', false);
    fireEvent.click(knopf('Speichern'));
    // Der abgelehnte Versuch lief an der Testquelle vorbei; gezählt wird nur der zweite.
    await waitFor(() => expect(gespeichert()).toHaveLength(1));
    expect(gespeichert()[0].eintrag.haendler).toBe('Billa');
  });

  it('sagt neben dem gesperrten Knopf, was fehlt', async () => {
    await starte();
    tippe('5');
    expect(screen.getByText('Bitte wähle noch eine Kategorie.')).toBeTruthy();
    fireEvent.click(kategorie('Haushalt'));
    expect(screen.queryByText('Bitte wähle noch eine Kategorie.')).toBeNull();
  });
});

describe('„+“ bei gleicher Adresse', () => {
  it('öffnet die Blatt-Seite neu statt nichts zu tun', () => {
    location.hash = '#/erfassen';
    render(<Navigation aktiv="plus" />);
    const vorher = neuOeffnen.value;
    fireEvent.click(screen.getByRole('link', { name: 'Neuer Eintrag' }));
    expect(neuOeffnen.value).toBe(vorher + 1);
    location.hash = '#/';
    fireEvent.click(screen.getByRole('link', { name: 'Neuer Eintrag' }));
    expect(neuOeffnen.value).toBe(vorher + 1);
  });
});

describe('Händler und Vermerk', () => {
  async function starteMit() {
    q = testQuelle([eintrag({ datum: '2026-12-10', betrag_cent: 1500, haendler: 'Amazon', kategorie_id: 'haushalt' })]);
    await z.setzeAktiveQuelle(q);
    location.hash = '#/erfassen';
    render(<ErfassenSeite params={{}} />);
    await screen.findByRole('dialog', { name: 'Neuer Eintrag' });
  }
  const haendler = () => screen.getByRole('textbox', { name: 'Händler' }) as HTMLInputElement;

  it('„Amazon Ernst“ wird beim Verlassen zu Händler „Amazon“ und Notiz „Ernst“', async () => {
    await starteMit();
    fireEvent.focus(haendler());
    fireEvent.input(haendler(), { target: { value: 'Amazon Ernst' } });
    fireEvent.blur(haendler());
    await waitFor(() => expect(haendler().value).toBe('Amazon'));
    expect(screen.getByText('„Ernst“ steht jetzt in der Notiz.')).toBeTruthy();
    expect((screen.getByRole('textbox', { name: /Notiz/ }) as HTMLInputElement).value).toBe('Ernst');
    // Gewohnheit des Händlers greift: Kategorie Haushalt
    expect(within(screen.getByRole('group', { name: 'Kategorie' })).getByRole('button', { name: /^Haushalt/ }).getAttribute('aria-pressed')).toBe('true');
  });

  it('„Rückgängig“ stellt den getippten Händler wieder her und trennt nicht noch einmal', async () => {
    await starteMit();
    fireEvent.input(haendler(), { target: { value: 'Amazon Ernst' } });
    fireEvent.blur(haendler());
    await waitFor(() => expect(haendler().value).toBe('Amazon'));
    fireEvent.click(knopf('Rückgängig'));
    expect(haendler().value).toBe('Amazon Ernst');
    fireEvent.blur(haendler());
    expect(haendler().value).toBe('Amazon Ernst');
  });

  it('trennt auch beim direkten Speichern', async () => {
    await starteMit();
    fireEvent.input(haendler(), { target: { value: 'Amazon Baum' } });
    fireEvent.click(screen.getByRole('textbox', { name: 'Betrag' }));
    tippe('9');
    fireEvent.click(kategorie('Haushalt'));
    fireEvent.click(knopf('Speichern'));
    await waitFor(() => expect(gespeichert()).toHaveLength(1));
    expect(gespeichert()[0].eintrag).toMatchObject({ haendler: 'Amazon', notiz: 'Baum' });
  });
});

describe('Kategorie aus Stichwort', () => {
  it('„Spende“ im Händler wählt „Spenden“, wenn es die Kategorie gibt', async () => {
    q = testQuelle([]);
    q.bestand.kategorien = [...q.bestand.kategorien, { id: 'spenden', name: 'Spenden', symbol: 'herz', reihenfolge: 50, aktiv: true, geaendert_am: '', rev: 1 }];
    await z.setzeAktiveQuelle(q);
    location.hash = '#/erfassen';
    render(<ErfassenSeite params={{}} />);
    await screen.findByRole('dialog', { name: 'Neuer Eintrag' });
    const h = screen.getByRole('textbox', { name: 'Händler' });
    fireEvent.input(h, { target: { value: 'Kuba Spende' } });
    fireEvent.blur(h);
    await waitFor(() => expect(kategorie('Spenden').getAttribute('aria-pressed')).toBe('true'));
  });
});
