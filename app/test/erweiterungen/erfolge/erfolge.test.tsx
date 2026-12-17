/**
 * Erfolge und Aufmerksamkeiten in der App (Welle 5, Agent 5D): ZU30 für Erfolge, ZU35 (Team-Balken, Meldung,
 * Feier, Schalter „Aufmerksamkeiten“), ZU36 (keine eigenen Vorschläge), Wunschliste und Belohnung wählen/einlösen.
 * Heute ist in den Testdaten der 01.12.2026.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EINSTELLUNGEN_STANDARD, type Einstellungen } from '@haushalt/shared/typen';
import { quellenArt } from '../../../src/daten/sperre';
import { STANDARD_EINSTELLUNGEN, leseEinstellungen, schreibeEinstellungen } from '../../../src/einstellungen/index';
import { aktiveErweiterungen, erweiterungen } from '../../../src/erweiterungen/index';
import { erfolge, ladeLogik } from '../../../src/erweiterungen/erfolge/index';
import { Feier } from '../../../src/erweiterungen/erfolge/feier';
import { abzeichenKarte, pruefeFehlende } from '../../../src/erweiterungen/erfolge/logik';
import ErfolgeSeite from '../../../src/erweiterungen/erfolge/seite';
import WunschSeite from '../../../src/erweiterungen/erfolge/seite2';
import { ladeAusQuelle, setzeAktiveQuelle } from '../../../src/zustand/index';
import { HEUTE, type Attrappe } from '../../seiten/eintraege/hilfen';
import { aufrufeVon, belege, erfolgsQuelle, wunsch, zeile } from './hilfe';

const AN = { ...EINSTELLUNGEN_STANDARD } as Record<string, string>;

async function aktiv(q: Attrappe): Promise<Attrappe> {
  await setzeAktiveQuelle(q);
  return q;
}

beforeEach(() => {
  localStorage.clear();
  schreibeEinstellungen({ ...STANDARD_EINSTELLUNGEN });
  quellenArt.value = 'echt';
});
afterEach(async () => {
  cleanup();
  await setzeAktiveQuelle(null);
  localStorage.clear();
  quellenArt.value = 'echt';
  location.hash = '';
});

describe('ZU30 Schalter der Erfolge', () => {
  it('aus → keine Route, keine Karte, kein Eintrag unter Mehr, keine Feier', () => {
    const aus = { ...AN, funktion_erfolge: 'aus' };
    expect(erfolge.aktiv(aus)).toBe(false);
    expect(aktiveErweiterungen(erweiterungen, aus).some((e) => e.id === 'erfolge')).toBe(false);
  });
  it('an → Seiten Erfolge und Wunschliste, beide unter Mehr, Feier nach dem Abschluss', () => {
    expect(erfolge.aktiv(AN)).toBe(true);
    expect(erfolge.routen?.map((r) => r.pfad)).toEqual(['/erfolge', '/wunschliste']);
    expect(erfolge.mehrEintraege?.map((m) => m.pfad)).toEqual(['/erfolge', '/wunschliste']);
    expect(erfolge.nachAbschluss).toBeTypeOf('function');
  });
  it('„Aufmerksamkeiten“ aus → keine Wunschliste unter Mehr', async () => {
    const q = erfolgsQuelle();
    q.bestand.einstellungen = { ...EINSTELLUNGEN_STANDARD, funktion_belohnungen: 'aus' } as Einstellungen;
    await aktiv(q);
    expect(erfolge.mehrEintraege?.map((m) => m.pfad)).toEqual(['/erfolge']);
  });
  it('in der Vorführung ausgeblendet', () => {
    quellenArt.value = 'vorfuehrung';
    expect(erfolge.aktiv(AN)).toBe(false);
  });
});

describe('ZU35 neues Abzeichen wird einmal gemeldet', () => {
  it('Karte führt zu den Erfolgen; nach dem Wegtippen kommt sie nicht wieder', async () => {
    await ladeLogik();
    const q = erfolgsQuelle();
    q.bestand.abzeichen = [zeile('eintraege_50', 'A')];
    const k = abzeichenKarte(q.bestand, HEUTE)!;
    expect(k).toMatchObject({ text: 'Neues Abzeichen: 50 Belege eingetragen', pfad: '/erfolge', symbol: 'stern' });
    k.weg!();
    expect(leseEinstellungen().zusatz.abzeichen_gemeldet).toEqual(['eintraege_50-A']);
    expect(abzeichenKarte(q.bestand, HEUTE)).toBeNull();
    // Über die Andockstelle (Logik geladen) ebenso.
    expect(erfolge.startKarten![0]!(q.bestand, HEUTE)).toBeNull();
  });
  it('Abzeichen des Partners und Team-Ziele mit eigenem Satz', () => {
    const q = erfolgsQuelle();
    q.bestand.abzeichen = [zeile('nachtrag_10', 'B')];
    expect(abzeichenKarte(q.bestand, HEUTE)?.text).toBe('Sabine hat ein neues Abzeichen: Kontoprüfer');
    q.bestand.abzeichen = [zeile('erster_abschluss', 'A', { team: true }), zeile('erster_abschluss', 'B', { team: true })];
    expect(abzeichenKarte(q.bestand, HEUTE)?.text).toBe('Gemeinsam erreicht: Erste Abrechnung');
  });
  it('die Seite Erfolge zählt als gesehen', async () => {
    const q = await aktiv(erfolgsQuelle());
    q.bestand.abzeichen = [zeile('eintraege_50', 'A')];
    await ladeAusQuelle();
    render(<ErfolgeSeite params={{}} />);
    await waitFor(() => expect(leseEinstellungen().zusatz.abzeichen_gemeldet).toContain('eintraege_50-A'));
    expect(abzeichenKarte(q.bestand, HEUTE)).toBeNull();
  });
});

describe('Abzeichen prüfen lassen', () => {
  it('ruft abzeichen_pruefen, wenn die eigene Rechnung ein Abzeichen ohne Zeile zeigt, und für denselben Stand nur einmal', async () => {
    const q = await aktiv(erfolgsQuelle({ eintraege: belege(50, 'A', false, 'a') }));
    expect(await pruefeFehlende()).toBe(true);
    expect(await pruefeFehlende()).toBe(false);
    expect(aufrufeVon(q, 'abzeichen_pruefen')).toHaveLength(1);
  });
  it('ruft nicht, wenn alle Zeilen da sind oder die Vorführung läuft', async () => {
    const ohne = erfolgsQuelle({ eintraege: belege(3, 'A', false, 'a') });
    ohne.bestand.abrechnungen = [];
    const q = await aktiv(ohne);
    expect(await pruefeFehlende()).toBe(false);
    quellenArt.value = 'vorfuehrung';
    q.bestand.eintraege = belege(50, 'B', false, 'b');
    await ladeAusQuelle();
    expect(await pruefeFehlende()).toBe(false);
    expect(aufrufeVon(q, 'abzeichen_pruefen')).toHaveLength(0);
  });
});

describe('ZU35 Seite Erfolge', () => {
  it('Team-Balken in beiden Farben mit den Beiträgen, ohne Sieger', async () => {
    await aktiv(erfolgsQuelle({ eintraege: [...belege(22, 'A', true, 'a'), ...belege(17, 'B', true, 'b')] }));
    render(<ErfolgeSeite params={{}} />);
    const balken = screen.getByRole('progressbar', { name: '50 Belege fotografiert' });
    expect(balken.querySelector('.fortschritt-a')).not.toBeNull();
    expect(balken.querySelector('.fortschritt-b')).not.toBeNull();
    expect(document.querySelector('.erfolge-beitraege')?.textContent).toBe('Peter 22, Sabine 17, noch 11');
    const text = document.body.textContent ?? '';
    for (const wort of ['führt', 'gewinnt', 'vorne', 'Sieger', 'besser als', 'Punkte', 'Rang']) expect(text).not.toContain(wort);
  });
  it('Serie als Satz und Kreise', async () => {
    await aktiv(erfolgsQuelle());
    render(<ErfolgeSeite params={{}} />);
    expect(screen.getByText('Noch kein Monat pünktlich abgeschlossen.')).toBeTruthy();
    expect(screen.getByText(/November zählt mit, wenn ihr bis 10\. Dezember abschließt/)).toBeTruthy();
    expect(document.querySelectorAll('.erfolge-serie-kreis')).toHaveLength(12);
  });
  it('eigene und fremde Abzeichen: erreicht mit Datum, offen mit Fortschritt', async () => {
    const q = erfolgsQuelle({ eintraege: [...belege(50, 'A', false, 'a'), ...belege(3, 'B', false, 'b')] });
    q.bestand.abzeichen = [zeile('eintraege_50', 'A', { erreicht_am: '2026-11-14' })];
    await aktiv(q);
    render(<ErfolgeSeite params={{}} />);
    const meine = screen.getByRole('region', { name: 'Deine Abzeichen' });
    expect(meine.textContent).toContain('50 Belege eingetragen');
    expect(meine.textContent).toContain('am 14.11.');
    expect(meine.textContent).toContain('50 von 250');
    expect(screen.getByRole('region', { name: 'Abzeichen von Sabine' }).textContent).toContain('3 von 50');
  });

  it('Empfänger wählt einen Wunsch aus der eigenen Liste; danach sehen beide ihn', async () => {
    const q = erfolgsQuelle({ eintraege: belege(50, 'A', false, 'a') });
    q.bestand.abzeichen = [zeile('eintraege_50', 'A')];
    q.bestand.wuensche = [wunsch('wa1', 'A', 'Frühstück ans Bett'), wunsch('wb1', 'B', 'Kinoabend')];
    await aktiv(q);
    render(<ErfolgeSeite params={{}} />);
    const bereich = screen.getByRole('region', { name: 'Aufmerksamkeiten' });
    expect(bereich.textContent).not.toContain('Kinoabend');
    fireEvent.click(screen.getByRole('button', { name: 'Frühstück ans Bett' }));
    await waitFor(() => expect(aufrufeVon(q, 'belohnung_speichern')).toHaveLength(1));
    expect(aufrufeVon(q, 'belohnung_speichern')[0]).toMatchObject({ id: 'eintraege_50-A', schritt: 'wunsch', wunsch_id: 'wa1' });
    await waitFor(() => expect(screen.getByText(/Peter bekommt von Sabine:/)).toBeTruthy());
    expect(screen.getByRole('region', { name: 'Aufmerksamkeiten' }).textContent).toContain('Frühstück ans Bett');
  });

  it('„Überraschung“ lässt den Server ziehen; ohne Wünsche zuerst zur Wunschliste', async () => {
    const q = erfolgsQuelle();
    q.bestand.abzeichen = [zeile('erstes_foto', 'A')];
    await aktiv(q);
    render(<ErfolgeSeite params={{}} />);
    expect(screen.getByText('Trag zuerst einen Wunsch ein.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Zur Wunschliste' }));
    expect(location.hash).toBe('#/wunschliste');
    cleanup();
    q.bestand.wuensche = [wunsch('wa1', 'A', 'Lieblingskuchen')];
    await ladeAusQuelle();
    render(<ErfolgeSeite params={{}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Überraschung' }));
    await waitFor(() => expect(aufrufeVon(q, 'belohnung_speichern')[0]).toMatchObject({ wunsch_id: 'zufall' }));
  });

  it('der Partner sieht den offenen Wunsch, kann aber nicht einlösen; der Empfänger bestätigt mit Rückfrage', async () => {
    const q = erfolgsQuelle({ person: 'B' });
    q.bestand.abzeichen = [zeile('eintraege_50', 'A', { wunsch_text: 'Frühstück ans Bett', status: 'offen' })];
    await aktiv(q);
    render(<ErfolgeSeite params={{}} />);
    expect(screen.getByText(/Peter bekommt von Sabine:/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Eingelöst' })).toBeNull();
    cleanup();
    q.bestand.person = 'A';
    await ladeAusQuelle();
    render(<ErfolgeSeite params={{}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Eingelöst' }));
    expect(screen.getByText('Hat Sabine „Frühstück ans Bett“ erfüllt?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ja, eingelöst' }));
    await waitFor(() => expect(aufrufeVon(q, 'belohnung_speichern')[0]).toMatchObject({ id: 'eintraege_50-A', schritt: 'eingeloest' }));
    await waitFor(() => expect(screen.getByText(/eingelöst am 01\.12\./)).toBeTruthy());
  });

  it('der Partner wartet auf die Wahl des Empfängers', async () => {
    const q = erfolgsQuelle({ person: 'B' });
    q.bestand.abzeichen = [zeile('eintraege_50', 'A')];
    q.bestand.wuensche = [wunsch('wa1', 'A', 'Frühstück ans Bett')];
    await aktiv(q);
    render(<ErfolgeSeite params={{}} />);
    expect(screen.getByText('Peter wählt noch einen Wunsch.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Frühstück ans Bett' })).toBeNull();
  });

  it('Team-Ziel: zwei Aufmerksamkeiten, eine in jede Richtung', async () => {
    const q = erfolgsQuelle();
    q.bestand.abzeichen = [
      zeile('erster_abschluss', 'A', { team: true, status: 'offen', wunsch_text: 'Lieblingskuchen' }),
      zeile('erster_abschluss', 'B', { team: true, status: 'offen', wunsch_text: 'Kinoabend' }),
    ];
    await aktiv(q);
    render(<ErfolgeSeite params={{}} />);
    expect(screen.getByText(/Peter bekommt von Sabine:/)).toBeTruthy();
    expect(screen.getByText(/Sabine bekommt von Peter:/)).toBeTruthy();
  });

  it('„Aufmerksamkeiten“ aus: Abzeichen bleiben, keine Wunschliste und keine Belohnung', async () => {
    const q = erfolgsQuelle({ eintraege: belege(50, 'A', false, 'a') });
    q.bestand.einstellungen = { ...EINSTELLUNGEN_STANDARD, funktion_belohnungen: 'aus' } as Einstellungen;
    q.bestand.abzeichen = [zeile('eintraege_50', 'A', { status: 'ohne' })];
    q.bestand.wuensche = [wunsch('wa1', 'A', 'Frühstück ans Bett')];
    await aktiv(q);
    render(<ErfolgeSeite params={{}} />);
    expect(screen.getByRole('region', { name: 'Deine Abzeichen' }).textContent).toContain('50 Belege eingetragen');
    expect(screen.queryByRole('region', { name: 'Aufmerksamkeiten' })).toBeNull();
    expect(screen.queryByText('Frühstück ans Bett')).toBeNull();
  });
});

describe('Wunschliste', () => {
  it('leer: Satz mit dem Namen des Partners', async () => {
    await aktiv(erfolgsQuelle());
    render(<WunschSeite params={{}} />);
    expect(screen.getByText('Schreib hier Kleinigkeiten auf, über die du dich freust. Bekommst du ein Abzeichen, erfüllt dir Sabine eine davon.')).toBeTruthy();
  });
  it('eigenen Wunsch hinzufügen (höchstens 60 Zeichen), ändern und entfernen; Liste des Partners nur lesen', async () => {
    const q = erfolgsQuelle();
    q.bestand.wuensche = [wunsch('wb1', 'B', 'Kinoabend')];
    await aktiv(q);
    render(<WunschSeite params={{}} />);
    const feld = screen.getByLabelText('Neuer Wunsch') as HTMLInputElement;
    expect(feld.maxLength).toBe(60);
    fireEvent.input(feld, { target: { value: 'Frühstück ans Bett' } });
    fireEvent.click(screen.getByRole('button', { name: 'Hinzufügen' }));
    await waitFor(() => expect(aufrufeVon(q, 'wunsch_speichern')).toHaveLength(1));
    expect(aufrufeVon(q, 'wunsch_speichern')[0]).toMatchObject({ wunsch: { person: 'A', text: 'Frühstück ans Bett', geloescht: false } });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Frühstück ans Bett entfernen' })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Frühstück ans Bett entfernen' }));
    await waitFor(() => expect(aufrufeVon(q, 'wunsch_speichern')).toHaveLength(2));
    expect(aufrufeVon(q, 'wunsch_speichern')[1]).toMatchObject({ wunsch: { geloescht: true } });
    const fremd = screen.getByRole('region', { name: 'Wünsche von Sabine' });
    expect(fremd.textContent).toContain('Kinoabend');
    expect(fremd.querySelector('button')).toBeNull();
  });
  it('„Aufmerksamkeiten“ aus: Hinweis statt Liste', async () => {
    const q = erfolgsQuelle();
    q.bestand.einstellungen = { ...EINSTELLUNGEN_STANDARD, funktion_belohnungen: 'aus' } as Einstellungen;
    await aktiv(q);
    render(<WunschSeite params={{}} />);
    expect(screen.getByText('Aufmerksamkeiten sind ausgeschaltet. Einschalten kannst du sie unter „Mehr → Zusatzfunktionen“.')).toBeTruthy();
    expect(screen.queryByLabelText('Neuer Wunsch')).toBeNull();
  });
});

describe('ZU35 Feier nach dem Abschluss (M6)', () => {
  it('mit erlaubter Bewegung: Feier einmal, dazu die Zeile zur Serie', async () => {
    const q = erfolgsQuelle();
    q.bestand.abrechnungen.push({ ...q.bestand.abrechnungen[1]!, id: 'AB2', bis_datum: '2026-11-30', abgeschlossen_am: '2026-12-01T09:00:00Z' });
    await aktiv(q);
    render(<Feier abrechnung_id="AB2" />);
    expect(document.querySelector('.erfolge-feier')).not.toBeNull();
    expect(screen.getByText('1 Monat in Folge pünktlich abgeschlossen')).toBeTruthy();
  });
  it('mit „Bewegung reduzieren“ ohne Feier, die Zeile zur Serie bleibt', async () => {
    schreibeEinstellungen({ ...STANDARD_EINSTELLUNGEN, bewegung_reduzieren: true });
    const q = erfolgsQuelle();
    q.bestand.abrechnungen.push({ ...q.bestand.abrechnungen[1]!, id: 'AB2', bis_datum: '2026-11-30', abgeschlossen_am: '2026-12-01T09:00:00Z' });
    await aktiv(q);
    render(<Feier abrechnung_id="AB2" />);
    expect(document.querySelector('.erfolge-feier')).toBeNull();
    expect(screen.getByText('1 Monat in Folge pünktlich abgeschlossen')).toBeTruthy();
  });
});

describe('ZU36 keine eigenen Vorschläge für Aufmerksamkeiten', () => {
  it('kein Text der Erweiterung schlägt etwas vor', () => {
    const ordner = join(__dirname, '../../../src/erweiterungen/erfolge');
    const verboten = [/\beinlad/i, /\bessen\b/i, /blumen/i, /restaurant/i, /kino/i, /massage/i, /zeit für/i, /wie wäre/i, /vorschlag/i, /tipp:/i, /schokolade/i, /frühstück/i];
    for (const datei of readdirSync(ordner)) {
      const text = readFileSync(join(ordner, datei), 'utf8');
      for (const muster of verboten) expect(`${datei}: ${muster.test(text) ? muster : 'ok'}`).toBe(`${datei}: ok`);
    }
  });
});
