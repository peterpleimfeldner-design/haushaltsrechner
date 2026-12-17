/**
 * Ansicht „Händler“ (Teil 3, B6): Rangliste aus `rangliste`, umschaltbar auf „Bezahlt mit“ und
 * „Anlass“. Je Zeile Name, Summe, Zahl der Einkäufe, Durchschnitt je Einkauf, Vergleich zur
 * Vorperiode. Erst die 10 größten, dann „Weitere zeigen“. Antippen setzt den Filter und zeigt den
 * Verlauf wie bei der Einzelkategorie. Welle 3, Agent 3F.
 */
import { zeigeBetrag } from '@haushalt/shared/geld';
import { rangliste, type RanglistenZeile } from '@haushalt/shared/statistik';
import type { Filter } from '@haushalt/shared/typen';
import { useMemo, useState } from 'preact/hooks';
import { Auswahl } from '../../../ui/Auswahl';
import { DiagrammRahmen } from '../../../ui/DiagrammRahmen';
import { prozent } from '../../../ui/format';
import { Symbol } from '../../../ui/Symbol';
import type { AnsichtProps } from '../vertrag';
import { Einzelverlauf } from './Einzelverlauf';
import { LeerAnsicht, differenzText, filterMit, gruppenName } from './gemeinsam';

export type HaendlerArt = 'haendler' | 'zahlungsart' | 'anlass';

const ARTEN: { wert: HaendlerArt; name: string; titel: string; spalte: string }[] = [
  { wert: 'haendler', name: 'Händler', titel: 'Händler nach Ausgaben', spalte: 'Händler' },
  { wert: 'zahlungsart', name: 'Bezahlt mit', titel: 'Bezahlt mit', spalte: 'Zahlungsart' },
  { wert: 'anlass', name: 'Anlass', titel: 'Anlässe nach Ausgaben', spalte: 'Anlass' },
];

export const ERSTE_ZEILEN = 10;

function einkaeufe(n: number): string {
  return n === 1 ? '1 Einkauf' : `${n.toLocaleString('de-AT')} Einkäufe`;
}

function Vergleich({ cent }: { cent: number | null }) {
  if (cent === null) return null;
  const richtung = cent > 0 ? 'mehr' : cent < 0 ? 'weniger' : 'gleich';
  return (
    <span class="rang-vergleich" data-richtung={richtung}>
      <Symbol name={richtung} groesse={16} />
      {cent === 0 ? 'gleich viel wie davor' : `${zeigeBetrag(Math.abs(cent))} ${richtung} als davor`}
    </span>
  );
}

export function Haendler(p: AnsichtProps) {
  const { eintraege, filter, heute, bestand } = p;
  const [art, setzeArt] = useState<HaendlerArt>('haendler');
  const [alle, setzeAlle] = useState(false);
  const [offen, setzeOffen] = useState<{ schluessel: string; vorher: Filter } | null>(null);

  const zeilen = useMemo(() => rangliste(eintraege, filter, heute, art), [eintraege, filter, heute, art]);
  const info = ARTEN.find((a) => a.wert === art) ?? ARTEN[0]!;

  if (offen !== null) {
    return (
      <Einzelverlauf
        ansicht={p}
        titel={gruppenName(art, offen.schluessel, bestand)}
        filter={filterMit(filter, art, offen.schluessel)}
        zurueck={`Zurück zu ${info.name}`}
        onZurueck={() => {
          p.setzeFilter(offen.vorher);
          setzeOffen(null);
        }}
      />
    );
  }
  if (zeilen.length === 0) return <LeerAnsicht filter={filter} setzeFilter={p.setzeFilter} />;

  const sichtbar = alle ? zeilen : zeilen.slice(0, ERSTE_ZEILEN);
  const max = Math.max(1, ...sichtbar.map((z) => Math.abs(z.summe_cent)));
  const vergleich = (z: RanglistenZeile) => (z.vorperiode_cent === null ? null : z.summe_cent - z.vorperiode_cent);
  // „Ohne Händler“ und „Ohne Anlass“ lassen sich nicht als Filter setzen.
  const tippbar = (z: RanglistenZeile) => z.gruppe !== '';
  const oeffne = (z: RanglistenZeile) => {
    p.setzeFilter(filterMit(filter, art, z.gruppe));
    setzeOffen({ schluessel: z.gruppe, vorher: filter });
  };

  const grafik = (
    <ul class="rangbalken" aria-label={info.titel}>
      {sichtbar.map((z) => {
        const inhalt = (
          <>
            <span class="rang-kopf">
              <span class="rang-name">{gruppenName(art, z.gruppe, bestand)}</span>
              <span class="rang-betrag">{zeigeBetrag(z.summe_cent)}</span>
            </span>
            <span class="rang-spur" aria-hidden="true">
              <span class="rang-balken" style={{ '--anteil': prozent(Math.abs(z.summe_cent), max) }} />
            </span>
            <span class="ansicht-rang-neben">
              {einkaeufe(z.anzahl)}, im Schnitt {zeigeBetrag(z.durchschnitt_je_eintrag_cent)}
            </span>
            <Vergleich cent={vergleich(z)} />
          </>
        );
        return (
          <li key={z.gruppe} class="rang-zeile">
            {tippbar(z) ? (
              <button type="button" class="rang-flaeche" onClick={() => oeffne(z)}>
                {inhalt}
              </button>
            ) : (
              <div class="rang-flaeche">{inhalt}</div>
            )}
          </li>
        );
      })}
    </ul>
  );

  const tabelle = (
    <table class="tabelle">
      <caption>{info.titel}</caption>
      <thead>
        <tr>
          <th scope="col">{info.spalte}</th>
          <th scope="col">Summe</th>
          <th scope="col">Einkäufe</th>
          <th scope="col">Schnitt</th>
          <th scope="col">Zum Zeitraum davor</th>
        </tr>
      </thead>
      <tbody>
        {sichtbar.map((z) => (
          <tr key={z.gruppe}>
            <th scope="row">{gruppenName(art, z.gruppe, bestand)}</th>
            <td>{zeigeBetrag(z.summe_cent)}</td>
            <td>{z.anzahl.toLocaleString('de-AT')}</td>
            <td>{zeigeBetrag(z.durchschnitt_je_eintrag_cent)}</td>
            <td>{differenzText(vergleich(z))}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  return (
    <div class="ansicht" data-ansicht="haendler">
      <div class="ansicht-schalter">
        <Auswahl
          beschriftung="Gruppieren nach"
          optionen={ARTEN.map((a) => ({ wert: a.wert, name: a.name }))}
          gewaehlt={[art]}
          onWahl={(w) => {
            if (!w[0]) return;
            setzeArt(w[0] as HaendlerArt);
            setzeAlle(false);
          }}
        />
      </div>
      <DiagrammRahmen titel={info.titel} grafik={grafik} tabelle={tabelle} />
      {!alle && zeilen.length > ERSTE_ZEILEN ? (
        <button type="button" class="textknopf" onClick={() => setzeAlle(true)}>
          Weitere zeigen ({zeilen.length - ERSTE_ZEILEN})
        </button>
      ) : null}
    </div>
  );
}
