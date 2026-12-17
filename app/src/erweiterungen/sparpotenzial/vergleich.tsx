/**
 * Ansicht „Vergleich“ der Auswertung (Teil 3, 3.13). Welle 5, Agent 5E.
 * Monatsbalken der letzten 12 Monate mit zwei Linien: „Euer Schnitt“ (gestrichelt, eigener Durchschnitt der
 * letzten 12 vollen Monate) und, nur bei eingeschaltetem Vergleich mit Haushalten in Österreich, „Richtwert“
 * (gepunktet). Linienarten unterscheiden sich ohne Farbe; nichts wird rot gefärbt.
 *
 * „Gesamt“ vergleicht bei eingeschaltetem Vergleich nur die Kategorien, für die es einen Richtwert gibt, und
 * sagt das dazu. Kategorien ohne Richtwert zeigen keine Linie.
 */
import type { Eintrag, Richtwerte } from '@haushalt/shared/typen';
import { verbrauchImMonat } from '@haushalt/shared/zusatz/budget';
import { RICHTWERTE, richtwertVerlauf, vergleichbareKategorien } from '@haushalt/shared/zusatz/richtwerte';
import { eigenerDurchschnitt } from '@haushalt/shared/zusatz/sparpotenzial';
import { useMemo, useState } from 'preact/hooks';
import { Abschnitt, schrittName } from '../../seiten/auswertung/ansichten/gemeinsam';
import type { AnsichtProps } from '../../seiten/auswertung/vertrag';
import { Auswahl } from '../../ui/Auswahl';
import { Balkendiagramm, type DiagrammLinie } from '../../ui/Balkendiagramm';
import { kategorieName } from './text';
import './sparpotenzial.css';

const GESAMT = '*';

function plusMonate(monat: string, n: number): string {
  const i = Number(monat.slice(0, 4)) * 12 + Number(monat.slice(5, 7)) - 1 + n;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
}

/** Aufzählung „A, B und C“. */
function aufzaehlung(namen: readonly string[]): string {
  if (namen.length <= 1) return namen.join('');
  return `${namen.slice(0, -1).join(', ')} und ${namen.at(-1)}`;
}

export function Vergleich({ p, richtwerte }: { p: AnsichtProps; richtwerte: Richtwerte }) {
  const { bestand, heute } = p;
  const vergleichAn = bestand.einstellungen.richtwerte === 'an';
  const mitWerten = vergleichAn && richtwerte.werte !== null;
  const vergleichbar = mitWerten ? vergleichbareKategorien(richtwerte) : [];

  const kategorien = useMemo(() => {
    const benutzt = new Set(p.eintraege.filter((e) => !e.geloescht).map((e) => e.kategorie_id));
    return [...bestand.kategorien].filter((k) => benutzt.has(k.id)).sort((a, b) => a.reihenfolge - b.reihenfolge);
  }, [p.eintraege, bestand.kategorien]);
  const [wahl, setzeWahl] = useState(GESAMT);
  const aktiv = wahl === GESAMT || kategorien.some((k) => k.id === wahl) ? wahl : GESAMT;

  // Bei „Gesamt“ mit Richtwerten nur die vergleichbaren Kategorien.
  const basis: readonly Eintrag[] = useMemo(
    () => (aktiv === GESAMT && mitWerten ? p.eintraege.filter((e) => vergleichbar.includes(e.kategorie_id)) : p.eintraege),
    [aktiv, mitWerten, p.eintraege, vergleichbar.join()],
  );

  const letzter = heute.slice(0, 7);
  const monate = Array.from({ length: 12 }, (_, i) => plusMonate(letzter, i - 11));
  const schluessel = aktiv;
  const schnitt = eigenerDurchschnitt(basis, schluessel, heute);
  const rw = mitWerten ? richtwertVerlauf(richtwerte, schluessel, { von: `${monate[0]}-01`, bis: `${letzter}-28` }) : [];
  const hatRichtwert = rw.some((m) => m.richtwert_cent !== null);

  const linien: DiagrammLinie[] = [];
  if (schnitt) linien.push({ art: 'schnitt', name: 'Euer Schnitt', werte_cent: monate.map(() => schnitt.mittel_cent) });
  if (hatRichtwert) linien.push({ art: 'richtwert', name: 'Richtwert', werte_cent: rw.map((m) => m.richtwert_cent) });

  const name = aktiv === GESAMT ? 'Gesamt' : kategorieName(aktiv, bestand.kategorien);
  const reihe = (id: string) => bestand.kategorien.find((k) => k.id === id)?.reihenfolge ?? Number.MAX_SAFE_INTEGER;
  const namenVergleichbar = [...vergleichbar].sort((a, b) => reihe(a) - reihe(b)).map((id) => kategorieName(id, bestand.kategorien));

  return (
    <div class="ansicht vergleich-ansicht" data-ansicht="vergleich">
      <Abschnitt>
        <div class="ansicht-schalter">
          <Auswahl
            beschriftung="Kategorie wählen"
            wischen
            optionen={[{ wert: GESAMT, name: 'Gesamt' }, ...kategorien.map((k) => ({ wert: k.id, name: k.name }))]}
            gewaehlt={[aktiv]}
            onWahl={(w) => w[0] && setzeWahl(w[0])}
          />
        </div>
        <Balkendiagramm
          titel={`${name}: Ausgaben je Monat`}
          schritte={monate.map((m) => ({ schluessel: m, ...schrittName(m), wert_cent: verbrauchImMonat(basis, schluessel, m) }))}
          linien={linien}
          gewaehlt={letzter}
          onWahl={(s) => p.setzeZeitraum({ art: 'monat', jahr: Number(s.slice(0, 4)), monat: Number(s.slice(5, 7)) })}
        />
        <div class="vergleich-hinweise nebentext">
          {schnitt ? null : <p>Euer Schnitt erscheint ab 6 vollen Monaten mit Einträgen.</p>}
          {vergleichAn && !mitWerten ? <p>Die Richtwerte liegen noch nicht vor.</p> : null}
          {mitWerten && aktiv !== GESAMT && !hatRichtwert ? <p>Für {name} gibt es keinen Richtwert.</p> : null}
          {mitWerten && aktiv === GESAMT ? <p>Vergleich über {aufzaehlung(namenVergleichbar)}.</p> : null}
          {hatRichtwert ? (
            <p>
              Richtwert: {richtwerte.quelle} {richtwerte.erhebung}, auf heutige Preise umgerechnet ({richtwerte.haushalt}).
            </p>
          ) : null}
        </div>
      </Abschnitt>
    </div>
  );
}

/** Die Ansicht, wie sie die Auswertung bekommt: mit der Tabelle der App. */
export function VergleichAnsicht(p: AnsichtProps) {
  return <Vergleich p={p} richtwerte={RICHTWERTE} />;
}

export default VergleichAnsicht;
