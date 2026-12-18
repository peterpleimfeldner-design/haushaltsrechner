/**
 * Ansicht „Überblick“ (Teil 3, B6): Ring der Kategorien (fünf größte und „Übrige“, je Kategorie eine
 * feste Farbe), farbig geteilte Balken je Monat, „Wer hat bezahlt“
 * und „Wer trägt es“, „Bezahlt mit“. Antippen: Monat setzt den Zeitraum, Kategorie oder Zahlungsart
 * den Filter. Welle 3, Agent 3F.
 */
import { monateIm } from '@haushalt/shared/filter';
import { zeigeBetrag } from '@haushalt/shared/geld';
import { kennzahlen, kreuztabelle, nachPerson, rangliste, verlauf, type Gruppe } from '@haushalt/shared/statistik';
import { letzterTagImMonat } from '@haushalt/shared/datum';
import type { Filter } from '@haushalt/shared/typen';
import { useMemo } from 'preact/hooks';
import { Balkendiagramm } from '../../../ui/Balkendiagramm';
import { DiagrammRahmen } from '../../../ui/DiagrammRahmen';
import { FARBE_UEBRIGE, kategorieFarben } from '../../../ui/kategorieFarben';
import { Ringdiagramm, type RingTeil } from '../../../ui/Ringdiagramm';
import { Teilungsbalken } from '../../../ui/Teilungsbalken';
import type { AnsichtProps } from '../vertrag';
import {
  Abschnitt,
  LeerAnsicht,
  RangMitTabelle,
  filterMit,
  gruppenFarbe,
  gruppenName,
  saeulenLegende,
  saeulenTeile,
  schrittName,
  zeitraumVon,
} from './gemeinsam';

/** Monate für das Balkendiagramm: die des Zeitraums; bei einem einzelnen Monat die letzten sechs bis zu ihm. */
export function monatsFilter(p: Pick<AnsichtProps, 'eintraege' | 'filter' | 'heute'>): { filter: Filter; gewaehlt?: string } {
  const z = zeitraumVon(p);
  if (monateIm(z) > 1) return { filter: p.filter };
  const jahr = Number(z.von.slice(0, 4));
  const monat = Number(z.von.slice(5, 7));
  const index = jahr * 12 + monat - 1 - 5;
  const vj = Math.floor(index / 12);
  const vm = (index % 12) + 1;
  const von = `${vj}-${String(vm).padStart(2, '0')}-01`;
  const bis = `${jahr}-${String(monat).padStart(2, '0')}-${String(letzterTagImMonat(jahr, monat)).padStart(2, '0')}`;
  return { filter: { ...p.filter, zeitraum: { art: 'bereich', von, bis } }, gewaehlt: z.von.slice(0, 7) };
}

/**
 * Erklärt den Unterschied zwischen „bezahlt“ und „Anteil“ in einem Satz.
 * `diff_a` = was A mehr bezahlt hat, als A's Anteil ausmacht (negativ: weniger).
 */
export function unterschiedSatz(diff_a: number, namen: { A: string; B: string }): string {
  if (diff_a === 0) return 'Beide haben genau ihren Anteil bezahlt. Hier gibt es nichts auszugleichen.';
  const mehr = diff_a > 0 ? namen.A : namen.B;
  const weniger = diff_a > 0 ? namen.B : namen.A;
  return `${mehr} hat ${zeigeBetrag(Math.abs(diff_a))} mehr bezahlt, als der eigene Anteil ausmacht. So viel bekommt ${mehr} für diese Einträge von ${weniger} zurück, sofern sie noch nicht abgerechnet sind.`;
}

export function Ueberblick(p: AnsichtProps) {
  const { eintraege, filter, heute, bestand } = p;
  const daten = useMemo(() => {
    const k = kennzahlen(eintraege, filter, heute);
    const mf = monatsFilter(p);
    return {
      anzahl: k.anzahl,
      summe: k.summe_cent,
      monate: verlauf(eintraege, mf.filter, heute, 'monat'),
      monatsKategorien: kreuztabelle(eintraege, mf.filter, heute, 'monat', 'kategorie', 5),
      gewaehlt: mf.gewaehlt,
      kategorien: rangliste(eintraege, filter, heute, 'kategorie', 5),
      zahlungsarten: rangliste(eintraege, filter, heute, 'zahlungsart'),
      person: nachPerson(eintraege, filter, heute),
    };
  }, [eintraege, filter, heute]);
  const kf = useMemo(() => kategorieFarben(bestand.kategorien), [bestand.kategorien]);

  if (daten.anzahl === 0) return <LeerAnsicht filter={filter} setzeFilter={p.setzeFilter} />;

  const rang = (gruppe: Gruppe, zeilen: typeof daten.kategorien) => {
    const farbe = gruppenFarbe(gruppe, bestand);
    return zeilen.map((z) => ({
      schluessel: z.gruppe,
      name: gruppenName(gruppe, z.gruppe, bestand),
      betrag_cent: z.summe_cent,
      farbe: farbe?.(z.gruppe),
      onClick: () => p.setzeFilter(filterMit(filter, gruppe, z.gruppe)),
    }));
  };

  const ringTeile: RingTeil[] = rang('kategorie', daten.kategorien).map((z) => ({ ...z, farbe: z.farbe ?? FARBE_UEBRIGE }));
  const uebrige = daten.summe - daten.kategorien.reduce((s, z) => s + z.summe_cent, 0);
  if (uebrige > 0) ringTeile.push({ schluessel: 'uebrige', name: 'Übrige', betrag_cent: uebrige, farbe: FARBE_UEBRIGE, sammel: true });
  const kname = (id: string) => gruppenName('kategorie', id, bestand);

  const { namen } = bestand;
  const { bezahlt, getragen } = daten.person;

  return (
    <div class="ansicht" data-ansicht="ueberblick">
      <Ringdiagramm titel="Ausgaben nach Kategorie" spalte="Kategorie" teile={ringTeile} mitte={daten.anzahl === 1 ? '1 Eintrag' : `${daten.anzahl} Einträge`} />
      <Abschnitt>
      <Balkendiagramm
        titel="Ausgaben je Monat"
        schritte={daten.monate.map((s) => ({
          schluessel: s.schluessel,
          ...schrittName(s.schluessel),
          wert_cent: s.summe_cent,
          teile: saeulenTeile(daten.monatsKategorien, s.schluessel, kf),
        }))}
        farbLegende={saeulenLegende(daten.monatsKategorien, kname, kf)}
        gewaehlt={daten.gewaehlt}
        onWahl={(schluessel) => {
          const [j, m] = schluessel.split('-').map(Number) as [number, number];
          p.setzeZeitraum({ art: 'monat', jahr: j, monat: m });
        }}
      />
      </Abschnitt>
      <Abschnitt>
        <DiagrammRahmen
          titel="Bezahlt und Anteil"
          grafik={
            <div class="ansicht-teilungen">
              <div>
                <h3 class="ansicht-untertitel">An der Kasse bezahlt</h3>
                <Teilungsbalken a_cent={bezahlt.a} b_cent={bezahlt.b} namen={namen} groesse="gross" />
              </div>
              <div>
                <h3 class="ansicht-untertitel">Anteil nach Aufteilung</h3>
                <Teilungsbalken a_cent={getragen.a} b_cent={getragen.b} namen={namen} groesse="gross" />
              </div>
              <p class="nebentext" data-teil="unterschied">{unterschiedSatz(bezahlt.a - getragen.a, namen)}</p>
            </div>
          }
          tabelle={
            <table class="tabelle">
              <caption>Bezahlt und Anteil</caption>
              <thead>
                <tr>
                  <th scope="col">Person</th>
                  <th scope="col">Bezahlt</th>
                  <th scope="col">Anteil</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">{namen.A}</th>
                  <td>{zeigeBetrag(bezahlt.a)}</td>
                  <td>{zeigeBetrag(getragen.a)}</td>
                </tr>
                <tr>
                  <th scope="row">{namen.B}</th>
                  <td>{zeigeBetrag(bezahlt.b)}</td>
                  <td>{zeigeBetrag(getragen.b)}</td>
                </tr>
              </tbody>
            </table>
          }
        />
      </Abschnitt>
      <Abschnitt>
        <RangMitTabelle titel="Bezahlt mit" spalte="Zahlungsart" zeilen={rang('zahlungsart', daten.zahlungsarten)} />
      </Abschnitt>
    </div>
  );
}
