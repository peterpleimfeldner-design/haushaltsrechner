/** Je Baustein: Name, Zustände, Tastatur (Teil 3, 3.6 und 3.7). */
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Auswahl } from '../../src/ui/Auswahl';
import { Band } from '../../src/ui/Band';
import { Gerippe } from '../../src/ui/Gerippe';
import { HilfeKnopf } from '../../src/ui/HilfeKnopf';
import { Hinweis } from '../../src/ui/Hinweis';
import { Knopf } from '../../src/ui/Knopf';
import { Leer } from '../../src/ui/Leer';
import { Navigation } from '../../src/ui/Navigation';
import { Scheinwerfer } from '../../src/ui/Scheinwerfer';
import { Sprechblase } from '../../src/ui/Sprechblase';
import { SYMBOLE, Symbol } from '../../src/ui/Symbol';
import { ThemaVorschau } from '../../src/ui/ThemaVorschau';
import { ZahlungsartWahl } from '../../src/ui/ZahlungsartWahl';
import { Zeile } from '../../src/ui/Zeile';
import { NAMEN, setzeBewegung, text } from './hilfen';

afterEach(() => {
  cleanup();
  setzeBewegung(null);
  vi.useRealTimers();
});

describe('Knopf', () => {
  it('Arten haupt, neben, text, gefahr', () => {
    for (const art of ['haupt', 'neben', 'text', 'gefahr'] as const) {
      render(<Knopf art={art}>Speichern {art}</Knopf>);
      expect(screen.getByRole('button', { name: `Speichern ${art}` }).dataset.art).toBe(art);
    }
  });

  it('gesperrt ist nicht klickbar', () => {
    const onClick = vi.fn();
    render(
      <Knopf gesperrt onClick={onClick}>
        Speichern
      </Knopf>,
    );
    const k = screen.getByRole('button', { name: 'Speichern' }) as HTMLButtonElement;
    expect(k.disabled).toBe(true);
    fireEvent.click(k);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('lädt: Kreis und Text bleiben, aria-busy, kein zweiter Klick', () => {
    const onClick = vi.fn();
    render(
      <Knopf zustand="laedt" onClick={onClick}>
        Speichern
      </Knopf>,
    );
    const k = screen.getByRole('button', { name: 'Speichern' });
    expect(k.getAttribute('aria-busy')).toBe('true');
    expect(k.querySelector('.knopf-kreis')).not.toBeNull();
    fireEvent.click(k);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('ist ein echter Knopf: per Tastatur erreichbar und auslösbar', () => {
    const onClick = vi.fn();
    render(<Knopf onClick={onClick}>Abrechnen</Knopf>);
    const k = screen.getByRole('button', { name: 'Abrechnen' }) as HTMLButtonElement;
    k.focus();
    expect(document.activeElement).toBe(k);
    expect(k.type).toBe('button');
    fireEvent.click(k);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('reines Symbol braucht einen Namen', () => {
    render(<Knopf art="text" symbol="schliessen" beschriftung="Schließen" />);
    expect(screen.getByRole('button', { name: 'Schließen' })).toBeTruthy();
  });
});

describe('Auswahl (Chips)', () => {
  const OPTIONEN = [
    { wert: 'lebensmittel', name: 'Lebensmittel', symbol: 'korb' },
    { wert: 'drogerie', name: 'Drogerie', symbol: 'flasche' },
    { wert: 'tanken', name: 'Tanken', symbol: 'zapfsaeule' },
  ];

  it('einzeln: Wahl ersetzt die alte, gewählt ist gedrückt', () => {
    const onWahl = vi.fn();
    render(<Auswahl beschriftung="Kategorie" optionen={OPTIONEN} gewaehlt={['drogerie']} onWahl={onWahl} />);
    expect(screen.getByRole('group', { name: 'Kategorie' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Drogerie' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Tanken' }).getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'Tanken' }));
    expect(onWahl).toHaveBeenCalledWith(['tanken']);
  });

  it('mehrfach: Wahl kommt dazu oder fällt weg', () => {
    const onWahl = vi.fn();
    render(<Auswahl beschriftung="Kategorie" mehrfach optionen={OPTIONEN} gewaehlt={['drogerie']} onWahl={onWahl} />);
    fireEvent.click(screen.getByRole('button', { name: 'Tanken' }));
    expect(onWahl).toHaveBeenLastCalledWith(['drogerie', 'tanken']);
    fireEvent.click(screen.getByRole('button', { name: 'Drogerie' }));
    expect(onWahl).toHaveBeenLastCalledWith([]);
  });

  it('Pfeiltasten, Pos1 und Ende bewegen den Fokus', () => {
    render(<Auswahl beschriftung="Kategorie" optionen={OPTIONEN} gewaehlt={[]} onWahl={() => {}} />);
    const erster = screen.getByRole('button', { name: 'Lebensmittel' });
    erster.focus();
    fireEvent.keyDown(erster, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Drogerie' }));
    fireEvent.keyDown(document.activeElement!, { key: 'End' });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Tanken' }));
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(erster);
  });

  it('Zeile zum Wischen statt Umbruch', () => {
    render(<Auswahl beschriftung="Kategorie" wischen optionen={OPTIONEN} gewaehlt={[]} onWahl={() => {}} />);
    expect(screen.getByRole('group').dataset.anordnung).toBe('wischen');
  });
});

describe('ZahlungsartWahl', () => {
  const ARTEN = [
    { id: 'bar', name: 'Bar', symbol: 'muenzen', aktiv: true },
    { id: 'konto', name: 'Konto/Karte', symbol: 'karte', aktiv: true },
    { id: 'pluxee', name: 'Pluxee-Gutschein', symbol: 'gutschein', aktiv: false },
  ];

  it('„Konto/Karte“ zuerst, abgeschaltete fehlen', () => {
    render(<ZahlungsartWahl arten={ARTEN} gewaehlt="konto" onWahl={() => {}} />);
    const gruppe = screen.getByRole('group', { name: 'Bezahlt mit' });
    const namen = Array.from(gruppe.querySelectorAll('button')).map((b) => b.textContent);
    expect(namen).toEqual(['Konto/Karte', 'Bar']);
    expect(screen.getByRole('button', { name: 'Konto/Karte' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('abgeschaltete Zahlungsart eines alten Eintrags erscheint zusätzlich und grau', () => {
    const onWahl = vi.fn();
    render(<ZahlungsartWahl arten={ARTEN} gewaehlt="pluxee" onWahl={onWahl} />);
    const alt = screen.getByRole('button', { name: 'Pluxee-Gutschein (abgeschaltet)' });
    expect(alt.dataset.abgeschaltet).toBe('ja');
    fireEvent.click(screen.getByRole('button', { name: 'Bar' }));
    expect(onWahl).toHaveBeenCalledWith('bar');
  });
});

describe('Zeile', () => {
  const basis = {
    symbol: 'korb',
    haendler: 'Billa',
    datum: 'Fr 12.12.',
    bezahlt_von_name: 'Sabine',
    betrag_cent: 2345,
    anteile: { a: 1172, b: 1173 },
    namen: NAMEN,
  };

  it('offen: Händler, Datum, Betrag, dünner Balken; Konto/Karte ohne Symbol', () => {
    render(<Zeile {...basis} status="offen" href="#/eintrag/e1" />);
    const link = screen.getByRole('link');
    expect(text(link)).toContain('Billa');
    expect(text(link)).toContain('23,45 €');
    expect(link.querySelector('[role="img"]')?.getAttribute('aria-label')?.replace(/\u00a0/g, ' ')).toBe('Peter 11,72 €, Sabine 11,73 €');
    expect(link.closest('.zeile')?.getAttribute('data-status')).toBe('offen');
    expect(link.querySelector('.zeile-zahlungsart')).toBeNull();
  });

  it('andere Zahlungsart zeigt ihr Symbol mit Namen', () => {
    render(<Zeile {...basis} status="offen" zahlungsart={{ name: 'Bar', symbol: 'muenzen' }} />);
    expect(screen.getByText('Bar')).toBeTruthy();
  });

  it('abgerechnet, wartet, Fehler haben je ein Symbol mit Namen', () => {
    const { rerender } = render(<Zeile {...basis} status="abgerechnet" />);
    expect(screen.getByRole('img', { name: 'Abgerechnet' })).toBeTruthy();
    rerender(<Zeile {...basis} status="wartet" />);
    expect(screen.getByRole('img', { name: 'Wird noch gesendet' })).toBeTruthy();
    rerender(<Zeile {...basis} status="fehler" />);
    expect(screen.getByRole('img', { name: 'Nicht gesendet' })).toBeTruthy();
  });

  it('Gutschrift zeigt Minus und den Zustand gut', () => {
    render(<Zeile {...basis} betrag_cent={-480} anteile={{ a: -240, b: -240 }} status="offen" />);
    expect(text(document.querySelector('.zeile-betrag'))).toBe('−4,80 €');
    expect(document.querySelector('.zeile-betrag')!.getAttribute('data-gutschrift')).toBe('ja');
  });

  it('mit onClick ist die Zeile ein Knopf', () => {
    const onClick = vi.fn();
    render(<Zeile {...basis} status="offen" onClick={onClick} />);
    fireEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalled();
  });
});

describe('Hinweis', () => {
  it('gut, Hinweis, Fehler; in einer aria-live-Zone; Aktion „Rückgängig“', () => {
    const onAktion = vi.fn();
    render(<Hinweis art="gut" text="Gespeichert." aktion={{ text: 'Rückgängig', onClick: onAktion }} onEnde={() => {}} />);
    const zone = screen.getByRole('status');
    expect(zone.getAttribute('aria-live')).toBe('polite');
    expect(zone.dataset.art).toBe('gut');
    fireEvent.click(screen.getByRole('button', { name: 'Rückgängig' }));
    expect(onAktion).toHaveBeenCalled();
  });

  it('verschwindet nach 5 Sekunden', () => {
    vi.useFakeTimers();
    const onEnde = vi.fn();
    render(<Hinweis art="fehler" text="Das hat nicht geklappt." onEnde={onEnde} />);
    expect(screen.getByRole('status').dataset.art).toBe('fehler');
    vi.advanceTimersByTime(4900);
    expect(onEnde).not.toHaveBeenCalled();
    vi.advanceTimersByTime(200);
    expect(onEnde).toHaveBeenCalledTimes(1);
  });
});

describe('Band', () => {
  it('offline, wartet, neue Version, Vorführung mit „Beenden“', () => {
    const onBeenden = vi.fn();
    const { rerender } = render(<Band art="offline" text="Kein Netz. Deine Einträge bleiben am Handy und werden später gesendet." />);
    expect(screen.getByRole('status').dataset.art).toBe('offline');
    rerender(<Band art="wartet" text="2 Einträge werden noch gesendet." />);
    expect(screen.getByRole('status').dataset.art).toBe('wartet');
    rerender(<Band art="version" text="Eine neue Version ist da." aktion={{ text: 'Neu laden', onClick: () => {} }} />);
    expect(screen.getByRole('button', { name: 'Neu laden' })).toBeTruthy();
    rerender(
      <Band
        art="vorfuehrung"
        text="Vorführung mit erfundenen Daten. Eure echten Einträge bleiben unberührt."
        aktion={{ text: 'Beenden', onClick: onBeenden }}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Beenden' }));
    expect(onBeenden).toHaveBeenCalled();
  });
});

describe('Leer und Gerippe', () => {
  it('Leer: Symbol, ein Satz, ein Knopf', () => {
    const onClick = vi.fn();
    render(<Leer symbol="liste" satz="Noch keine Einträge." knopf={{ text: 'Ersten Eintrag erfassen', onClick }} />);
    expect(screen.getByText('Noch keine Einträge.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ersten Eintrag erfassen' }));
    expect(onClick).toHaveBeenCalled();
  });

  it('Gerippe: meldet das Laden und hat Platzhalter in Form der Inhalte', () => {
    render(<Gerippe form="zeilen" anzahl={3} />);
    const g = screen.getByRole('status', { name: 'Wird geladen' });
    expect(g.getAttribute('aria-busy')).toBe('true');
    expect(g.querySelectorAll('.gerippe-zeile')).toHaveLength(3);
  });
});

describe('Navigation', () => {
  it('fünf Punkte mit Namen, Plus mit Tour-Anker, aktiver Punkt markiert', () => {
    render(<Navigation aktiv="eintraege" />);
    const nav = screen.getByRole('navigation', { name: 'Hauptnavigation' });
    const namen = Array.from(nav.querySelectorAll('a')).map((a) => a.getAttribute('aria-label'));
    expect(namen).toEqual(['Start', 'Einträge', 'Neuer Eintrag', 'Prüfen', 'Auswertung']);
    expect(screen.getByRole('link', { name: 'Einträge' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: 'Start' }).getAttribute('aria-current')).toBeNull();
    expect(nav.querySelector('[data-tour="plus"]')?.getAttribute('href')).toBe('#/erfassen');
  });

  it('Links sind per Tastatur erreichbar', () => {
    render(<Navigation aktiv="start" />);
    const link = screen.getByRole('link', { name: 'Prüfen' });
    link.focus();
    expect(document.activeElement).toBe(link);
  });
});

describe('Sprechblase und Scheinwerfer', () => {
  it('Sprechblase: Titel, Text, bis zu zwei Knöpfe, Escape schließt', () => {
    const weiter = vi.fn();
    const onSchliessen = vi.fn();
    render(
      <Sprechblase
        titel="Der Stand"
        text="Hier siehst du, wer wem wie viel schuldet."
        lage="unten"
        knoepfe={[
          { text: 'Weiter', onClick: weiter },
          { text: 'Tour beenden', onClick: () => {} },
          { text: 'Zu viel', onClick: () => {} },
        ]}
        onSchliessen={onSchliessen}
      />,
    );
    const blase = screen.getByRole('dialog', { name: 'Der Stand' });
    expect(blase.dataset.lage).toBe('unten');
    expect(blase.querySelectorAll('button')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Weiter' }));
    expect(weiter).toHaveBeenCalled();
    fireEvent.keyDown(blase, { key: 'Escape' });
    expect(onSchliessen).toHaveBeenCalled();
  });

  it('Sprechblase „auto“: unten, wenn unter dem Ziel Platz ist, sonst oben', () => {
    const { rerender } = render(<Sprechblase titel="T" text="x" lage="auto" ziel={{ x: 10, y: 50, breite: 100, hoehe: 40 }} knoepfe={[]} />);
    expect(screen.getByRole('dialog').dataset.lage).toBe('unten');
    rerender(<Sprechblase titel="T" text="x" lage="auto" ziel={{ x: 10, y: window.innerHeight - 60, breite: 100, hoehe: 40 }} knoepfe={[]} />);
    expect(screen.getByRole('dialog').dataset.lage).toBe('oben');
  });

  it('Scheinwerfer: Ausschnitt um das Ziel, stumm für Vorleseprogramme', () => {
    render(<Scheinwerfer ziel={{ x: 20, y: 100, breite: 200, hoehe: 60 }} />);
    const s = document.querySelector<HTMLElement>('.scheinwerfer')!;
    expect(s.getAttribute('aria-hidden')).toBe('true');
    const loch = s.querySelector<HTMLElement>('.scheinwerfer-loch')!;
    expect(loch.style.top).toBe('92px');
    expect(loch.style.width).toBe('216px');
  });
});

describe('ThemaVorschau und HilfeKnopf', () => {
  it('ThemaVorschau: zeigt Satz, Betrag und Balken in den Farben des Themes; gewählt mit Häkchen', () => {
    const onWahl = vi.fn();
    render(<ThemaVorschau thema="petrol" name="Petrol und Honig" modus="hell" gewaehlt namen={NAMEN} onWahl={onWahl} />);
    const k = screen.getByRole('button', { name: 'Petrol und Honig' });
    expect(k.getAttribute('aria-pressed')).toBe('true');
    expect(k.querySelector('[data-thema="petrol"][data-modus="hell"]')).not.toBeNull();
    expect(k.querySelector('[role="img"]')).not.toBeNull();
    fireEvent.click(k);
    expect(onWahl).toHaveBeenCalledWith('petrol');
  });

  it('HilfeKnopf: „?“ im Kreis mit Namen', () => {
    const onClick = vi.fn();
    render(<HilfeKnopf onClick={onClick} />);
    fireEvent.click(screen.getByRole('button', { name: 'Hilfe' }));
    expect(onClick).toHaveBeenCalled();
  });
});

describe('Symbol', () => {
  it('feste Liste, alle Kategorien und Zahlungsarten der Startlisten sind dabei', () => {
    for (const name of ['korb', 'flasche', 'kreuz', 'blatt', 'haus', 'blitz', 'zapfsaeule', 'besteck', 'koffer', 'geschenk', 'punkt', 'karte', 'muenzen', 'gutschein']) {
      expect(SYMBOLE).toHaveProperty(name);
    }
  });

  it('stumm ohne Beschriftung, mit Beschriftung ein Bild mit Namen; Unbekanntes wird zum Punkt', () => {
    const { rerender } = render(<Symbol name="korb" />);
    expect(document.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
    rerender(<Symbol name="korb" beschriftung="Lebensmittel" />);
    expect(screen.getByRole('img', { name: 'Lebensmittel' })).toBeTruthy();
    rerender(<Symbol name="gibt-es-nicht" />);
    expect(document.querySelector('svg')).not.toBeNull();
  });
});
