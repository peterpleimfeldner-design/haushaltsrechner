/**
 * `Symbol` (Teil 3, 3.7): feste Liste aus `lucide-preact`, einzeln importiert, 24 px. Keine Emoji.
 * Die Namen der Kategorien und Zahlungsarten stehen in den Daten (Teil 1, 1.2); unbekannte Namen
 * werden zum Punkt.
 */
import {
  ArrowDown,
  HandHeart,
  TreePine,
  ArrowUp,
  Banknote,
  Calendar,
  Camera,
  Car,
  ChartColumn,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  CircleHelp,
  CloudOff,
  Coins,
  CreditCard,
  Cross,
  Delete,
  Dot,
  Droplet,
  Equal,
  Fuel,
  Gift,
  House,
  Info,
  Leaf,
  List,
  Lock,
  Luggage,
  type LucideProps,
  Minus,
  PawPrint,
  Pill,
  Plus,
  RefreshCw,
  Search,
  SearchCheck,
  Settings,
  Shirt,
  ShoppingBasket,
  SlidersHorizontal,
  Sparkles,
  Star,
  Ticket,
  TriangleAlert,
  Utensils,
  WifiOff,
  X,
  Zap,
} from 'lucide-preact';
import type { ComponentType } from 'preact';

export const SYMBOLE = {
  // Kategorien der Startliste
  korb: ShoppingBasket,
  flasche: Droplet,
  kreuz: Cross,
  blatt: Leaf,
  haus: House,
  blitz: Zap,
  zapfsaeule: Fuel,
  besteck: Utensils,
  koffer: Luggage,
  geschenk: Gift,
  baum: TreePine,
  herz: HandHeart,
  ticket: Ticket,
  punkt: Dot,
  // weitere Kategorien zur Auswahl
  pille: Pill,
  auto: Car,
  kleidung: Shirt,
  tier: PawPrint,
  // Zahlungsarten
  karte: CreditCard,
  muenzen: Coins,
  gutschein: Ticket,
  schein: Banknote,
  // Bedienung
  plus: Plus,
  minus: Minus,
  haekchen: Check,
  schliessen: X,
  hilfe: CircleHelp,
  zurueck: ChevronLeft,
  vor: ChevronRight,
  aufklappen: ChevronDown,
  ruecktaste: Delete,
  stern: Star,
  filter: SlidersHorizontal,
  suche: Search,
  pruefen: SearchCheck,
  start: House,
  liste: List,
  auswertung: ChartColumn,
  kalender: Calendar,
  kamera: Camera,
  einstellungen: Settings,
  funkeln: Sparkles,
  // Zustände
  schloss: Lock,
  wolke_aus: CloudOff,
  fehler: CircleAlert,
  warnung: TriangleAlert,
  info: Info,
  offline: WifiOff,
  neu_laden: RefreshCw,
  // Vergleich
  mehr: ArrowUp,
  weniger: ArrowDown,
  gleich: Equal,
} satisfies Record<string, ComponentType<LucideProps>>;

export type SymbolName = keyof typeof SYMBOLE;

export interface SymbolProps {
  /** Name aus `SYMBOLE`; Unbekanntes wird zum Punkt. */
  name: SymbolName | string;
  /** Pixel, Standard 24. */
  groesse?: number;
  /** Mit Beschriftung ist das Symbol ein Bild mit Namen, sonst stumm. */
  beschriftung?: string;
  class?: string;
}

export function Symbol({ name, groesse = 24, beschriftung, class: klasse }: SymbolProps) {
  const Bild = (SYMBOLE as Record<string, ComponentType<LucideProps>>)[name] ?? SYMBOLE.punkt;
  return (
    <Bild
      size={groesse}
      strokeWidth={2}
      class={klasse ? `symbol ${klasse}` : 'symbol'}
      focusable="false"
      role={beschriftung ? 'img' : undefined}
      aria-label={beschriftung}
      aria-hidden={beschriftung ? undefined : 'true'}
    />
  );
}
