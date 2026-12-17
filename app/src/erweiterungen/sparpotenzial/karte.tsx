/**
 * Karte „Sparpotenzial“ unter den Kennzahlen der Auswertung (Teil 3, 3.13). Welle 5, Agent 5E.
 * Ruhig: Fläche `--flaeche-2`, kein Warnsymbol, keine Signalfarbe. Höchstens ein Hinweis je Monat;
 * „✕“ merkt sich den Hinweis am Gerät (`zusatz.sparhinweis_weg`), danach kommt in diesem Monat keiner mehr.
 */
import { RICHTWERTE } from '@haushalt/shared/zusatz/richtwerte';
import { sparhinweise, waehleHinweis } from '@haushalt/shared/zusatz/sparpotenzial';
import { useMemo, useState } from 'preact/hooks';
import { aendereEinstellungen, leseEinstellungen } from '../../einstellungen/index';
import type { AnsichtProps } from '../../seiten/auswertung/vertrag';
import { Knopf } from '../../ui/Knopf';
import { Symbol } from '../../ui/Symbol';
import { ansehenFilter, hinweisText } from './text';
import './sparpotenzial.css';

/** So viele Merker bleiben am Gerät (ältere sind längst abgelaufen). */
const MERKER_HOECHSTENS = 36;

export function SparKarte(p: AnsichtProps) {
  const monat = p.heute.slice(0, 7);
  const [weg, setzeWeg] = useState(() => leseEinstellungen().zusatz.sparhinweis_weg);
  const hinweis = useMemo(
    () => waehleHinweis(sparhinweise(p.eintraege, p.bestand, RICHTWERTE, p.heute), weg, monat),
    [p.eintraege, p.bestand, p.heute, weg, monat],
  );
  if (!hinweis) return null;

  const wegklicken = () => {
    const neu = aendereEinstellungen((alt) => ({
      ...alt,
      zusatz: { ...alt.zusatz, sparhinweis_weg: [...alt.zusatz.sparhinweis_weg, { schluessel: hinweis.schluessel, monat }].slice(-MERKER_HOECHSTENS) },
    }));
    setzeWeg(neu.zusatz.sparhinweis_weg);
  };

  return (
    <section class="spar-karte" aria-labelledby="spar-karte-titel" data-art={hinweis.art}>
      <div class="spar-karte-kopf">
        <h2 id="spar-karte-titel" class="spar-karte-titel">
          Sparpotenzial
        </h2>
        <button type="button" class="symbolknopf spar-karte-weg" aria-label="Hinweis ausblenden" onClick={wegklicken}>
          <Symbol name="schliessen" groesse={20} />
        </button>
      </div>
      <p class="spar-karte-satz">{hinweisText(hinweis, p.bestand.kategorien)}</p>
      <Knopf art="text" onClick={() => p.setzeFilter(ansehenFilter(hinweis, p.filter))}>
        Ansehen
      </Knopf>
    </section>
  );
}

export default SparKarte;
