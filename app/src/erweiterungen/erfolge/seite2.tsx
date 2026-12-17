/**
 * Seite „Wunschliste“ (`#/wunschliste`, Teil 3, 3.13). Welle 5, Agent 5D.
 * Die eigene Liste mit Kleinigkeiten (höchstens 60 Zeichen, hinzufügen, ändern, entfernen) und darunter, nur
 * zum Lesen, die Liste des Partners. Die App schlägt selbst nichts vor.
 */
import type { Ergebnis } from '@haushalt/shared/api';
import type { Wunsch } from '@haushalt/shared/typen';
import { useState } from 'preact/hooks';
import type { SeitenProps } from '../../router';
import { Gerippe } from '../../ui/Gerippe';
import { Knopf } from '../../ui/Knopf';
import { Symbol } from '../../ui/Symbol';
import { neueId, speichereWunsch } from '../../zustand/aktionen';
import * as z from '../../zustand/index';
import { Kopf } from './kopf';
import { andere } from './texte';
import './erfolge.css';

const LAENGE = 60;
const HOECHSTENS = 30;

function fehlerText(e: Ergebnis<unknown> | null): string | null {
  if (!e || e.ok) return null;
  if (e.code === 'NETZ') return 'Ohne Netz. Es wird gesendet, sobald das Handy wieder online ist.';
  return e.text ?? 'Das hat nicht geklappt. Bitte noch einmal.';
}

function EigeneZeile({ w, onFehler }: { w: Wunsch; onFehler: (e: Ergebnis<unknown>) => void }) {
  const [bearbeiten, setzeBearbeiten] = useState(false);
  const [text, setzeText] = useState(w.text);
  const speichere = async (aenderung: Partial<Wunsch>) => {
    const e = await speichereWunsch({ id: w.id, person: w.person, text: w.text, geloescht: false, ...aenderung });
    onFehler(e);
    if (e.ok) setzeBearbeiten(false);
  };
  if (bearbeiten) {
    return (
      <li class="erfolge-wunsch">
        <form
          class="erfolge-wunsch-form"
          onSubmit={(ev) => {
            ev.preventDefault();
            if (text.trim() !== '') void speichere({ text: text.trim() });
          }}
        >
          <label class="unsichtbar" for={`wunsch-${w.id}`}>
            Wunsch ändern
          </label>
          <input id={`wunsch-${w.id}`} class="feld-eingabe" maxLength={LAENGE} value={text} onInput={(ev) => setzeText(ev.currentTarget.value)} />
          <Knopf art="haupt" typ="submit">
            Speichern
          </Knopf>
          <Knopf art="text" onClick={() => setzeBearbeiten(false)}>
            Abbrechen
          </Knopf>
        </form>
      </li>
    );
  }
  return (
    <li class="erfolge-wunsch">
      <span class="erfolge-wunsch-text">{w.text}</span>
      <button type="button" class="symbolknopf" aria-label={`${w.text} ändern`} onClick={() => setzeBearbeiten(true)}>
        <Symbol name="einstellungen" groesse={20} />
      </button>
      <button type="button" class="symbolknopf" aria-label={`${w.text} entfernen`} onClick={() => void speichere({ geloescht: true })}>
        <Symbol name="schliessen" groesse={20} />
      </button>
    </li>
  );
}

export default function WunschSeite(_props: SeitenProps) {
  const [neu, setzeNeu] = useState('');
  const [ergebnis, setzeErgebnis] = useState<Ergebnis<unknown> | null>(null);

  if (!z.geladen.value) {
    return (
      <section class="seite erfolge">
        <Kopf titel="Wunschliste" />
        <Gerippe form="zeilen" anzahl={3} />
      </section>
    );
  }
  const ich = z.person.value;
  const partner = z.namen.value[andere(ich)];
  if (z.gemeinsameEinstellungen.value.funktion_belohnungen !== 'an') {
    return (
      <section class="seite erfolge">
        <Kopf titel="Wunschliste" />
        <p>Aufmerksamkeiten sind ausgeschaltet. Einschalten kannst du sie unter „Mehr → Zusatzfunktionen“.</p>
      </section>
    );
  }
  const alle = z.wuensche.value.filter((w) => !w.geloescht);
  const meine = alle.filter((w) => w.person === ich);
  const fremde = alle.filter((w) => w.person !== ich);
  const voll = meine.length >= HOECHSTENS;
  const fehler = fehlerText(ergebnis);

  const fuegeHinzu = async () => {
    const text = neu.trim().replace(/\s+/g, ' ');
    if (text === '' || voll) return;
    const e = await speichereWunsch({ id: neueId(), person: ich, text, geloescht: false });
    setzeErgebnis(e);
    if (e.ok) setzeNeu('');
  };

  return (
    <section class="seite erfolge">
      <Kopf titel="Wunschliste" />
      <section class="erfolge-bereich" aria-labelledby="wunsch-meine">
        <h2 id="wunsch-meine">Deine Wünsche</h2>
        {meine.length === 0 ? (
          <p>Schreib hier Kleinigkeiten auf, über die du dich freust. Bekommst du ein Abzeichen, erfüllt dir {partner} eine davon.</p>
        ) : (
          <ul class="erfolge-wunschliste">
            {meine.map((w) => (
              <EigeneZeile key={`${w.id}-${w.rev}`} w={w} onFehler={setzeErgebnis} />
            ))}
          </ul>
        )}
        <form
          class="erfolge-wunsch-form"
          onSubmit={(ev) => {
            ev.preventDefault();
            void fuegeHinzu();
          }}
        >
          <label class="feld">
            <span class="feld-titel">Neuer Wunsch</span>
            <input class="feld-eingabe" maxLength={LAENGE} value={neu} disabled={voll} onInput={(ev) => setzeNeu(ev.currentTarget.value)} />
          </label>
          <Knopf art="haupt" typ="submit" gesperrt={voll || neu.trim() === ''}>
            Hinzufügen
          </Knopf>
        </form>
        <p class="nebentext">{voll ? `Die Liste ist voll: höchstens ${HOECHSTENS} Wünsche.` : `Höchstens ${LAENGE} Zeichen je Wunsch.`}</p>
        {fehler ? (
          <p class="feld-fehler" role="alert">
            {fehler}
          </p>
        ) : null}
      </section>
      <section class="erfolge-bereich" aria-labelledby="wunsch-partner">
        <h2 id="wunsch-partner">Wünsche von {partner}</h2>
        {fremde.length === 0 ? (
          <p class="nebentext">{partner} hat noch keine Wünsche eingetragen.</p>
        ) : (
          <ul class="erfolge-wunschliste">
            {fremde.map((w) => (
              <li key={w.id} class="erfolge-wunsch">
                <span class="erfolge-wunsch-text">{w.text}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}
