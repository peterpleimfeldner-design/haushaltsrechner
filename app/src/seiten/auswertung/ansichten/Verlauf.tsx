/**
 * Ansicht „Verlauf“ (Teil 3, B6): Balken über die Zeit (Monate, Quartale, Jahre), dahinter das
 * Vorjahr als gestrichelter Umriss, darüber das Mittel über 3 Schritte. Darunter die Tabelle:
 * Schritt, Summe, Vorjahr, Differenz, Anteil A, Anteil B. Antippen eines Balkens zeigt Summe,
 * Vorjahr, Differenz und „Einträge ansehen“. Welle 3, Agent 3F.
 */
import { monateIm, type Schritt } from '@haushalt/shared/filter';
import { zeigeBetrag } from '@haushalt/shared/geld';
import { kreuztabelle, verlauf } from '@haushalt/shared/statistik';
import { useMemo, useState } from 'preact/hooks';
import { Auswahl } from '../../../ui/Auswahl';
import { Balkendiagramm } from '../../../ui/Balkendiagramm';
import { kategorieFarben } from '../../../ui/kategorieFarben';
import { Vergleichszeile } from '../../../ui/Vergleichszeile';
import type { AnsichtProps } from '../vertrag';
import {
  Abschnitt,
  LeerAnsicht,
  SCHRITT_MEHRZAHL,
  differenzText,
  gruppenName,
  passenderSchritt,
  saeulenLegende,
  saeulenTeile,
  schrittName,
  zeitraumVon,
} from './gemeinsam';
import { EintragsListe, gefilterteEintraege } from './Liste';

const JE: Record<Schritt, string> = { monat: 'je Monat', quartal: 'je Quartal', jahr: 'je Jahr' };

/** Schlüssel desselben Schritts ein Jahr früher. */
function vorjahresName(schluessel: string): string {
  return schrittName(`${Number(schluessel.slice(0, 4)) - 1}${schluessel.slice(4)}`).langname;
}

export function Verlauf(p: AnsichtProps) {
  const { eintraege, filter, heute, bestand } = p;
  const [schritt, setzeSchritt] = useState<Schritt>(() => passenderSchritt(monateIm(zeitraumVon(p)), 24));
  const [gewaehlt, setzeGewaehlt] = useState<string | undefined>(undefined);
  const [listeOffen, setzeListeOffen] = useState(false);

  const schritte = useMemo(() => verlauf(eintraege, filter, heute, schritt), [eintraege, filter, heute, schritt]);
  const jeKategorie = useMemo(() => kreuztabelle(eintraege, filter, heute, schritt, 'kategorie', 5), [eintraege, filter, heute, schritt]);
  const kf = useMemo(() => kategorieFarben(bestand.kategorien), [bestand.kategorien]);
  const auswahl = schritte.find((s) => s.schluessel === gewaehlt);
  const liste = useMemo(
    () => (auswahl ? gefilterteEintraege(eintraege, filter, heute, { von: auswahl.von, bis: auswahl.bis }) : []),
    [eintraege, filter, heute, auswahl?.von, auswahl?.bis],
  );

  if (schritte.every((s) => s.anzahl === 0)) return <LeerAnsicht filter={filter} setzeFilter={p.setzeFilter} />;

  const mitVorjahr = schritte.some((s) => s.vorjahr_summe_cent !== null);
  const { namen } = bestand;

  return (
    <div class="ansicht" data-ansicht="verlauf">
      <div class="ansicht-schalter">
        <Auswahl
          beschriftung="Einteilung"
          optionen={(['monat', 'quartal', 'jahr'] as const).map((s) => ({ wert: s, name: SCHRITT_MEHRZAHL[s] }))}
          gewaehlt={[schritt]}
          onWahl={(w) => {
            if (!w[0]) return;
            setzeSchritt(w[0] as Schritt);
            setzeGewaehlt(undefined);
            setzeListeOffen(false);
          }}
        />
      </div>
      <Balkendiagramm
        titel={`Ausgaben ${JE[schritt]}`}
        schritte={schritte.map((s) => ({
          schluessel: s.schluessel,
          ...schrittName(s.schluessel),
          wert_cent: s.summe_cent,
          vorjahr_cent: s.vorjahr_summe_cent,
          teile: saeulenTeile(jeKategorie, s.schluessel, kf),
        }))}
        farbLegende={saeulenLegende(jeKategorie, (id) => gruppenName('kategorie', id, bestand), kf)}
        mitVorjahr={mitVorjahr}
        linien={[{ art: 'mittel', name: `Mittel aus 3 ${SCHRITT_MEHRZAHL[schritt]}n`, werte_cent: schritte.map((s) => s.gleitend_cent) }]}
        gewaehlt={gewaehlt}
        onWahl={(s) => {
          setzeGewaehlt(s === gewaehlt ? undefined : s);
          setzeListeOffen(false);
        }}
      />
      {auswahl ? (
        <div class="ansicht-auswahl" aria-live="polite">
          <p class="ansicht-auswahl-kopf">
            {schrittName(auswahl.schluessel).langname}: <span class="ansicht-betrag">{zeigeBetrag(auswahl.summe_cent)}</span>
          </p>
          <Vergleichszeile
            veraenderung_cent={auswahl.vorjahr_summe_cent === null ? null : auswahl.summe_cent - auswahl.vorjahr_summe_cent}
            veraenderung_promille={null}
            bezug={`im ${vorjahresName(auswahl.schluessel)}`}
          />
          {auswahl.anzahl > 0 ? (
            <button type="button" class="textknopf" aria-expanded={listeOffen ? 'true' : 'false'} onClick={() => setzeListeOffen(!listeOffen)}>
              {listeOffen ? 'Einträge ausblenden' : `Einträge ansehen (${auswahl.anzahl})`}
            </button>
          ) : null}
          {listeOffen ? <EintragsListe eintraege={liste} bestand={bestand} oeffneEintrag={p.oeffneEintrag} /> : null}
        </div>
      ) : null}
      <Abschnitt>
        <div class="diagramm-tabelle ansicht-tabelle-fest">
          <table class="tabelle">
            <caption>Zahlen {JE[schritt]}</caption>
            <thead>
              <tr>
                <th scope="col">{schritt === 'monat' ? 'Monat' : schritt === 'quartal' ? 'Quartal' : 'Jahr'}</th>
                <th scope="col">Summe</th>
                <th scope="col">Vorjahr</th>
                <th scope="col">Differenz</th>
                <th scope="col">Anteil {namen.A}</th>
                <th scope="col">Anteil {namen.B}</th>
              </tr>
            </thead>
            <tbody>
              {schritte.map((s) => (
                <tr key={s.schluessel}>
                  <th scope="row">{schrittName(s.schluessel).langname}</th>
                  <td>{zeigeBetrag(s.summe_cent)}</td>
                  <td>{s.vorjahr_summe_cent === null ? '–' : zeigeBetrag(s.vorjahr_summe_cent)}</td>
                  <td>{differenzText(s.vorjahr_summe_cent === null ? null : s.summe_cent - s.vorjahr_summe_cent)}</td>
                  <td>{zeigeBetrag(s.anteil_a_cent)}</td>
                  <td>{zeigeBetrag(s.anteil_b_cent)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Abschnitt>
    </div>
  );
}
