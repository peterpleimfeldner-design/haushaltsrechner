/** Fixkosten in der App (Welle 5, Agent 5C): Seite unter Mehr, leerer Zustand und Ansicht in der Auswertung. */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Vorlage } from '@haushalt/shared/typen';
import { STANDARD_EINSTELLUNGEN, schreibeEinstellungen } from '../../src/einstellungen/index';
import { fixkosten } from '../../src/erweiterungen/fixkosten/index';
import FixkostenSeite from '../../src/erweiterungen/fixkosten/seite';
import { setzeAktiveQuelle } from '../../src/zustand/index';
import { attrappe, HEUTE, NAMEN, kurz, text } from '../seiten/eintraege/hilfen';

function v(id: string, teil: Partial<Vorlage> = {}): Vorlage {
  return {
    id, haendler: id, betrag_cent: 1000, kategorie_id: 'strom', bezahlt_von: 'A', teil_art: 'V', teil_a: 1, teil_b: 1,
    zahlungsart_id: 'konto', intervall_monate: 1, tag_im_monat: 5, start_datum: '2026-06-05', ende_datum: '', aktiv: true, notiz: '',
    naechste_faelligkeit: '2026-12-05', geaendert_von: 'A', geaendert_am: '', version: 1, rev: 1, ...teil,
  };
}

const VORLAGEN = [
  v('strom', { haendler: 'Energie AG', betrag_cent: 8900 }),
  v('kfz', { haendler: 'Kfz-Versicherung', betrag_cent: 48600, intervall_monate: 6, teil_a: 1, teil_b: 0, start_datum: '2026-04-01', tag_im_monat: 1 }),
  v('alt', { haendler: 'Alter Vertrag', aktiv: false }),
];

async function mitVorlagen(vorlagen: Vorlage[]) {
  const q = attrappe();
  q.bestand.wiederkehrend = vorlagen;
  await setzeAktiveQuelle(q);
  return q;
}

beforeEach(() => {
  localStorage.clear();
  schreibeEinstellungen({ ...STANDARD_EINSTELLUNGEN, bewegung_reduzieren: true });
});
afterEach(async () => {
  cleanup();
  await setzeAktiveQuelle(null);
  localStorage.clear();
  location.hash = '';
});

describe('Fixkosten-Seite', () => {
  it('Summen je Monat und Jahr, Anteile, je Vorlage eine Zeile; abgeschaltete fehlen', async () => {
    await mitVorlagen(VORLAGEN);
    const c = render(<FixkostenSeite params={{}} />).container;
    // Strom 89,00 + Kfz 81,00 im Monat; 1.068,00 + 972,00 im Jahr.
    expect([...c.querySelectorAll('.fixkosten-summe')].map((p) => [...p.children].map(text).join(' '))).toEqual(['170,00 € im Monat', '2.040,00 € im Jahr']);
    expect(c.querySelector('.teilungsbalken')?.getAttribute('aria-label')).toBeTruthy();
    const zeilen = [...c.querySelectorAll('.fixkosten-zeile')].map((z) => [...z.querySelectorAll('.fixkosten-mitte > span, .fixkosten-betraege > span')].map(text).join(' | '));
    expect(zeilen).toEqual([
      'Energie AG | 89,00 € monatlich, nächste am 05.12. | 89,00 € | 1.068,00 € im Jahr',
      'Kfz-Versicherung | 486,00 € halbjährlich, nächste am 01.04., nur Peter | 81,00 € | 972,00 € im Jahr',
    ]);
    expect(text(c)).not.toContain('Alter Vertrag');
    expect(HEUTE).toBe('2026-12-01');
  });

  it('leer: Satz und Weg zu „Wiederkehrende Ausgaben“', async () => {
    await mitVorlagen([]);
    render(<FixkostenSeite params={{}} />);
    expect(text(document.body)).toContain('Trage unter „Wiederkehrende Ausgaben“ ein, was regelmäßig gleich hoch ist.');
    fireEvent.click(screen.getByRole('button', { name: 'Wiederkehrende Ausgaben' }));
    expect(location.hash).toBe('#/mehr/wiederkehrend');
  });
});

describe('Ansicht „Fixkosten“ in der Auswertung', () => {
  it('lädt ihren Bündelteil nach und zeigt dieselben Zahlen', async () => {
    const q = await mitVorlagen(VORLAGEN);
    const a = fixkosten.auswertungAnsichten![0]!;
    expect(a).toMatchObject({ id: 'fixkosten', name: 'Fixkosten' });
    const Ansicht = a.ansicht;
    const props = {
      eintraege: q.bestand.eintraege,
      bestand: { ...q.bestand, namen: NAMEN },
      filter: {} as never,
      heute: HEUTE,
      setzeFilter: () => {},
      setzeZeitraum: () => {},
      oeffneEintrag: () => {},
    };
    const c = render(<Ansicht {...props} />).container;
    await waitFor(() => expect(c.querySelector('.fixkosten-summen')).not.toBeNull(), { timeout: 5000 });
    expect([...c.querySelectorAll('.fixkosten-summe')].map((p) => [...p.children].map(text).join(' '))).toEqual(['170,00 € im Monat', '2.040,00 € im Jahr']);
  });
});
