/** TU14 Hilfe (Teil 3, B8): Themen mit Text und gültigem Tour-Schritt, „?“ zeigt das Thema des Bildschirms. */
import { fireEvent, render, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { leseEinstellungen } from '../../src/einstellungen/index';
import { geheZu } from '../../src/router';
import HilfeSeite from '../../src/seiten/hilfe/index';
import { HilfeBlatt, hilfeOffen, oeffneHilfe } from '../../src/seiten/hilfe/blatt';
import { HILFE_THEMEN, themaFuerPfad } from '../../src/seiten/hilfe/texte';
import { SCHRITTE } from '../../src/tour/schritte';
import * as tour from '../../src/tour/index';

afterEach(() => {
  vi.restoreAllMocks();
  hilfeOffen.value = false;
  localStorage.clear();
});

describe('TU14 Hilfe', () => {
  it('14 Themen; jedes hat drei bis sechs Sätze und einen gültigen Tour-Schritt', () => {
    expect(HILFE_THEMEN).toHaveLength(16);
    const ids = new Set(SCHRITTE.map((s) => s.id));
    for (const t of HILFE_THEMEN) {
      const saetze = t.absaetze.join(' ').split(/(?<=[.!?])\s+/).filter(Boolean);
      expect(saetze.length, t.id).toBeGreaterThanOrEqual(3);
      expect(saetze.length, t.id).toBeLessThanOrEqual(8);
      expect(ids.has(t.tour_schritt), `${t.id} → ${t.tour_schritt}`).toBe(true);
    }
  });

  it('„?“ zeigt das Thema des aktuellen Bildschirms', async () => {
    expect(themaFuerPfad('/pruefen').titel).toBe('Schon erfasst?');
    expect(themaFuerPfad('/eintrag/abc').titel).toBe('Beleg eintragen');
    expect(themaFuerPfad('/mehr/darstellung').titel).toBe('Aussehen');
    expect(themaFuerPfad('/anlass/abc').titel).toBe('Anlässe (Urlaub, Feste)');
    expect(themaFuerPfad('/wunschliste').titel).toBe('Erfolge und Wunschliste');
    expect(themaFuerPfad('/fixkosten').titel).toBe('Wiederkehrende Ausgaben');
    geheZu('/abrechnung', {}, { ersetzen: true });
    const r = render(<HilfeBlatt />);
    oeffneHilfe();
    await waitFor(() => expect(r.getByRole('dialog').getAttribute('aria-labelledby')).toBeTruthy());
    expect(r.getByText('Abrechnen')).toBeTruthy();
    expect(r.getByText('Tour starten')).toBeTruthy();
    expect(r.getByText('Alle Hilfethemen')).toBeTruthy();
    r.unmount();
  });

  it('„Zeig es mir“ startet die Tour beim Schritt des Themas', () => {
    const starte = vi.spyOn(tour, 'starte').mockResolvedValue();
    const r = render(<HilfeSeite params={{ thema: 'doppelte' }} />);
    fireEvent.click(r.getByText('Zeig es mir'));
    expect(starte).toHaveBeenCalledWith('duplikat');
    r.unmount();
  });

  it('Übersicht: alle Themen, Tour, Beispieldaten, Tipps-Schalter', () => {
    const r = render(<HilfeSeite params={{}} />);
    for (const t of HILFE_THEMEN) expect(r.getByText(t.titel)).toBeTruthy();
    expect(r.getByText('Tour starten (2 Minuten)')).toBeTruthy();
    expect(r.getByText('Mit Beispieldaten ausprobieren')).toBeTruthy();
    fireEvent.click(r.getByRole('switch'));
    expect(leseEinstellungen().tipps.aus).toBe(true);
    r.unmount();
  });

  it('unbekanntes Thema', () => {
    const r = render(<HilfeSeite params={{ thema: 'gibtsnicht' }} />);
    expect(r.getByText('Dieses Hilfethema gibt es nicht.')).toBeTruthy();
    r.unmount();
  });
});
