/**
 * U22 Auswertung Ansichten (Teil 4, 4.5): Kategorien gestapelt und als Tabelle mit denselben Zahlen,
 * Einzelkategorie, Verlauf, Händler, Liste mit Summe; jede Zahl = `erwartet.json` für FA und FB.
 * Jede Grafik hat ihre Tabelle.
 */
import { leererFilter } from '@haushalt/shared/filter';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import type { VerlaufSchritt } from '@haushalt/shared/statistik';
import { afterEach, describe, expect, it } from 'vitest';
import { ANSICHTEN } from '../../../../src/seiten/auswertung/ansichten';
import { Haendler } from '../../../../src/seiten/auswertung/ansichten/Haendler';
import { Kategorien } from '../../../../src/seiten/auswertung/ansichten/Kategorien';
import { Liste } from '../../../../src/seiten/auswertung/ansichten/Liste';
import { Ueberblick, unterschiedSatz } from '../../../../src/seiten/auswertung/ansichten/Ueberblick';
import { Verlauf } from '../../../../src/seiten/auswertung/ansichten/Verlauf';
import { EINTRAEGE, ERWARTET, b, d, kategorieName, langname, props, testFilter, text, zahlungsartName, zeilen, type Kuerzel } from './hilfen';

afterEach(cleanup);

/** Figur mit diesem Titel. */
function figur(titel: string): HTMLElement {
  const kopf = [...document.querySelectorAll('figcaption .diagramm-titel')].find((e) => text(e) === titel);
  if (!kopf) throw new Error(`Keine Grafik „${titel}“`);
  return kopf.closest('figure') as HTMLElement;
}

/** Schaltet die Grafik auf „Als Tabelle“ (falls noch nicht) und liefert die Tabelle. */
function alsTabelle(titel: string): HTMLElement {
  const knopf = within(figur(titel)).queryByRole('button', { name: 'Als Tabelle' });
  if (knopf) fireEvent.click(knopf);
  return within(figur(titel)).getByRole('table', { name: titel });
}

function chip(gruppe: string, name: string) {
  fireEvent.click(within(screen.getByRole('group', { name: gruppe })).getByRole('button', { name }));
}

const BEIDE: Kuerzel[] = ['FA', 'FB'];

describe('Liste der Ansichten', () => {
  it('fünf Ansichten in der Reihenfolge der Chips, jede mit Komponente', () => {
    expect(ANSICHTEN.map((a) => [a.id, a.titel])).toEqual([
      ['ueberblick', 'Überblick'],
      ['kategorien', 'Kategorien'],
      ['verlauf', 'Verlauf'],
      ['haendler', 'Händler'],
      ['liste', 'Liste'],
    ]);
    for (const a of ANSICHTEN) expect(typeof a.Komponente).toBe('function');
  });

  it('jede Ansicht zeigt bei leerem Ergebnis den Satz und „Filter zurücksetzen“', () => {
    const filter = { ...testFilter('FA'), haendler: ['Gibt es nicht'] };
    for (const a of ANSICHTEN) {
      const p = props(filter);
      render(<a.Komponente {...p} />);
      expect(screen.getByText('Zu diesem Zeitraum und Filter gibt es keine Einträge.')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Filter zurücksetzen' }));
      expect(p.setzeFilter).toHaveBeenCalledWith(leererFilter(filter.zeitraum));
      cleanup();
    }
  });

  it('ohne Kriterium fehlt „Filter zurücksetzen“', () => {
    render(<Liste {...props(leererFilter({ art: 'jahr', jahr: 2019 }))} />);
    expect(screen.getByText('Zu diesem Zeitraum und Filter gibt es keine Einträge.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Filter zurücksetzen' })).toBeNull();
  });
});

describe.each(BEIDE)('Überblick %s', (k) => {
  const soll = ERWARTET[k];

  it('Balken je Monat = verlauf.monat, Tabelle als Ersatz', () => {
    render(<Ueberblick {...props(testFilter(k))} />);
    const t = alsTabelle('Ausgaben je Monat');
    expect(zeilen(t)).toEqual(soll.verlauf.monat.map((s) => [langname(s.schluessel), b(s.summe_cent)]));
  });

  it('Antippen eines Monats setzt den Zeitraum', () => {
    const p = props(testFilter(k));
    render(<Ueberblick {...p} />);
    const s = soll.verlauf.monat.at(-1)!;
    fireEvent.click(screen.getByRole('button', { name: `${langname(s.schluessel)}: ${b(s.summe_cent)}` }));
    expect(p.setzeZeitraum).toHaveBeenCalledWith({ art: 'monat', jahr: Number(s.schluessel.slice(0, 4)), monat: Number(s.schluessel.slice(5)) });
  });

  it('Ring: fünf größte Kategorien = rangliste.kategorie, Rest als „Übrige“; Antippen setzt den Filter', () => {
    const p = props(testFilter(k));
    render(<Ueberblick {...p} />);
    const top = soll.rangliste.kategorie.slice(0, 5);
    const liste = screen.getByRole('list', { name: 'Ausgaben nach Kategorie' });
    fireEvent.click(within(liste).getByText(kategorieName(top[0]!.gruppe)).closest('button')!);
    expect(p.setzeFilter).toHaveBeenCalledWith({ ...testFilter(k), kategorien: [top[0]!.gruppe] });
    const t = alsTabelle('Ausgaben nach Kategorie');
    expect(zeilen(t)).toEqual(top.map((z) => [kategorieName(z.gruppe), b(z.summe_cent)]));
    const rest = soll.kennzahlen.summe_cent - top.reduce((s, z) => s + z.summe_cent, 0);
    expect(zeilen(t, 'tfoot')).toEqual([...(rest > 0 ? [['Übrige', b(rest)]] : []), ['Summe', b(soll.kennzahlen.summe_cent)]]);
  });

  it('Wer hat bezahlt, wer trägt es = nachPerson', () => {
    render(<Ueberblick {...props(testFilter(k))} />);
    expect(screen.getAllByRole('img', { name: `Max ${b(soll.nachPerson.bezahlt.a)}, Anna ${b(soll.nachPerson.bezahlt.b)}` })).toHaveLength(1);
    expect(screen.getAllByRole('img', { name: `Max ${b(soll.nachPerson.getragen.a)}, Anna ${b(soll.nachPerson.getragen.b)}` })).toHaveLength(1);
    expect(zeilen(alsTabelle('Bezahlt und Anteil'))).toEqual([
      ['Max', b(soll.nachPerson.bezahlt.a), b(soll.nachPerson.getragen.a)],
      ['Anna', b(soll.nachPerson.bezahlt.b), b(soll.nachPerson.getragen.b)],
    ]);
  });

  it('Satz zum Unterschied zwischen bezahlt und Anteil', () => {
    const n = { A: 'Max', B: 'Anna' };
    expect(unterschiedSatz(0, n)).toMatch(/^Beide haben genau ihren Anteil bezahlt/);
    expect(unterschiedSatz(1250, n)).toMatch(/^Max hat 12,50\s€ mehr bezahlt, als der eigene Anteil ausmacht\. So viel bekommt Max für diese Einträge von Anna zurück/);
    expect(unterschiedSatz(-1250, n)).toMatch(/^Anna hat 12,50\s€ mehr bezahlt/);
  });

  it('Bezahlt mit = rangliste.zahlungsart; Antippen setzt den Filter', () => {
    const p = props(testFilter(k));
    render(<Ueberblick {...p} />);
    const erste = soll.rangliste.zahlungsart[0]!;
    fireEvent.click(within(screen.getByRole('list', { name: 'Bezahlt mit' })).getByText(zahlungsartName(erste.gruppe)).closest('button')!);
    expect(p.setzeFilter).toHaveBeenCalledWith({ ...testFilter(k), zahlungsarten: [erste.gruppe] });
    expect(zeilen(alsTabelle('Bezahlt mit'))).toEqual(soll.rangliste.zahlungsart.map((z) => [zahlungsartName(z.gruppe), b(z.summe_cent)]));
  });
});

describe('Überblick bei einem Monat', () => {
  it('zeigt die letzten 6 Monate, der gewählte ist hervorgehoben', () => {
    render(<Ueberblick {...props({ ...testFilter('FA'), zeitraum: { art: 'monat', jahr: 2026, monat: 11 } })} />);
    const grafik = screen.getByRole('group', { name: 'Ausgaben je Monat' });
    const balken = within(grafik).getAllByRole('button');
    expect(balken.map((x) => x.getAttribute('aria-label')!.split(':')[0])).toEqual([
      'Juni 2026',
      'Juli 2026',
      'August 2026',
      'September 2026',
      'Oktober 2026',
      'November 2026',
    ]);
    const nov = ERWARTET.FA.verlauf.monat.find((s) => s.schluessel === '2026-11')!;
    expect(balken[5]!.getAttribute('aria-label')).toBe(`November 2026: ${b(nov.summe_cent)}`);
    expect(balken[5]!.getAttribute('aria-pressed')).toBe('true');
  });
});

describe('Kategorien FA (Jahr 2026)', () => {
  const soll = ERWARTET.FA;
  const name = (id: string) => (id === 'uebrige' ? 'Übrige' : kategorieName(id));

  function erwarteteZeilen(t: typeof soll.kreuztabelle.quartal_kategorie) {
    const gruppen = [
      ...t.zeilen.map((z) => [name(z.gruppe), ...z.werte_cent.map(b), b(z.summe_cent)]),
      ...(t.uebrige ? [['Übrige', ...t.uebrige.werte_cent.map(b), b(t.uebrige.summe_cent)]] : []),
    ];
    const summe = [['Summe', ...t.spalten.map((s) => b(s.summe_cent)), b(t.summe_cent)]];
    return { gruppen, summe };
  }

  it('gestapelt je Quartal: Legende und Ersatztabelle = kreuztabelle Quartal × Kategorie', () => {
    render(<Kategorien {...props(testFilter('FA'))} />);
    const t = soll.kreuztabelle.quartal_kategorie;
    const legende = screen.getByRole('list', { name: 'Legende' });
    expect(within(legende).getAllByRole('button').map((x) => x.getAttribute('aria-label'))).toEqual(
      erwarteteZeilen(t).gruppen.map((z) => `${z[0]}: ${z.at(-1)}`),
    );
    const tabelle = alsTabelle('Kategorien je Quartal');
    expect(zeilen(tabelle)).toEqual(erwarteteZeilen(t).gruppen);
    expect(zeilen(tabelle, 'tfoot')).toEqual(erwarteteZeilen(t).summe);
  });

  it('als Tabelle: dieselben Zahlen, auch je Monat', () => {
    render(<Kategorien {...props(testFilter('FA'))} />);
    chip('Darstellung', 'Tabelle');
    let t = screen.getByRole('table', { name: 'Kategorien je Quartal' });
    expect(zeilen(t)).toEqual(erwarteteZeilen(soll.kreuztabelle.quartal_kategorie).gruppen);
    expect(zeilen(t, 'tfoot')).toEqual(erwarteteZeilen(soll.kreuztabelle.quartal_kategorie).summe);
    expect(t.closest('.ansicht-tabelle-fest')).not.toBeNull();
    chip('Einteilung', 'Monat');
    t = screen.getByRole('table', { name: 'Kategorien je Monat' });
    expect(zeilen(t)).toEqual(erwarteteZeilen(soll.kreuztabelle.monat_kategorie).gruppen);
    expect(zeilen(t, 'tfoot')).toEqual(erwarteteZeilen(soll.kreuztabelle.monat_kategorie).summe);
  });

  it('gestapelt und Tabelle zeigen dieselben Zahlen', () => {
    render(<Kategorien {...props(testFilter('FA'))} />);
    const gestapelt = zeilen(alsTabelle('Kategorien je Quartal'));
    chip('Darstellung', 'Tabelle');
    expect(zeilen(screen.getByRole('table', { name: 'Kategorien je Quartal' }))).toEqual(gestapelt);
  });
});

describe.each(BEIDE)('Kategorien %s', (k) => {
  const soll = ERWARTET[k];

  it('alle Kategorien = rangliste.kategorie mit Vergleich zur Vorperiode', () => {
    render(<Kategorien {...props(testFilter(k))} />);
    expect(zeilen(alsTabelle('Alle Kategorien'))).toEqual(
      soll.rangliste.kategorie.map((z) => [kategorieName(z.gruppe), b(z.summe_cent), d(z.vorperiode_cent === null ? null : z.summe_cent - z.vorperiode_cent)]),
    );
  });

  it('Spaltensummen = verlauf', () => {
    render(<Kategorien {...props(testFilter(k))} />);
    chip('Darstellung', 'Tabelle');
    chip('Einteilung', 'Monat');
    const t = screen.getByRole('table', { name: 'Kategorien je Monat' });
    expect(zeilen(t, 'tfoot')[0]).toEqual(['Summe', ...soll.verlauf.monat.map((s) => b(s.summe_cent)), b(soll.kennzahlen.summe_cent)]);
  });
});

describe('Kategorien FB (3. Quartal, Lebensmittel)', () => {
  it('Einteilung je Monat; eine Kategorie, Werte = verlauf.monat', () => {
    render(<Kategorien {...props(testFilter('FB'))} />);
    const t = alsTabelle('Kategorien je Monat');
    expect(zeilen(t)).toEqual([['Lebensmittel', ...ERWARTET.FB.verlauf.monat.map((s) => b(s.summe_cent)), b(ERWARTET.FB.kennzahlen.summe_cent)]]);
  });
});

describe('Einzelkategorie', () => {
  it('FB: 12 Monate bis September 2026; Juli bis September = verlauf.monat samt Vorjahr; Zurück', () => {
    render(<Kategorien {...props(testFilter('FB'))} />);
    fireEvent.click(within(screen.getByRole('list', { name: 'Alle Kategorien' })).getByText('Lebensmittel').closest('button')!);
    expect(screen.getByRole('heading', { name: 'Lebensmittel' })).toBeTruthy();
    expect(screen.getByText('12 Monate, Oktober 2025 bis September 2026')).toBeTruthy();
    const t = alsTabelle('Lebensmittel je Monat');
    const z = zeilen(t);
    expect(z).toHaveLength(12);
    expect(z[0]![0]).toBe('Oktober 2025');
    expect(z.slice(-3).map((r) => r.slice(0, 3))).toEqual(
      ERWARTET.FB.verlauf.monat.map((s) => [langname(s.schluessel), b(s.summe_cent), s.vorjahr_summe_cent === null ? '–' : b(s.vorjahr_summe_cent)]),
    );
    // Mittel aus 3 Monaten im September = gleitend aus erwartet.json
    expect(z.at(-1)![3]).toBe(b(ERWARTET.FB.verlauf.monat.at(-1)!.gleitend_cent!));
    // Größte Händler im gewählten Zeitraum = rangliste.haendler
    expect(zeilen(alsTabelle('Größte Händler'))).toEqual(ERWARTET.FB.rangliste.haendler.slice(0, 5).map((h) => [h.gruppe, b(h.summe_cent)]));
    // Einträge ansehen: der gewählte Zeitraum
    fireEvent.click(screen.getByRole('button', { name: `Einträge ansehen (${ERWARTET.FB.kennzahlen.anzahl})` }));
    expect(text(document.querySelector('.ansicht-liste-kopf'))).toBe(`${ERWARTET.FB.kennzahlen.anzahl} Einträge${b(ERWARTET.FB.kennzahlen.summe_cent)}`);
    fireEvent.click(screen.getByRole('button', { name: 'Zurück zu Kategorien' }));
    expect(screen.getByRole('list', { name: 'Alle Kategorien' })).toBeTruthy();
  });

  it('Antippen eines Monats zeigt Summe, Vorjahr und die Einträge dieses Monats', () => {
    render(<Kategorien {...props(testFilter('FB'))} />);
    fireEvent.click(within(screen.getByRole('list', { name: 'Alle Kategorien' })).getByText('Lebensmittel').closest('button')!);
    const aug = ERWARTET.FB.verlauf.monat[1]!;
    fireEvent.click(screen.getByRole('button', { name: `August 2026: ${b(aug.summe_cent)}` }));
    expect(text(document.querySelector('.ansicht-auswahl-kopf'))).toBe(`August 2026: ${b(aug.summe_cent)}`);
    const diff = aug.summe_cent - aug.vorjahr_summe_cent!;
    expect(text(document.querySelector('.ansicht-auswahl .vergleich'))).toBe(`${b(Math.abs(diff))} ${diff > 0 ? 'mehr' : 'weniger'} als im August 2025`);
    fireEvent.click(screen.getByRole('button', { name: `Einträge ansehen (${aug.anzahl})` }));
    expect(document.querySelectorAll('.ansicht-liste .zeile')).toHaveLength(aug.anzahl);
  });

  it('FA: Legende des Stapels öffnet die Kategorie', () => {
    render(<Kategorien {...props(testFilter('FA'))} />);
    const erste = ERWARTET.FA.kreuztabelle.quartal_kategorie.zeilen[0]!;
    fireEvent.click(within(screen.getByRole('list', { name: 'Legende' })).getByRole('button', { name: `${kategorieName(erste.gruppe)}: ${b(erste.summe_cent)}` }));
    expect(screen.getByRole('heading', { name: kategorieName(erste.gruppe) })).toBeTruthy();
  });
});

describe.each(BEIDE)('Verlauf %s', (k) => {
  const soll = ERWARTET[k];
  const erwartet = (liste: readonly VerlaufSchritt[]) =>
    liste.map((s) => [
      langname(s.schluessel),
      b(s.summe_cent),
      s.vorjahr_summe_cent === null ? '–' : b(s.vorjahr_summe_cent),
      d(s.vorjahr_summe_cent === null ? null : s.summe_cent - s.vorjahr_summe_cent),
      b(s.anteil_a_cent),
      b(s.anteil_b_cent),
    ]);

  it('Tabelle je Monat und je Quartal = verlauf', () => {
    render(<Verlauf {...props(testFilter(k))} />);
    expect(zeilen(screen.getByRole('table', { name: 'Zahlen je Monat' }))).toEqual(erwartet(soll.verlauf.monat));
    chip('Einteilung', 'Quartale');
    expect(zeilen(screen.getByRole('table', { name: 'Zahlen je Quartal' }))).toEqual(erwartet(soll.verlauf.quartal));
  });

  it('Grafik mit Vorjahr und Mittel; Ersatztabelle mit denselben Zahlen', () => {
    render(<Verlauf {...props(testFilter(k))} />);
    expect(document.querySelector('.diagramm-linie[data-art="mittel"]')).not.toBeNull();
    expect(document.querySelectorAll('.diagramm-vorjahr').length).toBe(soll.verlauf.monat.filter((s) => s.vorjahr_summe_cent).length);
    expect(zeilen(alsTabelle('Ausgaben je Monat'))).toEqual(
      soll.verlauf.monat.map((s) => [
        langname(s.schluessel),
        b(s.summe_cent),
        s.vorjahr_summe_cent === null ? '–' : b(s.vorjahr_summe_cent),
        s.gleitend_cent === null ? '–' : b(s.gleitend_cent),
      ]),
    );
  });

  it('Antippen eines Balkens zeigt Summe, Vorjahr, Differenz und die Einträge', () => {
    const p = props(testFilter(k));
    render(<Verlauf {...p} />);
    const s = soll.verlauf.monat.find((x) => x.anzahl > 0)!;
    fireEvent.click(screen.getByRole('button', { name: `${langname(s.schluessel)}: ${b(s.summe_cent)}` }));
    expect(text(document.querySelector('.ansicht-auswahl-kopf'))).toBe(`${langname(s.schluessel)}: ${b(s.summe_cent)}`);
    fireEvent.click(screen.getByRole('button', { name: `Einträge ansehen (${s.anzahl})` }));
    const zeilenEl = document.querySelectorAll('.ansicht-liste .zeile');
    expect(zeilenEl).toHaveLength(s.anzahl);
    fireEvent.click(zeilenEl[0]!.querySelector('button')!);
    expect(p.oeffneEintrag).toHaveBeenCalledTimes(1);
  });
});

describe.each(BEIDE)('Händler %s', (k) => {
  const soll = ERWARTET[k];
  type Zeile = (typeof soll.rangliste.haendler)[number];
  const zeile = (name: string, z: Zeile) => [
    name,
    b(z.summe_cent),
    String(z.anzahl),
    b(z.durchschnitt_je_eintrag_cent),
    d(z.vorperiode_cent === null ? null : z.summe_cent - z.vorperiode_cent),
  ];

  it('Händler: erst 10, dann alle; Zahlen = rangliste.haendler', () => {
    render(<Haendler {...props(testFilter(k))} />);
    const alle = soll.rangliste.haendler;
    if (alle.length > 10) {
      fireEvent.click(screen.getByRole('button', { name: `Weitere zeigen (${alle.length - 10})` }));
    } else {
      expect(screen.queryByRole('button', { name: /Weitere zeigen/ })).toBeNull();
    }
    expect(zeilen(alsTabelle('Händler nach Ausgaben'))).toEqual(alle.map((z) => zeile(z.gruppe === '' ? 'Ohne Händler' : z.gruppe, z)));
  });

  it('die ersten 10 Zeilen der Grafik', () => {
    render(<Haendler {...props(testFilter(k))} />);
    const liste = screen.getByRole('list', { name: 'Händler nach Ausgaben' });
    expect(within(liste).getAllByRole('listitem')).toHaveLength(Math.min(10, soll.rangliste.haendler.length));
    const erste = soll.rangliste.haendler[0]!;
    expect(text(within(liste).getAllByRole('listitem')[0])).toContain(`${erste.anzahl} Einkäufe, im Schnitt ${b(erste.durchschnitt_je_eintrag_cent)}`);
  });

  it('Bezahlt mit und Anlass', () => {
    render(<Haendler {...props(testFilter(k))} />);
    chip('Gruppieren nach', 'Bezahlt mit');
    expect(zeilen(alsTabelle('Bezahlt mit'))).toEqual(soll.rangliste.zahlungsart.map((z) => zeile(zahlungsartName(z.gruppe), z)));
    chip('Gruppieren nach', 'Anlass');
    expect(zeilen(alsTabelle('Anlässe nach Ausgaben'))).toEqual(soll.rangliste.anlass.map((z) => zeile(z.gruppe === '' ? 'Ohne Anlass' : z.gruppe, z)));
  });

  it('Antippen setzt den Filter und zeigt den Verlauf; Zurück stellt den Filter wieder her', () => {
    const p = props(testFilter(k));
    render(<Haendler {...p} />);
    fireEvent.click(within(screen.getByRole('list', { name: 'Händler nach Ausgaben' })).getByText('Billa').closest('button')!);
    expect(p.setzeFilter).toHaveBeenLastCalledWith({ ...testFilter(k), haendler: ['Billa'] });
    expect(screen.getByRole('heading', { name: 'Billa' })).toBeTruthy();
    const billa = soll.rangliste.haendler.find((z) => z.gruppe === 'Billa')!;
    expect(screen.getByRole('button', { name: `Einträge ansehen (${billa.anzahl})` })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Zurück zu Händler' }));
    expect(p.setzeFilter).toHaveBeenLastCalledWith(testFilter(k));
    expect(screen.getByRole('list', { name: 'Händler nach Ausgaben' })).toBeTruthy();
  });
});

describe.each(BEIDE)('Liste %s', (k) => {
  const soll = ERWARTET[k];

  it('Kopfzeile mit Zahl und Summe, genau die gefilterten Einträge, jüngste zuerst', () => {
    render(<Liste {...props(testFilter(k))} />);
    expect(text(document.querySelector('.ansicht-liste-kopf'))).toBe(`${soll.kennzahlen.anzahl} Einträge${b(soll.kennzahlen.summe_cent)}`);
    const zeilenEl = document.querySelectorAll('.ansicht-liste .zeile');
    expect(zeilenEl).toHaveLength(soll.ids.length);
    const daten = [...document.querySelectorAll('.ansicht-monat')].map((m) => m.getAttribute('aria-label'));
    expect(daten).toEqual(
      soll.verlauf.monat
        .filter((s) => s.anzahl > 0)
        .map((s) => langname(s.schluessel))
        .reverse(),
    );
  });

  it('Monatssummen = verlauf.monat', () => {
    render(<Liste {...props(testFilter(k))} />);
    const summen = [...document.querySelectorAll('.ansicht-monat-kopf')].map((h) => text(h));
    expect(summen).toEqual(
      soll.verlauf.monat
        .filter((s) => s.anzahl > 0)
        .reverse()
        .map((s) => `${langname(s.schluessel)}${b(s.summe_cent)}`),
    );
  });

  it('Antippen öffnet den Eintrag', () => {
    const p = props(testFilter(k));
    render(<Liste {...p} />);
    const ids = new Set(soll.ids);
    const juengster = EINTRAEGE.filter((e) => ids.has(e.id)).sort((x, y) => (x.datum === y.datum ? (x.erfasst_am < y.erfasst_am ? 1 : -1) : x.datum < y.datum ? 1 : -1))[0]!;
    fireEvent.click(document.querySelector('.ansicht-liste .zeile button')!);
    expect(p.oeffneEintrag).toHaveBeenCalledWith(juengster.id);
  });
});
