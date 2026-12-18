/** B2 Erfassen: U4, U5, U6, U14–U18 und die Klickpfade (3, 5 und 8 Tipps). */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import ErfassenSeite from '../../../src/seiten/erfassen/index';
import { belegZustandNach } from '../../../src/seiten/erfassen/EintragFormular';
import { setzeVerkleinerer } from '../../../src/seiten/erfassen/beleg';
import { ENTWURF_SCHLUESSEL } from '../../../src/seiten/erfassen/entwurf';
import * as z from '../../../src/zustand/index';
import { entferneRueckmeldung } from '../../../src/seiten/erfassen/rueckmeldung';
import { HEUTE, eintrag, testQuelle, type TestQuelle } from './hilfen';

let q: TestQuelle;

async function starte(eintraege = [] as ReturnType<typeof eintrag>[], opt: { art?: 'echt' | 'vorfuehrung' } = {}) {
  q = testQuelle(eintraege, opt);
  await z.setzeAktiveQuelle(q);
  location.hash = '#/erfassen';
  render(<ErfassenSeite params={{}} />);
  await screen.findByRole('dialog', { name: 'Neuer Eintrag' });
}

const knopf = (name: string | RegExp) => screen.getByRole('button', { name });
const tippe = (...tasten: string[]) => {
  const block = screen.getByRole('group', { name: 'Ziffernblock' });
  for (const t of tasten) fireEvent.click(within(block).getByRole('button', { name: t === ',' ? 'Komma' : t }));
};
const betrag = () => screen.getByRole('textbox', { name: 'Betrag' }).textContent?.replace(/\s/g, ' ');
const kategorie = (name: string) => within(screen.getByRole('group', { name: 'Kategorie' })).getByRole('button', { name: new RegExp(`^${name}`) });
const teilungChip = (name: string) => within(screen.getByRole('group', { name: 'Schnellwahl der Teilung' })).getByRole('button', { name });
const zahlungsart = (name: string) => within(screen.getByRole('group', { name: 'Bezahlt mit' })).getByRole('button', { name: new RegExp(`^${name}`) });
const gespeichert = () => q.aufrufe.filter((a) => a.aktion === 'eintrag_speichern').map((a) => a.daten);

beforeEach(() => {
  localStorage.clear();
  setzeVerkleinerer(async (b) => b);
});
afterEach(async () => {
  cleanup();
  entferneRueckmeldung();
  await z.setzeAktiveQuelle(null);
  location.hash = '';
});

/** Drei Billa-Einträge (Peter, Lebensmittel, ⅓, Karte, gleicher Betrag) ergeben eine Schnellvorlage. */
function billaGewohnheit(betrag = 2345, zahlungsart_id = 'pluxee') {
  return [1, 3, 5].map((t) =>
    eintrag({ datum: `2026-12-${String(t).padStart(2, '0')}`, betrag_cent: betrag, haendler: 'Billa', teil_a: 1, teil_b: 2, zahlungsart_id }),
  );
}

describe('U4 Speichern, Kategorie und Teilung', () => {
  it('„Speichern“ ist gesperrt ohne Betrag oder ohne Kategorie', async () => {
    await starte();
    expect(knopf('Speichern')).toHaveProperty('disabled', true);
    tippe('1', '0');
    expect(knopf('Speichern')).toHaveProperty('disabled', true);
    fireEvent.click(kategorie('Lebensmittel'));
    expect(knopf('Speichern')).toHaveProperty('disabled', false);
    tippe('Löschen', 'Löschen');
    expect(knopf('Speichern')).toHaveProperty('disabled', true);
  });

  it('Kategorie setzt die zuletzt dort gewählte Teilung', async () => {
    await starte([eintrag({ datum: '2026-12-10', betrag_cent: 1000, kategorie_id: 'drogerie', teil_a: 2, teil_b: 1 })]);
    fireEvent.click(kategorie('Drogerie'));
    expect(teilungChip('⅔ Peter, ⅓ Sabine').getAttribute('aria-pressed')).toBe('true');
  });

  it('von Hand geänderte Teilung bleibt beim Wechsel der Kategorie', async () => {
    await starte([eintrag({ datum: '2026-12-10', betrag_cent: 1000, kategorie_id: 'drogerie', teil_a: 2, teil_b: 1 })]);
    fireEvent.click(teilungChip('nur Peter'));
    fireEvent.click(kategorie('Drogerie'));
    expect(teilungChip('nur Peter').getAttribute('aria-pressed')).toBe('true');
  });

  it('Beim Öffnen: Datum heute, bezahlt von mir, halbe-halbe, Konto/Karte, keine Kategorie', async () => {
    await starte();
    expect(betrag()).toContain('0,00');
    expect(screen.getByRole('group', { name: /Datum: Heute, 17\.12\./ })).toBeTruthy();
    expect(knopf('Heute').getAttribute('aria-pressed')).toBe('true');
    expect(within(screen.getByRole('group', { name: 'Bezahlt von' })).getByRole('button', { name: 'Peter' }).getAttribute('aria-pressed')).toBe('true');
    expect(teilungChip('Halbe-halbe').getAttribute('aria-pressed')).toBe('true');
    expect(zahlungsart('Konto/Karte').getAttribute('aria-pressed')).toBe('true');
    const gruppe = screen.getByRole('group', { name: 'Kategorie' });
    expect(within(gruppe).queryAllByRole('button', { pressed: true })).toHaveLength(0);
  });
});

describe('Klickpfade', () => {
  it('ohne Vorlage, glatter Betrag: 1, 0, Kategorie, Speichern (5 Tipps mit Plus)', async () => {
    await starte();
    tippe('1', '0');
    fireEvent.click(kategorie('Haushalt'));
    fireEvent.click(knopf('Speichern'));
    await waitFor(() => expect(gespeichert()).toHaveLength(1));
    const d = gespeichert()[0];
    expect(d.basis_version).toBeNull();
    expect(d.eintrag).toMatchObject({ betrag_cent: 1000, kategorie_id: 'haushalt', datum: HEUTE, bezahlt_von: 'A', teil_a: 1, teil_b: 1, zahlungsart_id: 'konto', quelle: 'hand', kein_duplikat: false });
  });

  it('ohne Vorlage, mit Cent: 2 3 , 4 5, Lebensmittel, Speichern (8 Tipps)', async () => {
    await starte();
    tippe('2', '3', ',', '4', '5');
    expect(betrag()).toContain('23,45');
    fireEvent.click(kategorie('Lebensmittel'));
    fireEvent.click(knopf('Speichern'));
    await waitFor(() => expect(gespeichert()).toHaveLength(1));
    expect(gespeichert()[0].eintrag.betrag_cent).toBe(2345);
  });

  it('Schnellvorlage, Betrag neu: Chip, 2 3 , 4 5, Speichern (8 Tipps)', async () => {
    await starte(billaGewohnheit(1999, 'konto').map((e, i) => ({ ...e, betrag_cent: 1000 + i * 111 })));
    fireEvent.click(within(screen.getByRole('group', { name: 'Schnellvorlagen' })).getByRole('button', { name: 'Billa' }));
    tippe('2', '3', ',', '4', '5');
    fireEvent.click(knopf('Speichern'));
    await waitFor(() => expect(gespeichert()).toHaveLength(1));
    expect(gespeichert()[0].eintrag).toMatchObject({ haendler: 'Billa', betrag_cent: 2345, kategorie_id: 'lebensmittel', teil_a: 1, teil_b: 2 });
  });

  it('nach dem Speichern: Hinweis „Gespeichert.“ mit „Rückgängig“', async () => {
    await starte();
    tippe('1', '0');
    fireEvent.click(kategorie('Haushalt'));
    fireEvent.click(knopf('Speichern'));
    const hinweis = await screen.findByText('Gespeichert.');
    expect(hinweis).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Rückgängig' }));
    await waitFor(() => expect(q.aufrufe.some((a) => a.aktion === 'eintrag_loeschen' && a.daten.geloescht === true)).toBe(true));
  });
});

describe('U16 Schnellvorlagen', () => {
  it('Vorlage mit üblichem Betrag macht „Speichern“ sofort frei (3 Tipps)', async () => {
    await starte(billaGewohnheit());
    fireEvent.click(within(screen.getByRole('group', { name: 'Schnellvorlagen' })).getByRole('button', { name: /^Billa 23,45\s€$/ }));
    expect(knopf('Speichern')).toHaveProperty('disabled', false);
    fireEvent.click(knopf('Speichern'));
    await waitFor(() => expect(gespeichert()).toHaveLength(1));
    expect(gespeichert()[0].eintrag).toMatchObject({ haendler: 'Billa', betrag_cent: 2345, zahlungsart_id: 'pluxee', teil_a: 1, teil_b: 2 });
  });

  it('ohne Einträge fehlt die Zeile', async () => {
    await starte();
    expect(screen.queryByRole('group', { name: 'Schnellvorlagen' })).toBeNull();
  });
});

describe('U15 Händler-Vorschlag', () => {
  it('füllt Kategorie, Teilung, Zahlungsart und üblichen Betrag und markiert sie', async () => {
    await starte(billaGewohnheit());
    const feld = screen.getByLabelText('Händler');
    fireEvent.focus(feld);
    fireEvent.input(feld, { target: { value: 'Bi' } });
    fireEvent.click(within(screen.getByRole('group', { name: 'Vorschläge für Händler' })).getByRole('button', { name: 'Billa' }));
    expect((screen.getByLabelText('Händler') as HTMLInputElement).value).toBe('Billa');
    expect(kategorie('Lebensmittel').getAttribute('aria-pressed')).toBe('true');
    expect(teilungChip('⅓ Peter, ⅔ Sabine').getAttribute('aria-pressed')).toBe('true');
    expect(zahlungsart('Pluxee').getAttribute('aria-pressed')).toBe('true');
    expect(betrag()).toContain('23,45');
    expect(document.querySelector('[data-feld="kategorie"]')?.getAttribute('data-gefuellt')).toBe('ja');
    expect(document.querySelector('[data-feld="betrag"]')?.getAttribute('data-gefuellt')).toBe('ja');
  });

  it('angefasste Felder bleiben', async () => {
    await starte(billaGewohnheit());
    tippe('5');
    fireEvent.click(zahlungsart('Bar'));
    fireEvent.click(kategorie('Drogerie'));
    const feld = screen.getByLabelText('Händler');
    fireEvent.focus(feld);
    fireEvent.input(feld, { target: { value: 'Bil' } });
    fireEvent.click(within(screen.getByRole('group', { name: 'Vorschläge für Händler' })).getByRole('button', { name: 'Billa' }));
    expect(betrag()).toContain('5,00');
    expect(zahlungsart('Bar').getAttribute('aria-pressed')).toBe('true');
    expect(kategorie('Drogerie').getAttribute('aria-pressed')).toBe('true');
    expect(teilungChip('⅓ Peter, ⅔ Sabine').getAttribute('aria-pressed')).toBe('true');
  });

  it('vor dem ersten Buchstaben stehen schon die häufigsten Händler', async () => {
    await starte(billaGewohnheit());
    fireEvent.focus(screen.getByLabelText('Händler'));
    expect(within(screen.getByRole('group', { name: 'Vorschläge für Händler' })).getByRole('button', { name: 'Billa' })).toBeTruthy();
  });
});

describe('U17 Zahlungsart', () => {
  it('wählbar, Standard Konto/Karte, abgeschaltete fehlt', async () => {
    await starte();
    expect(zahlungsart('Konto/Karte').getAttribute('aria-pressed')).toBe('true');
    expect(within(screen.getByRole('group', { name: 'Bezahlt mit' })).queryByRole('button', { name: /Scheck/ })).toBeNull();
    fireEvent.click(zahlungsart('Pluxee'));
    tippe('1', '0');
    fireEvent.click(kategorie('Haushalt'));
    fireEvent.click(knopf('Speichern'));
    await waitFor(() => expect(gespeichert()).toHaveLength(1));
    expect(gespeichert()[0].eintrag.zahlungsart_id).toBe('pluxee');
  });
});

describe('U6 Duplikat (B2a)', () => {
  const vorhanden = () => eintrag({ id: 'alt', datum: '2026-12-12', betrag_cent: 2345, haendler: 'Billa', erfasst_von: 'B' });

  it('Blatt erscheint vor dem Speichern; „Nicht speichern“ speichert nichts', async () => {
    await starte([vorhanden()]);
    tippe('2', '3', ',', '4', '5');
    fireEvent.click(kategorie('Lebensmittel'));
    fireEvent.click(knopf('Speichern'));
    const blatt = await screen.findByRole('dialog', { name: 'Diesen Betrag gibt es schon' });
    expect(blatt.textContent).toContain('Billa');
    expect(blatt.textContent).toContain('erfasst von Sabine');
    expect(blatt.querySelector('[data-tour="duplikat"]')).not.toBeNull();
    fireEvent.click(within(blatt).getByRole('button', { name: 'Nicht speichern' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Diesen Betrag gibt es schon' })).toBeNull());
    expect(gespeichert()).toHaveLength(0);
  });

  it('„Trotzdem speichern“ setzt kein_duplikat', async () => {
    await starte([vorhanden()]);
    tippe('2', '3', ',', '4', '5');
    fireEvent.click(kategorie('Lebensmittel'));
    fireEvent.click(knopf('Speichern'));
    const blatt = await screen.findByRole('dialog', { name: 'Diesen Betrag gibt es schon' });
    fireEvent.click(within(blatt).getByRole('button', { name: 'Trotzdem speichern' }));
    await waitFor(() => expect(gespeichert()).toHaveLength(1));
    expect(gespeichert()[0].eintrag.kein_duplikat).toBe(true);
  });
});

describe('Beleg (U5, U18)', () => {
  async function foto() {
    fireEvent.click(knopf('Foto'));
    const eingabe = document.querySelector('input[type="file"]') as HTMLInputElement;
    const datei = new File(['bild'], 'bon.jpg', { type: 'image/jpeg' });
    Object.defineProperty(eingabe, 'files', { value: [datei], configurable: true });
    fireEvent.change(eingabe);
  }

  it('U5: Ergebnis überschreibt keine angefassten Felder, unsichere Felder sind markiert', async () => {
    await starte();
    tippe('9', '9');
    q.beleg.vorschlag = { haendler: 'Spar', datum: '2026-12-16', betrag_cent: 1234, kategorie_id: 'drogerie', unsicher: ['datum'] };
    await foto();
    await waitFor(() => expect((screen.getByLabelText('Händler') as HTMLInputElement).value).toBe('Spar'));
    expect(betrag()).toContain('99,00');
    expect(kategorie('Drogerie').getAttribute('aria-pressed')).toBe('true');
    const datum = document.querySelector('[data-feld="datum"]')!;
    expect(datum.getAttribute('data-unsicher')).toBe('ja');
    expect(datum.textContent).toContain('Bitte prüfen');
  });

  it('U18: bekannter Händler bringt Teilung und Zahlungsart aus der Gewohnheit, Betrag vom Beleg', async () => {
    await starte(billaGewohnheit());
    q.beleg.vorschlag = { haendler: 'Billa', datum: '2026-12-16', betrag_cent: 1780, kategorie_id: 'drogerie', unsicher: [] };
    await foto();
    await waitFor(() => expect(betrag()).toContain('17,80'));
    expect(teilungChip('⅓ Peter, ⅔ Sabine').getAttribute('aria-pressed')).toBe('true');
    expect(zahlungsart('Pluxee').getAttribute('aria-pressed')).toBe('true');
    expect(kategorie('Lebensmittel').getAttribute('aria-pressed')).toBe('true');
  });

  it('Hinweis nach dem Foto nennt den Grund', () => {
    expect(belegZustandNach({ beleg_datei_id: 'd', ki_fehler: null })).toBeNull();
    expect(belegZustandNach({ beleg_datei_id: 'd', ki_fehler: 'KEIN_SCHLUESSEL' })).toBe('ausgefallen');
    expect(belegZustandNach({ beleg_datei_id: 'd', ki_fehler: 'KONTINGENT' })).toBe('ausgefallen');
    expect(belegZustandNach({ beleg_datei_id: 'd', ki_fehler: 'KEIN_BELEG' })).toBe('kein_beleg');
    expect(belegZustandNach({ beleg_datei_id: 'd', ki_fehler: 'UNLESBAR' })).toBe('fehler');
    expect(belegZustandNach({ beleg_datei_id: '', ki_fehler: 'KEIN_SCHLUESSEL' })).toBe('ohne_foto');
  });

  it('nicht lesbarer Beleg: Hinweis, Foto bleibt angehängt', async () => {
    await starte();
    q.beleg.ki_fehler = 'KEIN_BELEG';
    await foto();
    expect(await screen.findByText(/Auf dem Foto war kein Beleg zu erkennen\./)).toBeTruthy();
    tippe('1', '0');
    fireEvent.click(kategorie('Haushalt'));
    fireEvent.click(knopf('Speichern'));
    await waitFor(() => expect(gespeichert()).toHaveLength(1));
    expect(gespeichert()[0].eintrag.beleg_datei_id).toBe('datei-1');
  });
});

describe('U14 Entwurf', () => {
  it('wird vor dem Öffnen der Kamera gespeichert und nach Neustart wiederhergestellt', async () => {
    await starte();
    tippe('4', ',', '8');
    fireEvent.click(kategorie('Lebensmittel'));
    fireEvent.click(knopf('Foto'));
    expect(localStorage.getItem(ENTWURF_SCHLUESSEL)).not.toBeNull();
    cleanup();
    render(<ErfassenSeite params={{}} />);
    await screen.findByRole('dialog', { name: 'Neuer Eintrag' });
    expect(betrag()).toContain('4,80');
    expect(kategorie('Lebensmittel').getAttribute('aria-pressed')).toBe('true');
  });

  it('nach dem Speichern ist der Entwurf weg', async () => {
    await starte();
    tippe('4');
    fireEvent.click(kategorie('Lebensmittel'));
    fireEvent.click(knopf('Foto'));
    fireEvent.click(knopf('Speichern'));
    await waitFor(() => expect(gespeichert()).toHaveLength(1));
    await waitFor(() => expect(localStorage.getItem(ENTWURF_SCHLUESSEL)).toBeNull());
  });

  it('in der Vorführung wird nichts im Handy gespeichert', async () => {
    await starte([], { art: 'vorfuehrung' });
    tippe('4');
    fireEvent.click(knopf('Foto'));
    expect(localStorage.getItem(ENTWURF_SCHLUESSEL)).toBeNull();
  });
});

describe('Anker und weitere Zustände', () => {
  it('trägt die Anker der Tour', async () => {
    await starte(billaGewohnheit());
    for (const a of ['ziffernblock', 'schnellvorlagen', 'haendler', 'teilung', 'zahlungsart', 'foto', 'speichern']) {
      expect(document.querySelector(`[data-tour="${a}"]`), a).not.toBeNull();
    }
  });

  it('Datum in der Zukunft zeigt einen Fehler am Feld', async () => {
    await starte();
    const kalender = screen.getByLabelText('Datum wählen') as HTMLInputElement;
    fireEvent.input(kalender, { target: { value: '2026-12-25' } });
    tippe('1');
    fireEvent.click(kategorie('Haushalt'));
    // Am Feld und noch einmal über „Speichern“ (dort sieht man ihn auch bei offenem Ziffernblock).
    expect(screen.getAllByText('Das Datum liegt in der Zukunft.')).toHaveLength(2);
    expect(knopf('Speichern')).toHaveProperty('disabled', true);
  });

  it('Gutschrift: Betrag mit Minus', async () => {
    await starte();
    fireEvent.click(knopf(/Mehr Angaben/));
    fireEvent.click(screen.getByRole('switch', { name: /Gutschrift oder Rückgabe/ }));
    tippe('5');
    fireEvent.click(kategorie('Haushalt'));
    fireEvent.click(knopf('Speichern'));
    await waitFor(() => expect(gespeichert()).toHaveLength(1));
    expect(gespeichert()[0].eintrag.betrag_cent).toBe(-500);
  });

  it('Abbrechen mit Betrag fragt nach', async () => {
    await starte();
    tippe('5');
    fireEvent.click(knopf('Schließen'));
    expect(await screen.findByRole('dialog', { name: 'Eingaben verwerfen?' })).toBeTruthy();
  });
});
