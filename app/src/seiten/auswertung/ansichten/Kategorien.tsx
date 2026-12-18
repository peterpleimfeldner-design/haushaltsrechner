/**
 * Ansicht „Kategorien“ (Teil 3, B6): Kategorien je Monat, Quartal oder Jahr aus `kreuztabelle`,
 * gestapelt, als Ring oder als Tabelle (fünf größte und „Übrige“, je Kategorie eine feste Farbe), darunter alle Kategorien mit Vergleich zur
 * Vorperiode. Antippen einer Kategorie öffnet die Einzelkategorie im Zeitverlauf. Welle 3, Agent 3F.
 */
import { monateIm, type Schritt } from '@haushalt/shared/filter';
import { zeigeBetrag } from '@haushalt/shared/geld';
import { kreuztabelle, rangliste, type Kreuztabelle } from '@haushalt/shared/statistik';
import { useMemo, useState } from 'preact/hooks';
import { Auswahl } from '../../../ui/Auswahl';
import { FARBE_UEBRIGE, kategorieFarben } from '../../../ui/kategorieFarben';
import { Ringdiagramm, type RingTeil } from '../../../ui/Ringdiagramm';
import { Stapeldiagramm, UEBRIGE, type StapelGruppe } from '../../../ui/Stapeldiagramm';
import type { AnsichtProps } from '../vertrag';
import { Einzelverlauf } from './Einzelverlauf';
import { Abschnitt, LeerAnsicht, RangMitTabelle, SCHRITT_EINZAHL, gruppenName, passenderSchritt, schrittName, zeitraumVon } from './gemeinsam';

type Darstellung = 'gestapelt' | 'ring' | 'tabelle';

const TITEL: Record<Schritt, string> = {
  monat: 'Kategorien je Monat',
  quartal: 'Kategorien je Quartal',
  jahr: 'Kategorien je Jahr',
};

/** Gruppen für Diagramm und Tabelle: die fünf größten, dann „Übrige“. */
export function stapelGruppen(t: Kreuztabelle, name: (id: string) => string, farbe?: (id: string) => string): StapelGruppe[] {
  const gruppen: StapelGruppe[] = t.zeilen.map((z) => ({
    schluessel: z.gruppe,
    name: name(z.gruppe),
    werte_cent: z.werte_cent,
    farbe: farbe?.(z.gruppe),
  }));
  if (t.uebrige) gruppen.push({ schluessel: UEBRIGE, name: 'Übrige', werte_cent: t.uebrige.werte_cent, farbe: farbe ? FARBE_UEBRIGE : undefined });
  return gruppen;
}

function KategorienTabelle({
  titel,
  spalten,
  gruppen,
  tabelle,
  onKategorie,
}: {
  titel: string;
  spalten: { schluessel: string; langname: string }[];
  gruppen: StapelGruppe[];
  tabelle: Kreuztabelle;
  onKategorie: (id: string) => void;
}) {
  return (
    <div class="diagramm-tabelle ansicht-tabelle-fest">
      <table class="tabelle">
        <caption>{titel}</caption>
        <thead>
          <tr>
            <th scope="col">Kategorie</th>
            {spalten.map((s) => (
              <th key={s.schluessel} scope="col">
                {s.langname}
              </th>
            ))}
            <th scope="col">Summe</th>
          </tr>
        </thead>
        <tbody>
          {gruppen.map((g) => {
            const summe = g.werte_cent.reduce((s, w) => s + w, 0);
            return (
              <tr key={g.schluessel}>
                <th scope="row">
                  {g.schluessel === UEBRIGE ? (
                    g.name
                  ) : (
                    <button type="button" class="textknopf ansicht-zellknopf" onClick={() => onKategorie(g.schluessel)}>
                      {g.name}
                    </button>
                  )}
                </th>
                {g.werte_cent.map((w, i) => (
                  <td key={spalten[i]?.schluessel ?? i}>{zeigeBetrag(w)}</td>
                ))}
                <td>{zeigeBetrag(summe)}</td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Summe</th>
            {tabelle.spalten.map((s) => (
              <td key={s.schluessel}>{zeigeBetrag(s.summe_cent)}</td>
            ))}
            <td>{zeigeBetrag(tabelle.summe_cent)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export function Kategorien(p: AnsichtProps) {
  const { eintraege, filter, heute, bestand } = p;
  const vorschlag = passenderSchritt(monateIm(zeitraumVon(p)), 6);
  const [darstellung, setzeDarstellung] = useState<Darstellung>('gestapelt');
  const [schritt, setzeSchritt] = useState<Schritt>(vorschlag);
  const [offen, setzeOffen] = useState<string | null>(null);

  const name = (id: string) => gruppenName('kategorie', id, bestand);
  const farbe = useMemo(() => kategorieFarben(bestand.kategorien), [bestand.kategorien]);
  const daten = useMemo(
    () => ({
      tabelle: kreuztabelle(eintraege, filter, heute, schritt, 'kategorie', 5),
      alle: rangliste(eintraege, filter, heute, 'kategorie'),
    }),
    [eintraege, filter, heute, schritt],
  );

  if (offen !== null) {
    return (
      <Einzelverlauf
        ansicht={p}
        titel={name(offen)}
        filter={{ ...filter, kategorien: [offen] }}
        zurueck="Zurück zu Kategorien"
        onZurueck={() => setzeOffen(null)}
        mitHaendlern
        farbe={farbe(offen)}
      />
    );
  }
  if (daten.alle.length === 0) return <LeerAnsicht filter={filter} setzeFilter={p.setzeFilter} />;

  const spalten = daten.tabelle.spalten.map((s) => ({ schluessel: s.schluessel, ...schrittName(s.schluessel) }));
  const gruppen = stapelGruppen(daten.tabelle, name, farbe);
  const ringTeile: RingTeil[] = daten.alle.slice(0, 5).map((z) => ({
    schluessel: z.gruppe,
    name: name(z.gruppe),
    betrag_cent: z.summe_cent,
    farbe: farbe(z.gruppe),
    onClick: () => setzeOffen(z.gruppe),
  }));
  const rest = daten.alle.slice(5).reduce((s, z) => s + z.summe_cent, 0);
  if (rest > 0) ringTeile.push({ schluessel: UEBRIGE, name: 'Übrige', betrag_cent: rest, farbe: FARBE_UEBRIGE, sammel: true });
  const titel = TITEL[schritt];

  return (
    <div class="ansicht" data-ansicht="kategorien">
      <div class="ansicht-schalter">
        <Auswahl
          beschriftung="Darstellung"
          optionen={[
            { wert: 'gestapelt', name: 'Gestapelt' },
            { wert: 'ring', name: 'Ring' },
            { wert: 'tabelle', name: 'Tabelle' },
          ]}
          gewaehlt={[darstellung]}
          onWahl={(w) => w[0] && setzeDarstellung(w[0] as Darstellung)}
        />
        <Auswahl
          beschriftung="Einteilung"
          optionen={(['monat', 'quartal', 'jahr'] as const).map((s) => ({ wert: s, name: SCHRITT_EINZAHL[s] }))}
          gewaehlt={[schritt]}
          onWahl={(w) => w[0] && setzeSchritt(w[0] as Schritt)}
        />
      </div>
      {darstellung === 'gestapelt' ? (
        <Stapeldiagramm
          titel={titel}
          spalten={spalten}
          gruppen={gruppen}
          onWahl={(id) => {
            if (id !== UEBRIGE) setzeOffen(id);
          }}
        />
      ) : darstellung === 'ring' ? (
        <Ringdiagramm titel="Anteile der Kategorien" spalte="Kategorie" teile={ringTeile} />
      ) : (
        <KategorienTabelle titel={titel} spalten={spalten} gruppen={gruppen} tabelle={daten.tabelle} onKategorie={setzeOffen} />
      )}
      <Abschnitt>
        <RangMitTabelle
          titel="Alle Kategorien"
          spalte="Kategorie"
          mitVergleich
          zeilen={daten.alle.map((z) => ({
            schluessel: z.gruppe,
            name: name(z.gruppe),
            betrag_cent: z.summe_cent,
            farbe: farbe(z.gruppe),
            vergleich_cent: z.vorperiode_cent === null ? null : z.summe_cent - z.vorperiode_cent,
            onClick: () => setzeOffen(z.gruppe),
          }))}
        />
      </Abschnitt>
    </div>
  );
}
