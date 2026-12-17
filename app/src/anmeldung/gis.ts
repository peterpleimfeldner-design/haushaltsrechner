/**
 * Google Identity Services (Teil 1, 1.5): Das Skript wird erst geladen, wenn eine Anmeldung nötig ist
 * (Anmelde-Bildschirm oder stille Erneuerung), und nur einmal. Es liefert das ID-Token (1 Stunde gültig),
 * das `anmelden` gegen ein eigenes Sitzungstoken tauscht.
 */

export const GIS_URL = 'https://accounts.google.com/gsi/client';

interface Anmeldedaten {
  credential: string;
}

/** Der Teil von `google.accounts.id`, den die App benutzt. */
export interface GoogleAccountsId {
  initialize(cfg: {
    client_id: string;
    callback: (a: Anmeldedaten) => void;
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
    use_fedcm_for_prompt?: boolean;
    itp_support?: boolean;
  }): void;
  prompt(beiHinweis?: (hinweis: unknown) => void): void;
  renderButton(element: HTMLElement, optionen: Record<string, unknown>): void;
  disableAutoSelect(): void;
  cancel(): void;
}

let laden: Promise<GoogleAccountsId> | null = null;

function vorhanden(): GoogleAccountsId | null {
  const g = (globalThis as unknown as { google?: { accounts?: { id?: GoogleAccountsId } } }).google;
  return g?.accounts?.id ?? null;
}

/** Für Tests: vergisst das geladene Skript. */
export function setzeGisZurueck(): void {
  laden = null;
}

/** Lädt das Skript von Google einmal und liefert `google.accounts.id`. */
export function ladeGis(dok: Document = document): Promise<GoogleAccountsId> {
  const schon = vorhanden();
  if (schon) return Promise.resolve(schon);
  laden ??= new Promise<GoogleAccountsId>((ja, nein) => {
    const skript = dok.createElement('script');
    skript.src = GIS_URL;
    skript.async = true;
    skript.defer = true;
    skript.addEventListener('load', () => {
      const id = vorhanden();
      if (id) ja(id);
      else nein(new Error('Google-Anmeldung nicht verfügbar.'));
    });
    skript.addEventListener('error', () => {
      laden = null;
      skript.remove();
      nein(new Error('Google-Anmeldung ließ sich nicht laden.'));
    });
    dok.head.appendChild(skript);
  });
  return laden;
}

/**
 * Holt ein ID-Token über One Tap (in Chrome über FedCM). Bewusst ohne `auto_select` (Koordination, Sicherheit):
 * Google fragt mit einem Tipp nach, damit sich ein verlorenes Handy nicht still neu anmeldet.
 * Liefert `null`, wenn Google nichts liefert (abgelehnt, gesperrt, kein Netz) oder die Zeit abläuft.
 */
export async function holeIdTokenStill(clientId: string, opt: { zeitgrenze_ms?: number } = {}): Promise<string | null> {
  if (!clientId) return null;
  let id: GoogleAccountsId;
  try {
    id = await ladeGis();
  } catch {
    return null;
  }
  return new Promise<string | null>((ja) => {
    let fertig = false;
    const ende = (wert: string | null) => {
      if (fertig) return;
      fertig = true;
      clearTimeout(uhr);
      ja(wert);
    };
    const uhr = setTimeout(() => {
      try {
        id.cancel();
      } catch {
        // egal
      }
      ende(null);
    }, opt.zeitgrenze_ms ?? 10_000);
    try {
      id.initialize({
        client_id: clientId,
        callback: (a) => ende(a?.credential || null),
        auto_select: false,
        cancel_on_tap_outside: false,
        use_fedcm_for_prompt: true,
        itp_support: true,
      });
      id.prompt();
    } catch {
      ende(null);
    }
  });
}

/** Zeichnet den Knopf „Mit Google anmelden“; `beiToken` bekommt das ID-Token. */
export async function zeichneAnmeldeKnopf(element: HTMLElement, clientId: string, beiToken: (id_token: string) => void): Promise<void> {
  const id = await ladeGis();
  id.initialize({
    client_id: clientId,
    callback: (a) => {
      if (a?.credential) beiToken(a.credential);
    },
    use_fedcm_for_prompt: true,
  });
  id.renderButton(element, { type: 'standard', theme: 'outline', size: 'large', text: 'signin_with', shape: 'pill', locale: 'de' });
}

/** Nach dem Abmelden keine automatische Auswahl mehr. */
export function verhindereAutoAuswahl(): void {
  try {
    vorhanden()?.disableAutoSelect();
  } catch {
    // nichts zu tun
  }
}
