/**
 * Blatt hinter „?“ (Teil 3, B8): Hilfe zu dem Bildschirm, auf dem man gerade ist, darunter „Tour starten“
 * und „Alle Hilfethemen“. Die Hülle zeigt `<HilfeBlatt />` einmal; „?“ ruft `oeffneHilfe()` (Welle 4).
 */
import { signal } from '@preact/signals';
import { aktuellerPfad, geheZu } from '../../router';
import { starte } from '../../tour/index';
import { Blatt, nachDemSchliessen } from '../../ui/Blatt';
import { Knopf } from '../../ui/Knopf';
import { quellenArt } from '../../zustand/index';
import { themaFuerPfad } from './texte';
import './hilfe.css';

export const hilfeOffen = signal(false);

export function oeffneHilfe(): void {
  hilfeOffen.value = true;
}

export function HilfeBlatt() {
  const thema = themaFuerPfad(aktuellerPfad.value);
  const schliesse = () => {
    hilfeOffen.value = false;
  };
  return (
    <Blatt offen={hilfeOffen.value} titel={thema.titel} onSchliessen={schliesse}>
      <div class="hilfe-text">
        {thema.absaetze.map((a) => (
          <p key={a}>{a}</p>
        ))}
      </div>
      <div class="hilfe-blatt-knoepfe">
        <Knopf
          art="haupt"
          breit
          onClick={() => {
            schliesse();
            nachDemSchliessen(() => void starte(thema.tour_schritt));
          }}
        >
          Zeig es mir
        </Knopf>
        <Knopf
          art="neben"
          breit
          onClick={() => {
            schliesse();
            nachDemSchliessen(() => void starte());
          }}
        >
          {quellenArt.value === 'vorfuehrung' ? 'Tour neu beginnen' : 'Tour starten'}
        </Knopf>
        <Knopf
          art="text"
          breit
          onClick={() => {
            schliesse();
            nachDemSchliessen(() => geheZu('/hilfe'));
          }}
        >
          Alle Hilfethemen
        </Knopf>
      </div>
    </Blatt>
  );
}
