/**
 * Mehr (Teil 3, B7): Liste der Unterseiten, Zeilen der eingeschalteten Zusatzfunktionen, „Abmelden“ und
 * „Auf allen Geräten abmelden“.
 *
 * „Auf allen Geräten abmelden“ ist eine Schreibaktion der Warteschlange. Erst wenn sie gesendet ist, meldet sich
 * auch dieses Gerät lokal ab (Koordination 2D/2B: danach ist auch die eigene Sitzung ungültig).
 */
import { useSignal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import type { Erweiterung } from '../../erweiterungen/index';
import { aktiveErweiterungen, erweiterungen as alleErweiterungen } from '../../erweiterungen/index';
import { Avatar } from '../../avatare/index';
import { geheZu } from '../../router';
import { probiereAus } from '../../tour/index';
import { Blatt } from '../../ui/Blatt';
import { Knopf } from '../../ui/Knopf';
import { Symbol } from '../../ui/Symbol';
import { meldeUeberallAb, sendeJetzt, verwerfeAktion } from '../../zustand/aktionen';
import { gemeinsameEinstellungen, namen, nichtGesendet, person, wartende } from '../../zustand/index';
import { meldeAbUndLoesche } from '../../zustand/start';
import { fehlerText, istOnline, istVorfuehrung, Meldung } from './gemeinsam';
import { TEXT } from './texte';

interface Punkt {
  text: string;
  satz?: string;
  symbol: string;
  pfad: string;
}

function Zeile({ p, avatar }: { p: Punkt; avatar?: ComponentChildren }) {
  return (
    <li>
      <a class="mehr-zeile" href={`#${p.pfad}`}>
        <span class="mehr-symbol">{avatar ?? <Symbol name={p.symbol} />}</span>
        <span class="mehr-zeile-text">
          <span class="mehr-zeile-titel">{p.text}</span>
          {p.satz ? <span class="nebentext">{p.satz}</span> : null}
        </span>
        <Symbol name="vor" groesse={20} />
      </a>
    </li>
  );
}

export function Uebersicht({ liste = alleErweiterungen }: { liste?: readonly Erweiterung[] }) {
  const frage = useSignal<'abmelden' | 'ueberall' | null>(null);
  const laeuft = useSignal(false);
  const fehler = useSignal<string | null>(null);
  const fehlerAnzahl = nichtGesendet.value.length;
  const offen = wartende.value.length;
  const ich = person.value;
  const avatarIch = ich === 'A' ? gemeinsameEinstellungen.value.avatar_A : gemeinsameEinstellungen.value.avatar_B;
  const zusatz = aktiveErweiterungen(liste, gemeinsameEinstellungen.value).flatMap((e) => e.mehrEintraege ?? []);
  const vorfuehrung = istVorfuehrung();
  const online = istOnline();

  const oben: Punkt[] = [
    { text: TEXT.kategorien, symbol: 'korb', pfad: '/mehr/kategorien' },
    { text: TEXT.zahlungsarten, symbol: 'karte', pfad: '/mehr/zahlungsarten' },
    { text: TEXT.wiederkehrend, symbol: 'kalender', pfad: '/mehr/wiederkehrend' },
    { text: TEXT.filter, symbol: 'stern', pfad: '/mehr/filter' },
    { text: TEXT.abrechnungen, symbol: 'haekchen', pfad: '/abrechnung' },
    { text: TEXT.export, satz: TEXT.exportSatz, symbol: 'liste', pfad: '/export' },
  ];

  const abmelden = async () => {
    laeuft.value = true;
    await meldeAbUndLoesche();
    laeuft.value = false;
    frage.value = null;
    geheZu('/anmelden', {}, { ersetzen: true });
  };

  const ueberall = async () => {
    fehler.value = null;
    laeuft.value = true;
    try {
      const e = await meldeUeberallAb();
      const f = fehlerText(e);
      if (f) {
        fehler.value = f;
        return;
      }
      // Erst senden, dann lokal abmelden; sonst ginge die Aktion mit den lokalen Daten verloren.
      await sendeJetzt();
      const haengt = wartende.value.filter((w) => w.aktion === 'abmelden_ueberall');
      if (haengt.length > 0) {
        // Nicht liegen lassen: Sonst meldet die Aktion später von selbst alle Geräte ab, obwohl hier „Fehler“ stand.
        for (const w of haengt) await verwerfeAktion(w.op_id);
        fehler.value = TEXT.ueberallFehler;
        return;
      }
      await meldeAbUndLoesche();
      frage.value = null;
      geheZu('/anmelden', {}, { ersetzen: true });
    } finally {
      laeuft.value = false;
    }
  };

  return (
    <section class="seite mehr" aria-labelledby="mehr-titel">
      <header class="mehr-kopf">
        <a class="symbolknopf" href="#/" aria-label="Zurück">
          <Symbol name="zurueck" />
        </a>
        <h1 id="mehr-titel">{TEXT.titel}</h1>
      </header>

      <ul class="liste mehr-liste" aria-label={TEXT.titel}>
        {oben.map((p) => (
          <Zeile key={p.pfad} p={p} />
        ))}
        {fehlerAnzahl > 0 ? (
          <Zeile p={{ text: TEXT.nichtGesendet, satz: fehlerAnzahl === 1 ? 'Eine Änderung' : `${fehlerAnzahl} Änderungen`, symbol: 'wolke_aus', pfad: '/mehr/nicht-gesendet' }} />
        ) : null}
      </ul>

      <ul class="liste mehr-liste" aria-label={TEXT.aussehen}>
        <Zeile p={{ text: TEXT.aussehen, satz: TEXT.aussehenSatz, symbol: 'funkeln', pfad: '/mehr/darstellung' }} />
        <Zeile
          p={{ text: TEXT.avatare, symbol: 'punkt', pfad: '/mehr/avatare' }}
          avatar={<Avatar person={ich} name={namen.value[ich]} kennung={avatarIch} groesse={24} />}
        />
      </ul>

      <ul class="liste mehr-liste" aria-label={TEXT.zusatz}>
        {zusatz.map((z) => (
          <Zeile key={z.pfad} p={{ text: z.text, symbol: z.symbol, pfad: z.pfad }} />
        ))}
        <Zeile p={{ text: TEXT.zusatz, satz: TEXT.zusatzSatz, symbol: 'filter', pfad: '/mehr/zusatzfunktionen' }} />
        <Zeile p={{ text: TEXT.hilfe, satz: TEXT.hilfeSatz, symbol: 'hilfe', pfad: '/hilfe' }} />
        {vorfuehrung ? null : (
          <li>
            <button type="button" class="mehr-zeile" onClick={() => void probiereAus()}>
              <span class="mehr-symbol">
                <Symbol name="funkeln" />
              </span>
              <span class="mehr-zeile-text">
                <span class="mehr-zeile-titel">{TEXT.beispieldaten}</span>
                <span class="nebentext">{TEXT.beispieldatenSatz}</span>
              </span>
              <Symbol name="vor" groesse={20} />
            </button>
          </li>
        )}
        <Zeile p={{ text: TEXT.ueber, symbol: 'info', pfad: '/mehr/ueber' }} />
      </ul>

      <div class="mehr-aktionen">
        <Knopf art="neben" breit gesperrt={vorfuehrung} onClick={() => (frage.value = 'abmelden')}>
          {TEXT.abmelden}
        </Knopf>
        <Knopf art="text" gesperrt={vorfuehrung || !online} onClick={() => (frage.value = 'ueberall')}>
          {TEXT.ueberallAbmelden}
        </Knopf>
        {vorfuehrung ? <p class="nebentext">{TEXT.vorfuehrung}</p> : !online ? <p class="nebentext">{`${TEXT.ueberallAbmelden}: ${TEXT.brauchtNetz}`}</p> : null}
      </div>

      <Blatt
        offen={frage.value !== null}
        titel={frage.value === 'ueberall' ? TEXT.ueberallFrage : TEXT.abmeldenFrage}
        onSchliessen={() => {
          if (!laeuft.value) frage.value = null;
        }}
        fuss={
          <div class="mehr-knoepfe">
            <Knopf art="neben" gesperrt={laeuft.value} onClick={() => (frage.value = null)}>
              {TEXT.abbrechen}
            </Knopf>
            <Knopf
              art="gefahr"
              zustand={laeuft.value ? 'laedt' : 'normal'}
              gesperrt={frage.value === 'ueberall' && !online}
              onClick={() => void (frage.value === 'ueberall' ? ueberall() : abmelden())}
            >
              {frage.value === 'ueberall' ? TEXT.ueberallAbmelden : TEXT.abmelden}
            </Knopf>
          </div>
        }
      >
        {frage.value === 'ueberall' ? <p>{TEXT.ueberallSatz}</p> : <p>{TEXT.abmeldenSatz}</p>}
        {frage.value === 'abmelden' && offen > 0 ? <Meldung art="fehler">{TEXT.abmeldenWartet(offen)}</Meldung> : null}
        {laeuft.value && frage.value === 'ueberall' ? <p class="nebentext" role="status">{TEXT.ueberallLaeuft}</p> : null}
        {fehler.value ? <Meldung art="fehler">{fehler.value}</Meldung> : null}
      </Blatt>
    </section>
  );
}
