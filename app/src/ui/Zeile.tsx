/**
 * `Zeile` (Teil 3, 3.7): Listenzeile mit Symbol der Kategorie, Händler, Datum, Betrag und dünnem
 * Teilungsbalken; klein dahinter das Symbol der Zahlungsart, wenn sie nicht `konto` ist.
 * Zustände: offen, abgerechnet (Schloss), wartet auf Senden (Wolke mit Strich), Fehler.
 * Listen haben keine Karten: Zeilen mit Trennlinie auf `--flaeche`.
 */
import { zeigeBetrag } from '@haushalt/shared/geld';
import type { Namen } from '@haushalt/shared/typen';
import type { ComponentChildren } from 'preact';
import { Symbol } from './Symbol';
import { Teilungsbalken } from './Teilungsbalken';

export type ZeilenStatus = 'offen' | 'abgerechnet' | 'wartet' | 'fehler';

export interface ZeileProps {
  /** Symbol der Kategorie. */
  symbol: string;
  /** Händler; leer = Name der Kategorie übergeben. */
  haendler: string;
  /** Datum zur Anzeige, z. B. „Fr 12.12.“. */
  datum: string;
  bezahlt_von_name: string;
  betrag_cent: number;
  anteile: { a: number; b: number };
  namen: Namen;
  status: ZeilenStatus;
  /** Nur angeben, wenn die Zahlungsart nicht `konto` ist. */
  zahlungsart?: { name: string; symbol: string };
  /** Ziel beim Antippen; sonst `onClick`; ohne beides nur Anzeige. */
  href?: string;
  onClick?: () => void;
  /** Neue Zeile: Balken baut sich auf (M2). In langen Listen nicht setzen. */
  aufbauen?: boolean;
}

const STATUS: Record<Exclude<ZeilenStatus, 'offen'>, { symbol: string; name: string }> = {
  abgerechnet: { symbol: 'schloss', name: 'Abgerechnet' },
  wartet: { symbol: 'wolke_aus', name: 'Wird noch gesendet' },
  fehler: { symbol: 'fehler', name: 'Nicht gesendet' },
};

export function Zeile(p: ZeileProps) {
  const status = p.status === 'offen' ? null : STATUS[p.status];
  const inhalt: ComponentChildren = (
    <>
      <span class="zeile-symbol">
        <Symbol name={p.symbol} />
      </span>
      <span class="zeile-mitte">
        <span class="zeile-haendler">{p.haendler}</span>
        <span class="zeile-neben">
          {p.datum}, {p.bezahlt_von_name}
          {p.zahlungsart ? (
            <span class="zeile-zahlungsart">
              <Symbol name={p.zahlungsart.symbol} groesse={16} />
              {p.zahlungsart.name}
            </span>
          ) : null}
          {status ? <Symbol name={status.symbol} groesse={16} beschriftung={status.name} class="zeile-status" /> : null}
        </span>
      </span>
      <span class="zeile-betrag" data-gutschrift={p.betrag_cent < 0 ? 'ja' : undefined}>
        {zeigeBetrag(p.betrag_cent)}
      </span>
      <span class="zeile-balken">
        <Teilungsbalken a_cent={p.anteile.a} b_cent={p.anteile.b} namen={p.namen} groesse="zeile" aufbauen={p.aufbauen} />
      </span>
    </>
  );
  return (
    <li class="zeile" data-status={p.status}>
      {p.href ? (
        <a class="zeile-flaeche" href={p.href}>
          {inhalt}
        </a>
      ) : p.onClick ? (
        <button type="button" class="zeile-flaeche" onClick={p.onClick}>
          {inhalt}
        </button>
      ) : (
        <div class="zeile-flaeche">{inhalt}</div>
      )}
    </li>
  );
}
