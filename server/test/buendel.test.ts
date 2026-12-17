import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error – reines JavaScript ohne Typen
import { baueBuendel } from '../esbuild.mjs';

let ordner: string;
let code: string;

beforeAll(async () => {
  ordner = mkdtempSync(join(tmpdir(), 'haushalt-buendel-'));
  const ausgabe = join(ordner, 'Code.js');
  await baueBuendel({ ausgabe });
  code = readFileSync(ausgabe, 'utf8');
}, 60_000);

afterAll(() => {
  rmSync(ordner, { recursive: true, force: true });
});

/** Attrappe für ContentService: merkt sich Text und Typ der Antwort. */
function sandkasten() {
  const ContentService = {
    MimeType: { JSON: 'application/json' },
    createTextOutput(text: string) {
      const ausgabe = {
        text,
        mime: '',
        setMimeType(mime: string) {
          ausgabe.mime = mime;
          return ausgabe;
        },
        getContent() {
          return ausgabe.text;
        },
      };
      return ausgabe;
    },
  };
  return { ContentService, console: { log() {}, error() {} } } as Record<string, unknown>;
}

describe('Z1 Bündel dist/Code.js', () => {
  it.each(['doPost', 'doGet', 'einrichten', 'taeglich'])('enthält function %s auf oberster Ebene', (name) => {
    expect(code).toMatch(new RegExp(`^function ${name}\\(`, 'm'));
  });

  it('enthält nicht die Zeichenfolge dev:', () => {
    expect(code).not.toContain('dev:');
  });

  it('läuft in einer Umgebung ohne Module und Node (wie Apps Script)', () => {
    const kontext = sandkasten();
    runInNewContext(code, kontext);
    expect(typeof kontext.doPost).toBe('function');
    expect(typeof kontext.doGet).toBe('function');
    expect(typeof kontext.einrichten).toBe('function');
    expect(typeof kontext.taeglich).toBe('function');
  });

  it('doGet antwortet mit { ok: true, api_version: 1 } als JSON', () => {
    const kontext = sandkasten();
    runInNewContext(code, kontext);
    const antwort = (kontext.doGet as () => { getContent(): string; mime: string })();
    expect(JSON.parse(antwort.getContent())).toEqual({ ok: true, api_version: 1 });
    expect(antwort.mime).toBe('application/json');
  });

  it('doPost antwortet auch bei einem Fehler im Inneren mit JSON (Fehler SERVER)', () => {
    const kontext = sandkasten();
    runInNewContext(code, kontext);
    const antwort = (kontext.doPost as (e: unknown) => { getContent(): string; mime: string })({
      postData: { contents: '{kaputt' },
    });
    const json = JSON.parse(antwort.getContent());
    expect(json.ok).toBe(false);
    expect(json.fehler.code).toBe('SERVER');
    expect(antwort.mime).toBe('application/json');
  });
});
