/** Startseite: „Händler aufräumen“ und „Kategorien vorschlagen“ mit den echten Fällen vom 18.12.2026. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { STANDARD_EINSTELLUNGEN, schreibeEinstellungen } from '../../../src/einstellungen/index';
import StartSeite from '../../../src/seiten/start/index';
import * as z from '../../../src/zustand/index';
import { eintrag, testQuelle, type TestQuelle } from '../erfassen/hilfen';

let q: TestQuelle;

async function zeige(liste: ReturnType<typeof eintrag>[]) {
  q = testQuelle(liste);
  await z.setzeAktiveQuelle(q);
  render(<StartSeite params={{}} />);
}
const gespeichert = () => q.aufrufe.filter((a) => a.aktion === 'eintrag_speichern').map((a) => a.daten.eintrag);

beforeEach(() => {
  localStorage.clear();
  schreibeEinstellungen({ ...STANDARD_EINSTELLUNGEN, bewegung_reduzieren: true });
});
afterEach(async () => {
  cleanup();
  await z.setzeAktiveQuelle(null);
  localStorage.clear();
});

const ECHT = () => [
  eintrag({ datum: '2026-12-07', betrag_cent: 12427, haendler: 'Billa', kategorie_id: 'lebensmittel' }),
  eintrag({ datum: '2026-12-17', betrag_cent: 1300, haendler: 'Amazon', kategorie_id: 'geschenke' }),
  eintrag({ datum: '2026-12-01', betrag_cent: 32064, haendler: 'Amazon Baum', kategorie_id: 'sonstiges' }),
  eintrag({ datum: '2026-12-01', betrag_cent: 2600, haendler: 'Amazon Ernst', kategorie_id: 'geschenke' }),
  eintrag({ datum: '2026-12-18', betrag_cent: 5000, haendler: 'Billa Gutschein Franz', kategorie_id: 'geschenke' }),
  eintrag({ datum: '2026-12-10', betrag_cent: 15000, haendler: 'Kuba Spende', kategorie_id: 'sonstiges' }),
  eintrag({ datum: '2026-12-07', betrag_cent: 2200, haendler: 'Fasching', kategorie_id: 'sonstiges' }),
  eintrag({ datum: '2026-12-09', betrag_cent: 7012, haendler: 'Action', kategorie_id: 'sonstiges' }),
];

describe('Händler aufräumen', () => {
  it('trennt die drei Fälle und speichert sie', async () => {
    await zeige(ECHT());
    fireEvent.click(await screen.findByText('Händler aufräumen: 3 Einträge'));
    const blatt = await screen.findByRole('dialog', { name: 'Händler aufräumen' });
    fireEvent.click(within(blatt).getByRole('button', { name: '3 Einträge ändern' }));
    await waitFor(() => expect(gespeichert()).toHaveLength(3));
    expect(gespeichert().map((e) => [e.haendler, e.notiz]).sort()).toEqual([
      ['Amazon', 'Baum'],
      ['Amazon', 'Ernst'],
      ['Billa', 'Gutschein Franz'],
    ]);
  });
});

describe('Kategorien vorschlagen', () => {
  it('legt drei Kategorien an und bucht die sicheren Treffer um, Action nur auf Wunsch', async () => {
    await zeige(ECHT());
    fireEvent.click(await screen.findByText('3 neue Kategorien vorgeschlagen'));
    const blatt = await screen.findByRole('dialog', { name: 'Kategorien vorschlagen' });
    const action = within(blatt).getByText(/Action/).closest('label')!.querySelector('input') as HTMLInputElement;
    expect(action.checked).toBe(false);
    fireEvent.click(within(blatt).getByRole('button', { name: 'Übernehmen' }));
    await waitFor(() => expect(gespeichert()).toHaveLength(3));
    expect(q.bestand.kategorien.map((k) => k.id).slice(-4)).toEqual(['weihnachten', 'spenden', 'freizeit', 'sonstiges']);
    expect(Object.fromEntries(gespeichert().map((e) => [e.haendler, e.kategorie_id]))).toEqual({
      'Amazon Baum': 'weihnachten',
      'Kuba Spende': 'spenden',
      Fasching: 'freizeit',
    });
  });

  it('kein Vorschlag ohne passenden Eintrag', async () => {
    await zeige([eintrag({ datum: '2026-12-07', betrag_cent: 100, haendler: 'Billa', kategorie_id: 'lebensmittel' })]);
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText(/Kategorie/)).toBeNull();
  });
});
