/**
 * Mehr → Zusatzfunktionen (Teil 3, 3.13; Mockup „Zusatzfunktionen“): je Funktion ein Schalter mit Satz.
 * Gilt für beide (Blatt `Einstellungen`). Ausschalten blendet aus und löscht nichts. Unterpunkte sind nur
 * schaltbar, solange ihre Funktion an ist. Tag und Uhrzeit der Kalender-Erinnerung lassen sich wählen.
 */
import { useSignal } from '@preact/signals';
import { EINSTELLUNGEN_WERTE, type EinstellungSchluessel } from '@haushalt/shared/typen';
import { RICHTWERTE } from '@haushalt/shared/zusatz/richtwerte';
import { Blatt } from '../../ui/Blatt';
import { Knopf } from '../../ui/Knopf';
import { Symbol } from '../../ui/Symbol';
import { speichereEinstellungen } from '../../zustand/aktionen';
import { gemeinsameEinstellungen } from '../../zustand/index';
import { erfolgText, fehlerText, Kopf, Laedt, Meldung, Schalter, type MeldungArt } from './gemeinsam';
import { erinnerungSatz, TEXT, ZUSATZ_ZEILEN } from './texte';

export function Zusatzfunktionen() {
  const meldung = useSignal<{ art: MeldungArt; text: string } | null>(null);
  const zeitOffen = useSignal(false);
  const zeit = useSignal({ tag: '3', uhr: '18' });
  const e = gemeinsameEinstellungen.value;
  const an = (s: string) => e[s as EinstellungSchluessel] === 'an';

  const sende = async (werte: Partial<Record<EinstellungSchluessel, string>>) => {
    const r = await speichereEinstellungen(werte);
    const f = fehlerText(r);
    meldung.value = f ? { art: 'fehler', text: f } : { art: 'gut', text: erfolgText() };
    return !f;
  };

  return (
    <section class="seite mehr" aria-labelledby="mehr-titel">
      <Kopf titel={TEXT.zusatz} />
      <p class="nebentext mehr-satz">{TEXT.zusatzSatzLang}</p>
      {meldung.value ? <Meldung art={meldung.value.art}>{meldung.value.text}</Meldung> : null}
      <Laedt>
        <ul class="liste mehr-liste mehr-zusatz" aria-label={TEXT.zusatz}>
          {ZUSATZ_ZEILEN.map((z) => {
            const unter = 'unter' in z ? z.unter : undefined;
            const satz = z.schluessel === 'erinnerung_kalender' ? erinnerungSatz(e.erinnerung_tag, e.erinnerung_uhrzeit) : z.satz;
            return (
              <li key={z.schluessel} data-unter={unter ? 'ja' : undefined}>
                <Schalter
                  name={z.name}
                  satz={satz}
                  an={an(z.schluessel)}
                  unter={!!unter}
                  gesperrt={!!unter && !an(unter)}
                  onWechsel={(neu) => void sende({ [z.schluessel]: neu ? 'an' : 'aus' })}
                />
                {z.schluessel === 'erinnerung_kalender' && an('funktion_rueckblick') && an('erinnerung_kalender') ? (
                  <button
                    type="button"
                    class="mehr-zeile mehr-unterzeile"
                    onClick={() => {
                      zeit.value = { tag: e.erinnerung_tag, uhr: e.erinnerung_uhrzeit };
                      zeitOffen.value = true;
                    }}
                  >
                    <span class="mehr-zeile-text">
                      <span>{TEXT.erinnerungZeit}</span>
                    </span>
                    <Symbol name="vor" groesse={20} />
                  </button>
                ) : null}
                {z.schluessel === 'richtwerte' && an('richtwerte') && RICHTWERTE.werte === null ? (
                  <p class="nebentext mehr-unterzeile">{TEXT.richtwerteFehlen}</p>
                ) : null}
              </li>
            );
          })}
        </ul>
      </Laedt>
      <Blatt
        offen={zeitOffen.value}
        titel={TEXT.erinnerungZeit}
        onSchliessen={() => (zeitOffen.value = false)}
        fuss={
          <Knopf
            art="haupt"
            breit
            onClick={async () => {
              if (await sende({ erinnerung_tag: zeit.value.tag, erinnerung_uhrzeit: zeit.value.uhr })) zeitOffen.value = false;
            }}
          >
            {TEXT.speichern}
          </Knopf>
        }
      >
        <div class="feld-paar">
          <label class="feld">
            <span class="feld-titel">{TEXT.erinnerungTag}</span>
            <select class="feld-eingabe" value={zeit.value.tag} onChange={(x) => (zeit.value = { ...zeit.value, tag: (x.target as HTMLSelectElement).value })}>
              {EINSTELLUNGEN_WERTE.erinnerung_tag.map((t) => (
                <option key={t} value={t}>
                  {t}.
                </option>
              ))}
            </select>
          </label>
          <label class="feld">
            <span class="feld-titel">{TEXT.erinnerungUhr}</span>
            <select class="feld-eingabe" value={zeit.value.uhr} onChange={(x) => (zeit.value = { ...zeit.value, uhr: (x.target as HTMLSelectElement).value })}>
              {EINSTELLUNGEN_WERTE.erinnerung_uhrzeit.map((u) => (
                <option key={u} value={u}>
                  {u} Uhr
                </option>
              ))}
            </select>
          </label>
        </div>
        <p class="nebentext">{erinnerungSatz(zeit.value.tag, zeit.value.uhr)}</p>
      </Blatt>
    </section>
  );
}
