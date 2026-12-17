/** `Leer` (Teil 3, 3.7): Symbol, ein Satz, ein Knopf. */
import { Knopf } from './Knopf';
import { Symbol } from './Symbol';

export interface LeerProps {
  symbol: string;
  satz: string;
  knopf?: { text: string; onClick: () => void };
}

export function Leer({ symbol, satz, knopf }: LeerProps) {
  return (
    <div class="leer">
      <Symbol name={symbol} groesse={32} />
      <p class="leer-satz">{satz}</p>
      {knopf ? (
        <Knopf art="neben" onClick={knopf.onClick}>
          {knopf.text}
        </Knopf>
      ) : null}
    </div>
  );
}
