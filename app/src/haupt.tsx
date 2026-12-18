/**
 * Einstieg der App (Zusammenbau Welle 4): Aussehen, PWA (Manifest, Netz, Service Worker), Anmeldung und
 * Datenquelle, dann die Hülle.
 */
import { render } from 'preact';
import { erweiterungen } from './erweiterungen/index';
import { Huelle } from './huelle';
import { startePwa } from './pwa/index';
import { fangeLadefehlerAb } from './seitenladen';
import { starteThema } from './thema/index';
import { starteApp } from './zustand/start';
import './stil/tokens.css';
import './stil/grund.css';

starteThema();
void startePwa();
fangeLadefehlerAb();
void starteApp().catch(() => undefined);

const wurzel = document.getElementById('app');
if (wurzel) render(<Huelle erweiterungen={erweiterungen} />, wurzel);
