/**
 * ZU6 Budget in der Oberfläche: Hinweis je Stufe und Monat einmal, ohne Rot; Satz im Erfassen-Blatt nur beim
 * Überschreiten einer Stufe; ausgeschaltet ist nichts zu sehen; Ansicht „Budget“ sagt darüber/darunter als Wort;
 * Seite „Budgets“ speichert ab dem laufenden Monat.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { leererFilter } from '@haushalt/shared/filter';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import css from '../../../src/erweiterungen/budget/budget.css?raw';
import type { Datenquelle } from '../../../src/daten/quelle';
import { ansichtProps, budget, budgetBestand, eintrag } from './hilfe';

const speichereBudgets = vi.fn(async (..._a: unknown[]) => ({ ok: true as const, daten: { budgets: [], rev: 1 }, server_zeit: '' }));
vi.mock('../../../src/zustand/aktionen', () => ({ speichereBudgets: (...a: unknown[]) => speichereBudgets(...a), neueId: () => 'id' }));

const logik = await import('../../../src/erweiterungen/budget/logik');
const { budget: erweiterung, ladeLogik } = await import('../../../src/erweiterungen/budget/index');
const { aktiveErweiterungen } = await import('../../../src/erweiterungen/index');
const { BudgetAnsicht } = await import('../../../src/erweiterungen/budget/ansicht');
const { default: BudgetSeite, feldText, feldWert } = await import('../../../src/erweiterungen/budget/seite');
const { setzeAktiveQuelle } = await import('../../../src/zustand/index');
const { falscheQuelle, KATEGORIEN } = await import('../../seiten/mehr/hilfen');
const { leseEinstellungen } = await import('../../../src/einstellungen/index');

const DEZ = '2026-12-17';

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});
afterEach(async () => {
  cleanup();
  await setzeAktiveQuelle(null);
});

describe('ZU6 Hinweis auf der Startseite', () => {
  const mitBudget = (eintraege = [eintrag('2026-12-03', 48000)]) =>
    budgetBestand({ eintraege, budgets: [budget('lebensmittel', '2026-12', 60000)] });

  it('80 %: Satz mit Prozent und ganzen Euro, öffnet „Budgets“', () => {
    const k = logik.budgetKarte(mitBudget(), DEZ, [], () => undefined);
    expect(k).toMatchObject({ text: 'Lebensmittel: 80 % des Monatsbudgets sind verbraucht (480 von 600 €).', pfad: '/budgets' });
  });

  it('erreicht: eigener Satz', () => {
    const k = logik.budgetKarte(mitBudget([eintrag('2026-12-03', 60040)]), DEZ, [], () => undefined);
    expect(k?.text).toBe('Das Monatsbudget für Lebensmittel ist erreicht (600 von 600 €).');
  });

  it('überschritten: sagt es ruhig und ohne „erreicht“', () => {
    const k = logik.budgetKarte(mitBudget([eintrag('2026-12-03', 61240)]), DEZ, [], () => undefined);
    expect(k?.text).toBe('Monatsbudget für Lebensmittel überschritten: 612 von 600 €.');
    const viel = budgetBestand({ eintraege: [eintrag('2026-12-03', 786600)], budgets: [budget('*', '2026-12', 150000)] });
    expect(logik.budgetKarte(viel, DEZ, [], () => undefined)?.text).toBe('Gesamtbudget für diesen Monat überschritten: 7.866 von 1.500 €.');
  });

  it('unter 80 % und ohne Budget: keine Zeile', () => {
    expect(logik.budgetKarte(mitBudget([eintrag('2026-12-03', 47999)]), DEZ, [], () => undefined)).toBeNull();
    expect(logik.budgetKarte(budgetBestand({ eintraege: [eintrag('2026-12-03', 99999)], budgets: [] }), DEZ, [], () => undefined)).toBeNull();
  });

  it('je Stufe und Monat einmal: weggetippt bleibt weg, neue Stufe und neuer Monat kommen wieder', () => {
    const gemerkt: string[] = [];
    const weg = (m: string) => gemerkt.push(m);
    logik.budgetKarte(mitBudget(), DEZ, gemerkt, weg)!.weg!();
    expect(gemerkt).toEqual(['lebensmittel|2026-12|achtzig']);
    expect(logik.budgetKarte(mitBudget(), DEZ, gemerkt, weg)).toBeNull();
    expect(logik.budgetKarte(mitBudget([eintrag('2026-12-03', 60000)]), DEZ, gemerkt, weg)?.text).toContain('erreicht');
    const jaenner = budgetBestand({ eintraege: [eintrag('2027-01-03', 48000)], budgets: [budget('lebensmittel', '2026-12', 60000)] });
    expect(logik.budgetKarte(jaenner, '2027-01-05', gemerkt, weg)).not.toBeNull();
  });

  it('Gesamtbudget zuerst', () => {
    const b = budgetBestand({
      eintraege: [eintrag('2026-12-03', 48000), eintrag('2026-12-04', 104000, 'wohnen')],
      budgets: [budget('lebensmittel', '2026-12', 60000), budget('*', '2026-12', 150000)],
    });
    expect(logik.budgetKarte(b, DEZ, [], () => undefined)?.text).toBe('Gesamtbudget für diesen Monat überschritten: 1.520 von 1.500 €.');
  });

  it('das Gerät merkt sich das Wegtippen (Einstellungen am Gerät)', () => {
    const b = mitBudget();
    logik.startKarte(b, DEZ)!.weg!();
    expect(leseEinstellungen().zusatz.budget_gezeigt).toEqual(['lebensmittel|2026-12|achtzig']);
    expect(logik.startKarte(b, DEZ)).toBeNull();
  });

  it('nie rot: die Gestaltung nutzt weder Fehler- noch Warnfarbe', () => {
    expect(css).not.toMatch(/--fehler|--warnung/);
  });
});

describe('ZU6 Satz im Erfassen-Blatt', () => {
  const b = budgetBestand({
    eintraege: [eintrag('2026-12-03', 40000, 'lebensmittel', { id: 'alt' })],
    budgets: [budget('lebensmittel', '2026-12', 60000), budget('*', '2026-12', 150000)],
  });

  it('überschreitet 80 %', () => {
    expect(logik.budgetHinweis({ betrag_cent: 8000, kategorie_id: 'lebensmittel', datum: '2026-12-17' }, b, DEZ)).toBe(
      'Mit diesem Eintrag sind 80 % des Budgets für Lebensmittel verbraucht (480 von 600 €).',
    );
  });

  it('erreicht das Budget', () => {
    expect(logik.budgetHinweis({ betrag_cent: 20000, kategorie_id: 'lebensmittel' }, b, DEZ)).toBe(
      'Mit diesem Eintrag ist das Budget für Lebensmittel erreicht (600 von 600 €).',
    );
  });

  it('überschreitet das Budget', () => {
    expect(logik.budgetHinweis({ betrag_cent: 21240, kategorie_id: 'lebensmittel' }, b, DEZ)).toBe(
      'Mit diesem Eintrag ist das Budget für Lebensmittel überschritten (612 von 600 €).',
    );
  });

  it('keine neue Stufe, kein Betrag oder anderer Monat ohne Budget: kein Satz', () => {
    expect(logik.budgetHinweis({ betrag_cent: 1000, kategorie_id: 'lebensmittel' }, b, DEZ)).toBeNull();
    expect(logik.budgetHinweis({ kategorie_id: 'lebensmittel' }, b, DEZ)).toBeNull();
    expect(logik.budgetHinweis({ betrag_cent: 90000, kategorie_id: 'lebensmittel', datum: '2026-11-30' }, b, DEZ)).toBeNull();
  });

  it('Ändern zählt den alten Stand nicht doppelt', () => {
    expect(logik.budgetHinweis({ id: 'alt', betrag_cent: 44000, kategorie_id: 'lebensmittel' }, b, DEZ)).toBeNull();
    expect(logik.budgetHinweis({ id: 'alt', betrag_cent: 48000, kategorie_id: 'lebensmittel' }, b, DEZ)).toContain('80 %');
  });

  it('Gesamtbudget, wenn die Kategorie kein Budget hat', () => {
    expect(logik.budgetHinweis({ betrag_cent: 80000, kategorie_id: 'wohnen' }, b, DEZ)).toBe(
      'Mit diesem Eintrag sind 80 % des Gesamtbudgets verbraucht (1.200 von 1.500 €).',
    );
  });
});

describe('ZU6 Schalter', () => {
  it('ausgeschaltet: keine Erweiterung aktiv, also keine Zeile unter Mehr, keine Karte, keine Ansicht', () => {
    expect(aktiveErweiterungen([erweiterung], { funktion_budget: 'aus' })).toEqual([]);
    expect(aktiveErweiterungen([erweiterung], {})).toEqual([]);
  });

  it('eingeschaltet: lädt den eigenen Bündelteil, dann liefert die Andockstelle die Karte', async () => {
    expect(aktiveErweiterungen([erweiterung], { funktion_budget: 'an' })).toEqual([erweiterung]);
    await ladeLogik();
    const b = budgetBestand({ eintraege: [eintrag('2026-12-03', 48000)], budgets: [budget('lebensmittel', '2026-12', 60000)] });
    expect(erweiterung.startKarten![0]!(b, DEZ)?.text).toContain('80 %');
    expect(erweiterung.erfassenHinweis!({ betrag_cent: 20000, kategorie_id: 'lebensmittel' }, b, DEZ)).toContain('überschritten');
    expect(erweiterung.mehrEintraege).toEqual([{ text: 'Budgets', symbol: 'muenzen', pfad: '/budgets' }]);
    expect(erweiterung.auswertungAnsichten!.map((a) => a.name)).toEqual(['Budget']);
  });
});

describe('ZU6 Ansicht „Budget“', () => {
  it('Tabelle sagt je Monat „darüber“ oder „darunter“ als Wort, Rangbalken mit „Alles zusammen“ zuerst', () => {
    const b = budgetBestand();
    render(<BudgetAnsicht {...ansichtProps(b, '2026-12-01', leererFilter({ art: 'monat', jahr: 2026, monat: 11 }))} />);
    const rang = screen.getByRole('list', { name: 'Budgets im November 2026' });
    const namen = [...rang.querySelectorAll('.budget-rang-name')].map((x) => x.textContent);
    expect(namen).toEqual(['Alles zusammen', 'Lebensmittel', 'Restaurant']);
    const tabelle = screen.getByRole('table', { name: 'Je Monat über oder unter dem Budget' });
    expect(tabelle.textContent).toMatch(/darüber/);
    expect(tabelle.textContent).toMatch(/darunter/);
    // Lebensmittel im Oktober: 1.098,89 € gegen 650 € (Stufe ab Oktober).
    expect(tabelle.textContent).toContain('darüber 448,89');
    expect(screen.getByText('Budget')).toBeTruthy();
  });

  it('ohne Budget: Satz und Knopf „Budgets festlegen“', () => {
    render(<BudgetAnsicht {...ansichtProps(budgetBestand({ budgets: [] }), '2026-12-01')} />);
    expect(screen.getByRole('button', { name: 'Budgets festlegen' })).toBeTruthy();
  });
});

describe('Seite „Budgets“', () => {
  async function zeige(teil: Parameters<typeof falscheQuelle>[0]) {
    await setzeAktiveQuelle(falscheQuelle(teil) as unknown as Datenquelle);
    render(<BudgetSeite params={{}} />);
  }

  it('Alles zusammen und nur benutzte Kategorien; Änderung gilt ab dem laufenden Monat', async () => {
    await zeige({ kategorien: KATEGORIEN, eintraege: [eintrag('2026-12-03', 36220)], budgets: [] });
    expect(screen.getByText('Beträge im Monat. Eine Änderung gilt ab Dezember, frühere Monate behalten ihr Budget.')).toBeTruthy();
    expect(screen.getByLabelText('Alles zusammen')).toBeTruthy();
    expect(screen.getByLabelText('Lebensmittel')).toBeTruthy();
    expect(screen.queryByLabelText('Energie')).toBeNull();
    expect(screen.getAllByText('362,20 € in diesem Monat')).toHaveLength(2);
    const feld = screen.getByLabelText('Lebensmittel') as HTMLInputElement;
    feld.value = '450';
    fireEvent.change(feld);
    await waitFor(() => expect(speichereBudgets).toHaveBeenCalledWith([{ kategorie_id: 'lebensmittel', ab_monat: '2026-12', monat_cent: 45000 }]));
  });

  it('zeigt Verbrauch mit Prozent und den Satz zur Summe', async () => {
    await zeige({
      kategorien: KATEGORIEN,
      eintraege: [eintrag('2026-12-03', 36220)],
      budgets: [budget('*', '2026-11', 140000), budget('lebensmittel', '2026-12', 45000)],
    });
    expect((screen.getByLabelText('Alles zusammen') as HTMLInputElement).value).toBe('1.400');
    expect(screen.getByText('Dezember: 362,20 € verbraucht, 25 %')).toBeTruthy();
    expect(screen.getByText('362,20 € verbraucht, 80 %')).toBeTruthy();
    expect(screen.getByText('Die Budgets der Kategorien ergeben zusammen 450 €, das Gesamtbudget ist 1.400 €.')).toBeTruthy();
  });

  it('ungültige Eingabe: Satz am Feld, nichts gespeichert; leeres Feld = kein Budget', async () => {
    await zeige({ kategorien: KATEGORIEN, eintraege: [eintrag('2026-12-03', 100)], budgets: [budget('lebensmittel', '2026-12', 45000)] });
    const feld = screen.getByLabelText('Lebensmittel') as HTMLInputElement;
    feld.value = 'viel';
    fireEvent.change(feld);
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(speichereBudgets).not.toHaveBeenCalled();
    feld.value = '';
    fireEvent.change(feld);
    await waitFor(() => expect(speichereBudgets).toHaveBeenCalledWith([{ kategorie_id: 'lebensmittel', ab_monat: '2026-12', monat_cent: 0 }]));
  });

  it('Feldtext und Feldwert', () => {
    expect(feldText(null)).toBe('');
    expect(feldText(140000)).toBe('1.400');
    expect(feldText(45050)).toBe('450,50');
    expect(feldWert('1.400')).toBe(140000);
    expect(feldWert(' ')).toBe(0);
    expect(feldWert('-5')).toBeNull();
  });
});
