/**
 * Kleiner WOFF2-Leser nur für Tests (TH4): Zeichenvorrat (cmap), Merkmale (GSUB/GPOS),
 * Achsen (fvar) und Breiten der Ziffern (hmtx). Ohne zusätzliches Paket: Node bringt Brotli mit.
 */
import { brotliDecompressSync } from 'node:zlib';
import { readFileSync } from 'node:fs';

const BEKANNTE_TAGS = [
  'cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ',
  'VORG', 'EBDT', 'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS',
  'GSUB', 'EBSC', 'JSTF', 'MATH', 'CBDT', 'CBLC', 'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar', 'bdat', 'bloc',
  'bsln', 'cvar', 'fdsc', 'feat', 'fmtx', 'fvar', 'gvar', 'hsty', 'just', 'lcar', 'mort', 'morx', 'opbd', 'prop',
  'trak', 'Zapf', 'Silf', 'Glat', 'Gloc', 'Feat', 'Sill',
];

interface Tabelle {
  daten: DataView;
  umgewandelt: boolean;
}

export interface Schriftdatei {
  /** Glyphen-Nummer je Zeichen (0 = fehlt). */
  glyphe(zeichen: number): number;
  /** Alle Merkmale aus GSUB und GPOS, z. B. `tnum`, `frac`. */
  merkmale: Set<string>;
  /** Achsen der variablen Schrift, z. B. `{ wght: [100, 900] }`. */
  achsen: Record<string, [number, number]>;
  /** Vorschubbreite einer Glyphe oder `null`, wenn hmtx umgewandelt gespeichert ist. */
  breite(glyphe: number): number | null;
}

function leseBase128(dv: DataView, pos: { p: number }): number {
  let wert = 0;
  for (let i = 0; i < 5; i++) {
    const b = dv.getUint8(pos.p++);
    wert = wert * 128 + (b & 0x7f);
    if ((b & 0x80) === 0) return wert;
  }
  throw new Error('UIntBase128 zu lang');
}

function tag(dv: DataView, o: number): string {
  return String.fromCharCode(dv.getUint8(o), dv.getUint8(o + 1), dv.getUint8(o + 2), dv.getUint8(o + 3));
}

export function leseWoff2(pfad: string): Schriftdatei {
  const roh = readFileSync(pfad);
  const dv = new DataView(roh.buffer, roh.byteOffset, roh.byteLength);
  if (tag(dv, 0) !== 'wOF2') throw new Error(`Keine WOFF2-Datei: ${pfad}`);
  const anzahl = dv.getUint16(12);
  const gepackt = dv.getUint32(20);
  const pos = { p: 48 };
  const eintraege: { tag: string; laenge: number; umgewandelt: boolean }[] = [];
  for (let i = 0; i < anzahl; i++) {
    const flags = dv.getUint8(pos.p++);
    let t: string;
    if ((flags & 0x3f) === 0x3f) {
      t = tag(dv, pos.p);
      pos.p += 4;
    } else {
      t = BEKANNTE_TAGS[flags & 0x3f] ?? '????';
    }
    const version = (flags >> 6) & 3;
    const orig = leseBase128(dv, pos);
    const umgewandelt = t === 'glyf' || t === 'loca' ? version === 0 : version !== 0;
    const laenge = umgewandelt ? leseBase128(dv, pos) : orig;
    eintraege.push({ tag: t, laenge, umgewandelt });
  }
  const entpackt = brotliDecompressSync(roh.subarray(pos.p, pos.p + gepackt));
  const tabellen = new Map<string, Tabelle>();
  let o = 0;
  for (const e of eintraege) {
    tabellen.set(e.tag, {
      daten: new DataView(entpackt.buffer, entpackt.byteOffset + o, e.laenge),
      umgewandelt: e.umgewandelt,
    });
    o += e.laenge;
  }

  const glyphe = leseCmap(tabellen.get('cmap')?.daten);
  const merkmale = new Set<string>([...leseMerkmale(tabellen.get('GSUB')?.daten), ...leseMerkmale(tabellen.get('GPOS')?.daten)]);
  const achsen = leseAchsen(tabellen.get('fvar')?.daten);
  const hmtx = tabellen.get('hmtx');
  const hhea = tabellen.get('hhea')?.daten;
  const breite = (g: number): number | null => {
    if (!hmtx || hmtx.umgewandelt || !hhea) return null;
    const metriken = hhea.getUint16(34);
    const i = Math.min(g, metriken - 1);
    return hmtx.daten.getUint16(i * 4);
  };
  return { glyphe, merkmale, achsen, breite };
}

function leseCmap(dv: DataView | undefined): (zeichen: number) => number {
  if (!dv) return () => 0;
  const anzahl = dv.getUint16(2);
  let format4 = -1;
  let format12 = -1;
  for (let i = 0; i < anzahl; i++) {
    const plattform = dv.getUint16(4 + i * 8);
    const kodierung = dv.getUint16(6 + i * 8);
    const versatz = dv.getUint32(8 + i * 8);
    const format = dv.getUint16(versatz);
    if (format === 12 && (plattform === 3 || plattform === 0)) format12 = versatz;
    if (format === 4 && (plattform === 3 || plattform === 0) && kodierung !== 0) format4 = versatz;
  }
  if (format12 >= 0) {
    const n = dv.getUint32(format12 + 12);
    return (z) => {
      for (let i = 0; i < n; i++) {
        const b = format12 + 16 + i * 12;
        const von = dv.getUint32(b);
        const bis = dv.getUint32(b + 4);
        if (z >= von && z <= bis) return dv.getUint32(b + 8) + (z - von);
      }
      return 0;
    };
  }
  if (format4 >= 0) {
    const t = format4;
    const seg = dv.getUint16(t + 6) / 2;
    const ende = t + 14;
    const anfang = ende + seg * 2 + 2;
    const delta = anfang + seg * 2;
    const bereich = delta + seg * 2;
    return (z) => {
      for (let i = 0; i < seg; i++) {
        if (z > dv.getUint16(ende + i * 2)) continue;
        const a = dv.getUint16(anfang + i * 2);
        if (z < a) return 0;
        const d = dv.getInt16(delta + i * 2);
        const r = dv.getUint16(bereich + i * 2);
        if (r === 0) return (z + d) & 0xffff;
        const g = dv.getUint16(bereich + i * 2 + r + (z - a) * 2);
        return g === 0 ? 0 : (g + d) & 0xffff;
      }
      return 0;
    };
  }
  return () => 0;
}

function leseMerkmale(dv: DataView | undefined): string[] {
  if (!dv) return [];
  const liste = dv.getUint16(6);
  const n = dv.getUint16(liste);
  const tags: string[] = [];
  for (let i = 0; i < n; i++) tags.push(tag(dv, liste + 2 + i * 6));
  return tags;
}

function leseAchsen(dv: DataView | undefined): Record<string, [number, number]> {
  const achsen: Record<string, [number, number]> = {};
  if (!dv) return achsen;
  const versatz = dv.getUint16(4);
  const n = dv.getUint16(8);
  const groesse = dv.getUint16(10);
  for (let i = 0; i < n; i++) {
    const b = versatz + i * groesse;
    achsen[tag(dv, b)] = [dv.getInt32(b + 4) / 65536, dv.getInt32(b + 12) / 65536];
  }
  return achsen;
}
