import { EINSTELLUNGEN_STANDARD } from '@haushalt/shared/typen';
import { describe, expect, it } from 'vitest';
import type { Erweiterung } from '../src/erweiterungen/index';
import { GRUND_ROUTEN, alleRouten, hashFuer, passe, pfadAusHash } from '../src/router';

describe('pfadAusHash', () => {
  it.each([
    ['', '/'],
    ['#', '/'],
    ['#/', '/'],
    ['#/eintraege', '/eintraege'],
    ['#/eintrag/abc?x=1', '/eintrag/abc'],
    ['#/mehr/', '/mehr'],
    ['#eintraege', '/eintraege'],
  ])('%j → %j', (hash, pfad) => {
    expect(pfadAusHash(hash)).toBe(pfad);
  });
});

describe('passe', () => {
  it('findet feste Pfade und liest Parameter', () => {
    expect(passe('/', GRUND_ROUTEN)?.route.pfad).toBe('/');
    const treffer = passe('/eintrag/a%20b', GRUND_ROUTEN);
    expect(treffer?.route.pfad).toBe('/eintrag/:id');
    expect(treffer?.params).toEqual({ id: 'a b' });
  });

  it('liefert null für unbekannte Pfade und zu lange Pfade', () => {
    expect(passe('/gibtsnicht', GRUND_ROUTEN)).toBeNull();
    expect(passe('/eintrag/1/2', GRUND_ROUTEN)).toBeNull();
  });
});

describe('Routentabelle', () => {
  it('enthält alle Bildschirme des Grundumfangs, auch #/hilfe', () => {
    const pfade = GRUND_ROUTEN.map((r) => r.pfad);
    for (const p of ['/', '/anmelden', '/eintraege', '/erfassen', '/eintrag/:id', '/pruefen', '/abrechnung', '/abrechnung/:id', '/auswertung', '/export', '/mehr', '/mehr/:unterseite', '/hilfe', '/hilfe/:thema', '/galerie']) {
      expect(pfade).toContain(p);
    }
  });

  it('hat keine doppelten Pfade', () => {
    const pfade = GRUND_ROUTEN.map((r) => r.pfad);
    expect(new Set(pfade).size).toBe(pfade.length);
  });

  it('jede Seite lässt sich laden', async () => {
    // Gleichzeitig laden: Das Umwandeln der Quelltexte überlappt sich.
    const seiten = await Promise.all(GRUND_ROUTEN.map((r) => r.seite()));
    for (const s of seiten) expect(typeof s).toBe('function');
    // Lädt alle Seiten samt Galerie kalt (ohne Zwischenspeicher). Allein etwa 4 s; unter voller Testlast
    // (alle Arbeiter gleichzeitig) dauerte es bis zu 30 s, deshalb eine großzügige Grenze.
  }, 120_000);
});

describe('alleRouten', () => {
  const seite = async () => () => null;
  const probe: Erweiterung = {
    id: 'rueckblick',
    aktiv: (e) => e.funktion_rueckblick === 'an',
    routen: [{ pfad: '/rueckblick/:monat', seite }],
  };

  it('nimmt Routen aktiver Erweiterungen auf, inaktiver nicht', () => {
    const an = alleRouten([probe], { ...EINSTELLUNGEN_STANDARD }, { entwicklung: true });
    expect(passe('/rueckblick/2026-11', an)?.params).toEqual({ monat: '2026-11' });
    const aus = alleRouten([probe], { ...EINSTELLUNGEN_STANDARD, funktion_rueckblick: 'aus' }, { entwicklung: true });
    expect(passe('/rueckblick/2026-11', aus)).toBeNull();
  });

  it('zeigt die Galerie nur im Entwicklungsmodus', () => {
    expect(passe('/galerie', alleRouten([], { ...EINSTELLUNGEN_STANDARD }, { entwicklung: true }))).not.toBeNull();
    expect(passe('/galerie', alleRouten([], { ...EINSTELLUNGEN_STANDARD }, { entwicklung: false }))).toBeNull();
  });
});

describe('hashFuer', () => {
  it('setzt Parameter kodiert ein', () => {
    expect(hashFuer('/rueckblick/:monat', { monat: '2026-11' })).toBe('#/rueckblick/2026-11');
    expect(hashFuer('/eintrag/:id', { id: 'a b' })).toBe('#/eintrag/a%20b');
    expect(hashFuer('/')).toBe('#/');
  });

  it('wirft bei fehlendem Parameter', () => {
    expect(() => hashFuer('/eintrag/:id', {})).toThrow();
  });
});
