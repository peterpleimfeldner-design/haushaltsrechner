import { EINSTELLUNGEN_STANDARD } from '@haushalt/shared/typen';
import { cleanup, render, screen } from '@testing-library/preact';
import { afterEach, describe, expect, it } from 'vitest';
import { erweiterungen } from '../src/erweiterungen/index';
import { Huelle } from '../src/huelle';
import { GRUND_ROUTEN, alleRouten, passe } from '../src/router';

afterEach(() => {
  cleanup();
  location.hash = '';
});

describe('Hülle', () => {
  it('zeigt die Navigation mit fünf Punkten', () => {
    render(<Huelle erweiterungen={[]} />);
    const nav = screen.getByRole('navigation', { name: 'Hauptnavigation' });
    for (const name of ['Start', 'Einträge', 'Neuer Eintrag', 'Prüfen', 'Auswertung']) {
      expect(nav.querySelector(`[aria-label="${name}"]`)).not.toBeNull();
    }
    expect(nav.querySelector('[data-tour="plus"]')).not.toBeNull();
  });

  it('lädt die Startseite', async () => {
    render(<Huelle erweiterungen={[]} />);
    expect(await screen.findByRole('heading', { name: 'Start' }, { timeout: 10_000 })).toBeTruthy();
  });

  it('zeigt bei unbekanntem Pfad einen Hinweis statt einer leeren Seite', async () => {
    location.hash = '#/gibt-es-nicht';
    render(<Huelle erweiterungen={[]} />);
    expect(await screen.findByRole('heading', { name: 'Diese Seite gibt es nicht' }, { timeout: 10_000 })).toBeTruthy();
  });
});

describe('ZU31 Erweiterungen entfernbar', () => {
  it('mit leerer Erweiterungsliste bleiben alle Grundrouten erreichbar', () => {
    const routen = alleRouten([], { ...EINSTELLUNGEN_STANDARD }, { entwicklung: false });
    for (const r of GRUND_ROUTEN.filter((g) => !g.nurEntwicklung)) {
      const beispiel = r.pfad.replace(/:[a-z_]+/g, 'x');
      expect(passe(beispiel, routen)?.route.pfad).toBe(r.pfad);
    }
  });

  it('die Hülle läuft mit leerer Liste', async () => {
    location.hash = '#/eintraege';
    render(<Huelle erweiterungen={[]} />);
    expect(await screen.findByRole('heading', { name: 'Einträge' }, { timeout: 10_000 })).toBeTruthy();
  });

  it('jede Welle-0-Erweiterung hat eine eindeutige ID und eigene Pfade', () => {
    const ids = erweiterungen.map((e) => e.id);
    expect(new Set(ids).size).toBe(6);
    const pfade = erweiterungen.flatMap((e) => e.routen ?? []).map((r) => r.pfad);
    const grund = GRUND_ROUTEN.map((r) => r.pfad);
    expect(new Set(pfade).size).toBe(pfade.length);
    for (const p of pfade) expect(grund).not.toContain(p);
  });
});
