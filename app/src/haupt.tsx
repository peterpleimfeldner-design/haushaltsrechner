/** Einstieg der App. Welle 0: nur die leere Hülle. */
import { render } from 'preact';
import { erweiterungen } from './erweiterungen/index';
import { Huelle } from './huelle';
import './stil/tokens.css';
import './stil/grund.css';

const wurzel = document.getElementById('app');
if (wurzel) render(<Huelle erweiterungen={erweiterungen} />, wurzel);
