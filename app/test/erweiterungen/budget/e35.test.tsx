/**
 * E35 als Ablauf ohne Browser (Teil 4): Budget einschalten, Gesamtbudget 1.500 € und Lebensmittel 600 € setzen,
 * einen Eintrag erfassen, der 80 % überschreitet, Auswertung „Budget“ ansehen; ausschalten → nichts zu sehen,
 * wieder einschalten → die Werte sind noch da. Läuft über den echten Zustand mit der Vorführ-Quelle;
 * die Budgetlinie mit Stufe im Oktober prüft der zweite Teil mit den erzeugten Testdaten.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { leererFilter } from '@haushalt/shared/filter';
import { verbrauchImMonat } from '@haushalt/shared/zusatz/budget';
import { afterEach, describe, expect, it } from 'vitest';
import { aktiveErweiterungen, erweiterungen } from '../../../src/erweiterungen/index';
import { budget as erweiterung, ladeLogik } from '../../../src/erweiterungen/budget/index';
import { BudgetAnsicht } from '../../../src/erweiterungen/budget/ansicht';
import { bestandAusZustand } from '../../../src/seiten/erfassen/hilfen';
import { erzeugeVorfuehrQuelle } from '../../../src/vorfuehrung/index';
import { speichereBudgets, speichereEinstellungen, speichereEintrag } from '../../../src/zustand/aktionen';
import * as z from '../../../src/zustand/index';
import { ansichtProps, budgetBestand } from './hilfe';

const JETZT = new Date('2026-12-17T09:00:00Z');
const HEUTE = '2026-12-17';

const aktiv = () => aktiveErweiterungen(erweiterungen, z.gemeinsameEinstellungen.value as unknown as Record<string, string>);

afterEach(async () => {
  cleanup();
  localStorage.clear();
  await z.setzeAktiveQuelle(null);
});

describe('E35 Budget', () => {
  it('einschalten, setzen, Eintrag über 80 %, Hinweis einmal, aus- und wieder einschalten', async () => {
    await z.setzeAktiveQuelle(erzeugeVorfuehrQuelle({ jetzt: () => JETZT, lesezeit_ms: 0 }));
    // Die Vorführung zeigt Budget von Anfang an (18.12.2026); für diesen Ablauf erst ausschalten.
    expect((await speichereEinstellungen({ funktion_budget: 'aus' })).ok).toBe(true);
    expect(aktiv().map((e) => e.id)).not.toContain('budget');

    expect((await speichereEinstellungen({ funktion_budget: 'an' })).ok).toBe(true);
    expect(aktiv().map((e) => e.id)).toContain('budget');
    await ladeLogik();

    // Lebensmittel: Budget so, dass der bisherige Verbrauch unter 80 % liegt (Vorführdaten wechseln mit dem Tag).
    const bisher = verbrauchImMonat(z.eintraege.value, 'lebensmittel', '2026-12');
    const lebensmittel = Math.max(60000, Math.ceil((bisher + 1) / 0.7 / 100) * 100);
    const r = await speichereBudgets([
      { kategorie_id: '*', ab_monat: '2026-12', monat_cent: Math.max(150000, verbrauchImMonat(z.eintraege.value, '*', '2026-12') * 3) },
      { kategorie_id: 'lebensmittel', ab_monat: '2026-12', monat_cent: lebensmittel },
    ]);
    expect(r.ok).toBe(true);
    expect(z.budgets.value.filter((b) => b.ab_monat === '2026-12')).toHaveLength(2);

    // Erfassen: ein Betrag, der die 80-%-Grenze überschreitet, zeigt den Satz unter dem Betrag.
    const fehlt = Math.ceil((lebensmittel * 8) / 10) - bisher;
    const entwurf = { betrag_cent: fehlt, kategorie_id: 'lebensmittel', datum: HEUTE };
    const satz = erweiterung.erfassenHinweis!(entwurf, bestandAusZustand(), HEUTE);
    expect(satz).toMatch(/^Mit diesem Eintrag sind 8\d % des Budgets für Lebensmittel verbraucht/);
    const gespeichert = await speichereEintrag(
      {
        id: crypto.randomUUID(), datum: HEUTE, betrag_cent: fehlt, haendler: 'Billa', kategorie_id: 'lebensmittel', bezahlt_von: 'A',
        teil_art: 'V', teil_a: 1, teil_b: 1, zahlungsart_id: 'konto', anlass: '', notiz: '', beleg_datei_id: '', quelle: 'hand', kein_duplikat: false,
      },
      null,
    );
    expect(gespeichert.ok).toBe(true);

    // Startseite: genau eine Zeile, nach dem Wegtippen nicht wieder.
    const karte = () => aktiv().flatMap((e) => e.startKarten ?? []).map((k) => k(bestandAusZustand(), HEUTE)).find((k) => k?.id.startsWith('budget-'));
    const erste = karte();
    expect(erste?.text).toMatch(/^Lebensmittel: 8\d % des Monatsbudgets sind verbraucht/);
    erste!.weg!();
    expect(karte()).toBeUndefined();

    // Ausschalten: keine Erweiterung, keine Karte, kein Eintrag unter Mehr, keine Ansicht, kein Satz.
    await speichereEinstellungen({ funktion_budget: 'aus' });
    expect(aktiv().map((e) => e.id)).not.toContain('budget');
    expect(aktiv().flatMap((e) => e.mehrEintraege ?? []).map((m) => m.pfad)).not.toContain('/budgets');
    expect(aktiv().flatMap((e) => e.auswertungAnsichten ?? []).map((a) => a.id)).not.toContain('budget');

    // Wieder einschalten: Budgets sind noch da.
    await speichereEinstellungen({ funktion_budget: 'an' });
    expect(aktiv().map((e) => e.id)).toContain('budget');
    expect(z.budgets.value.find((b) => b.kategorie_id === 'lebensmittel' && b.ab_monat === '2026-12')?.monat_cent).toBe(lebensmittel);
  });

  it('Auswertung „Budget“: Budgetlinie mit Stufe im Oktober, Tabelle mit „darüber“ oder „darunter“ je Monat', async () => {
    const b = budgetBestand();
    const { container } = render(<BudgetAnsicht {...ansichtProps(b, '2026-12-01', leererFilter({ art: 'monat', jahr: 2026, monat: 11 }))} />);
    // Standardwahl im Verlauf ist „Alles zusammen“; Lebensmittel wählen.
    fireEvent.click(within(screen.getByRole('group', { name: 'Budget wählen' })).getByRole('button', { name: 'Lebensmittel' }));
    await waitFor(() => expect(screen.getByText('Lebensmittel: Ausgaben je Monat und Budget')).toBeTruthy());
    {
      const linie = container.querySelector('.diagramm-linie[data-art="budget"]');
      expect(linie).not.toBeNull();
      const tabelle = screen.getByRole('table', { name: 'Je Monat über oder unter dem Budget' });
      const zeilen = [...tabelle.querySelectorAll('tbody tr')];
      // Monate mit Budget (ab Juni 2026) tragen ein Wort, frühere einen Strich.
      for (const tr of zeilen) {
        const monat = tr.querySelector('th')!.textContent!;
        const zelle = tr.querySelectorAll('td')[1]!.textContent!;
        if (/2026/.test(monat) && !/Jänner|Februar|März|April|Mai/.test(monat)) expect(zelle).toMatch(/darüber|darunter|genau/);
        else expect(zelle).toBe('–');
      }
      // Stufe: September gegen 600 €, Oktober gegen 650 € (Lebensmittel 1.126,15 € bzw. 1.098,89 €).
      const text = tabelle.textContent!;
      expect(text).toContain('darüber 526,15');
      expect(text).toContain('darüber 448,89');
    }
  });
});
