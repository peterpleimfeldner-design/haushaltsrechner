/** B3a Eintrag ansehen und bearbeiten: U8, Korrektur, Löschen, Gelöscht, Konflikt-freier Normalfall. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, describe, expect, it } from 'vitest';
import EintragSeite from '../../../src/seiten/eintrag/index';
import * as z from '../../../src/zustand/index';
import { entferneRueckmeldung } from '../../../src/seiten/erfassen/rueckmeldung';
import { eintrag, testQuelle, type TestQuelle } from '../erfassen/hilfen';

let q: TestQuelle;

async function oeffne(e: ReturnType<typeof eintrag>, weitere: ReturnType<typeof eintrag>[] = []) {
  q = testQuelle([e, ...weitere]);
  await z.setzeAktiveQuelle(q);
  location.hash = `#/eintrag/${e.id}`;
  render(<EintragSeite params={{ id: e.id }} />);
  return screen.findByRole('dialog', { name: 'Eintrag' });
}

const knopf = (name: string | RegExp) => screen.getByRole('button', { name });
const aufrufe = (aktion: string) => q.aufrufe.filter((a) => a.aktion === aktion).map((a) => a.daten);

afterEach(async () => {
  cleanup();
  entferneRueckmeldung();
  await z.setzeAktiveQuelle(null);
  location.hash = '';
});

describe('B3a offen', () => {
  it('zeigt die Werte, „Erfasst von“ und speichert eine Änderung mit basis_version', async () => {
    const e = eintrag({ id: 'x1', datum: '2026-12-16', betrag_cent: 2345, haendler: 'Billa', erfasst_von: 'B', erfasst_am: '2026-12-16T17:04:00Z', geaendert_von: 'A', geaendert_am: '2026-12-17T08:00:00Z', version: 3 });
    await oeffne(e);
    expect(screen.getByRole('textbox', { name: 'Betrag' }).textContent).toContain('23,45');
    expect(screen.getByText(/Erfasst von Sabine am 16\.12\. um 18:04, geändert von Peter am 17\.12\./)).toBeTruthy();
    fireEvent.input(screen.getByLabelText('Händler'), { target: { value: 'Billa Plus' } });
    fireEvent.click(knopf('Speichern'));
    await waitFor(() => expect(aufrufe('eintrag_speichern')).toHaveLength(1));
    expect(aufrufe('eintrag_speichern')[0]).toMatchObject({ basis_version: 3, eintrag: { id: 'x1', haendler: 'Billa Plus', betrag_cent: 2345 } });
  });

  it('„Löschen“ löscht ohne Rückfrage, mit Rückgängig', async () => {
    await oeffne(eintrag({ id: 'x2', datum: '2026-12-16', betrag_cent: 500 }));
    fireEvent.click(knopf('Eintrag löschen'));
    await waitFor(() => expect(aufrufe('eintrag_loeschen')).toHaveLength(1));
    expect(aufrufe('eintrag_loeschen')[0]).toMatchObject({ id: 'x2', basis_version: 1, geloescht: true });
    expect(await screen.findByText('Gelöscht.')).toBeTruthy();
  });

  it('abgeschaltete Zahlungsart erscheint nur am alten Eintrag, grau (U17)', async () => {
    await oeffne(eintrag({ id: 'x3', datum: '2026-12-16', betrag_cent: 500, zahlungsart_id: 'scheck' }));
    const chip = within(screen.getByRole('group', { name: 'Bezahlt mit' })).getByRole('button', { name: /Scheck/ });
    expect(chip.getAttribute('data-abgeschaltet')).toBe('ja');
  });

  it('Ziffernblock bleibt zu, bis der Betrag angetippt wird (Händler sofort sichtbar)', async () => {
    const form = await oeffne(eintrag({ id: 'x4', datum: '2026-12-16', betrag_cent: 500, haendler: 'Billa' }));
    expect(within(form).queryByRole('group', { name: 'Ziffernblock' })).toBeNull();
    expect(within(form).getByLabelText('Händler')).toBeTruthy();
    fireEvent.click(within(form).getByRole('textbox', { name: 'Betrag' }));
    expect(within(form).getByRole('group', { name: 'Ziffernblock' })).toBeTruthy();
  });

  it('unbekannte ID: Hinweis statt Formular', async () => {
    q = testQuelle([]);
    await z.setzeAktiveQuelle(q);
    render(<EintragSeite params={{ id: 'gibts-nicht' }} />);
    expect(await screen.findByText('Diesen Eintrag gibt es nicht mehr.')).toBeTruthy();
  });
});

describe('U8 abgerechnet', () => {
  const abgerechnet = () => eintrag({ id: 'ab1', datum: '2026-11-20', betrag_cent: 4000, haendler: 'OMV', kategorie_id: 'tanken', abrechnung_id: 'r1' });

  it('Betrag, Datum, Bezahlt von und Teilung sind gesperrt; Kategorie bleibt änderbar', async () => {
    await oeffne(abgerechnet());
    expect(screen.getByText('Dieser Eintrag ist abgerechnet. Betrag, Datum und Teilung lassen sich nicht mehr ändern.')).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Ziffernblock' })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Schnellwahl der Teilung' })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Bezahlt von' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Datum:/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Eintrag löschen' })).toBeNull();
    fireEvent.click(knopf('Weitere Kategorien'));
    fireEvent.click(within(screen.getByRole('group', { name: 'Kategorie' })).getByRole('button', { name: /^Haushalt/ }));
    fireEvent.click(knopf('Speichern'));
    await waitFor(() => expect(aufrufe('eintrag_speichern')).toHaveLength(1));
    expect(aufrufe('eintrag_speichern')[0].eintrag).toMatchObject({ kategorie_id: 'haushalt', betrag_cent: 4000 });
  });

  it('„Korrektur buchen“ erklärt und bucht mit neuen Werten', async () => {
    await oeffne(abgerechnet());
    fireEvent.click(knopf('Korrektur buchen'));
    const blatt = await screen.findByRole('dialog', { name: 'Korrektur buchen' });
    expect(blatt.textContent).toContain('Der alte Eintrag bleibt in der abgeschlossenen Abrechnung.');
    fireEvent.click(within(blatt).getByRole('button', { name: 'Werte ändern' }));
    const form = await screen.findByRole('dialog', { name: 'Korrektur' });
    const block = within(form).getByRole('group', { name: 'Ziffernblock' });
    fireEvent.click(within(block).getByRole('button', { name: 'Löschen' }));
    fireEvent.click(within(block).getByRole('button', { name: '3' }));
    fireEvent.click(within(form).getByRole('button', { name: 'Korrektur speichern' }));
    await waitFor(() => expect(aufrufe('eintrag_korrigieren')).toHaveLength(1));
    const d = aufrufe('eintrag_korrigieren')[0];
    expect(d.original_id).toBe('ab1');
    expect(d.neu).toMatchObject({ betrag_cent: 4300, quelle: 'korrektur', kein_duplikat: true, haendler: 'OMV' });
    expect(d.neu.id).not.toBe('ab1');
  });

  it('„Nur stornieren“ bucht nur die Gegenbuchung', async () => {
    await oeffne(abgerechnet());
    fireEvent.click(knopf('Korrektur buchen'));
    const blatt = await screen.findByRole('dialog', { name: 'Korrektur buchen' });
    fireEvent.click(within(blatt).getByRole('button', { name: 'Nur stornieren' }));
    await waitFor(() => expect(aufrufe('eintrag_korrigieren')).toHaveLength(1));
    expect(aufrufe('eintrag_korrigieren')[0]).toMatchObject({ original_id: 'ab1', neu: null });
  });
});

describe('gelöscht', () => {
  it('alles gesperrt, ein Knopf „Wiederherstellen“', async () => {
    await oeffne(eintrag({ id: 'g1', datum: '2026-12-10', betrag_cent: 700, geloescht: true, version: 2 }));
    expect(screen.queryByRole('button', { name: 'Speichern' })).toBeNull();
    fireEvent.click(knopf('Wiederherstellen'));
    await waitFor(() => expect(aufrufe('eintrag_loeschen')).toHaveLength(1));
    expect(aufrufe('eintrag_loeschen')[0]).toMatchObject({ id: 'g1', basis_version: 2, geloescht: false });
  });
});
