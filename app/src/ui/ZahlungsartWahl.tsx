/**
 * `ZahlungsartWahl` (Teil 3, 3.7): Chips mit Symbol und Namen, `konto` zuerst.
 * Eine abgeschaltete Zahlungsart erscheint nur, wenn ein alter Eintrag sie trägt – zusätzlich und grau.
 */
import { ZAHLUNGSART_KONTO } from '@haushalt/shared/typen';
import { Auswahl, type AuswahlOption } from './Auswahl';

export interface ZahlungsartKurz {
  id: string;
  name: string;
  symbol: string;
  aktiv: boolean;
}

export interface ZahlungsartWahlProps {
  /** In der gewünschten Reihenfolge; `konto` wird nach vorn gezogen. */
  arten: readonly ZahlungsartKurz[];
  gewaehlt: string;
  onWahl: (id: string) => void;
  'data-tour'?: string;
}

export function ZahlungsartWahl({ arten, gewaehlt, onWahl, 'data-tour': tour }: ZahlungsartWahlProps) {
  const sichtbar = arten.filter((a) => a.aktiv || a.id === gewaehlt);
  const sortiert = [...sichtbar.filter((a) => a.id === ZAHLUNGSART_KONTO), ...sichtbar.filter((a) => a.id !== ZAHLUNGSART_KONTO)];
  const optionen: AuswahlOption[] = sortiert.map((a) => ({
    wert: a.id,
    name: a.name,
    symbol: a.symbol,
    grau: !a.aktiv,
    zusatz: a.aktiv ? undefined : '(abgeschaltet)',
  }));
  return (
    <Auswahl
      beschriftung="Bezahlt mit"
      beschriftungSichtbar
      optionen={optionen}
      gewaehlt={[gewaehlt]}
      onWahl={(w) => {
        const neu = w[0];
        if (neu) onWahl(neu);
      }}
      wischen
      data-tour={tour}
    />
  );
}
