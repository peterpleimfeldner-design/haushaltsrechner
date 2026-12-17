"""Tests für server/setup_schluessel.py (Welle 4B).

Der Schlüssel darf nie in der Ausgabe stehen; ohne Schlüssel bricht das Skript sauber ab.
Die echte .env wird nie gelesen: jeder Test legt eine Attrappe an und setzt HR_ENV_DATEI.
Die echte Zwischenablage und der Browser werden nie benutzt.
"""
import contextlib
import importlib.util
import io
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

SKRIPT = Path(__file__).resolve().parents[2] / "server" / "setup_schluessel.py"
# Zusammengesetzt, damit die Suche nach Schlüsseln im Repo diese Datei nicht meldet.
ATTRAPPE = "AI" + "za" + "Attrappe" + "_0123456789_nur_fuer_tests"


def lade_modul():
    spec = importlib.util.spec_from_file_location("setup_schluessel_test", SKRIPT)
    modul = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(modul)
    return modul


class Umgebung:
    """Temporärer Ordner mit Attrappen für .env und .clasp.json."""

    def __init__(self, env_text=None, clasp=True):
        self.ordner = tempfile.TemporaryDirectory()
        basis = Path(self.ordner.name)
        self.env = basis / "attrappe.env"
        self.clasp = basis / ".clasp.json"
        if env_text is not None:
            self.env.write_text(env_text, encoding="utf-8")
        if clasp:
            self.clasp.write_text(json.dumps({"scriptId": "skript-attrappe", "rootDir": "dist"}), encoding="utf-8")

    def variablen(self):
        return {"HR_ENV_DATEI": str(self.env), "HR_CLASP_DATEI": str(self.clasp)}

    def __enter__(self):
        return self

    def __exit__(self, *args):
        self.ordner.cleanup()


def starte(umgebung):
    """Startet das Skript als eigenen Prozess (nur für Fälle, die vor der Zwischenablage abbrechen)."""
    env = {**os.environ, **umgebung.variablen(), "PYTHONIOENCODING": "utf-8"}
    return subprocess.run(
        [sys.executable, str(SKRIPT)], env=env, input="", capture_output=True, text=True,
        encoding="utf-8", timeout=60,
    )


class AbbruchOhneSchluessel(unittest.TestCase):
    def pruefe_abbruch(self, umgebung, erwartet):
        lauf = starte(umgebung)
        ausgabe = lauf.stdout + lauf.stderr
        self.assertEqual(lauf.returncode, 1, ausgabe)
        self.assertIn("Abbruch:", ausgabe)
        self.assertIn(erwartet, ausgabe)
        self.assertNotIn("Traceback", ausgabe)
        self.assertNotIn(ATTRAPPE, ausgabe)
        self.assertNotIn("Zwischenablage", lauf.stdout)

    def test_datei_fehlt(self):
        with Umgebung(env_text=None) as u:
            self.pruefe_abbruch(u, "fehlt")

    def test_eintrag_fehlt(self):
        with Umgebung(env_text="ANDERER_KEY=xyz\n") as u:
            self.pruefe_abbruch(u, "steht nicht in der Datei")

    def test_eintrag_leer(self):
        with Umgebung(env_text='GEMINI_API_KEY=""\n') as u:
            self.pruefe_abbruch(u, "leer")

    def test_clasp_fehlt_schluessel_bleibt_ungenannt(self):
        with Umgebung(env_text=f"GEMINI_API_KEY={ATTRAPPE}\n", clasp=False) as u:
            self.pruefe_abbruch(u, "scriptId")


class SchluesselNieInDerAusgabe(unittest.TestCase):
    def lauf(self, env_text, fabrik=None):
        modul = lade_modul()
        abgelegt = []
        zwischenablage = fabrik(modul) if fabrik else None
        geleert = []
        ausgabe, fehler = io.StringIO(), io.StringIO()
        with Umgebung(env_text=env_text) as u, \
                mock.patch.dict(os.environ, u.variablen()), \
                mock.patch.object(modul, "zwischenablage", zwischenablage or abgelegt.append), \
                mock.patch.object(modul, "leere_zwischenablage", lambda: geleert.append(True)), \
                mock.patch.object(modul.webbrowser, "open") as browser, \
                mock.patch("builtins.input", lambda *a: ""), \
                contextlib.redirect_stdout(ausgabe), contextlib.redirect_stderr(fehler):
            code = modul.main()
        return code, ausgabe.getvalue() + fehler.getvalue(), abgelegt, geleert, browser

    def test_erfolg(self):
        code, text, abgelegt, geleert, browser = self.lauf(f"GEMINI_API_KEY={ATTRAPPE}\n")
        self.assertEqual(code, 0, text)
        self.assertEqual(abgelegt, [ATTRAPPE])
        self.assertEqual(geleert, [True])
        self.assertNotIn(ATTRAPPE, text)
        self.assertNotIn(ATTRAPPE[:12], text)
        self.assertIn("GEMINI_KEY", text)
        self.assertNotIn(ATTRAPPE, browser.call_args.args[0])

    def test_anfuehrungszeichen_und_export(self):
        code, text, abgelegt, _, _ = self.lauf(f'# Kommentar\nexport GEMINI_API_KEY="{ATTRAPPE}"\n')
        self.assertEqual(code, 0, text)
        self.assertEqual(abgelegt, [ATTRAPPE])
        self.assertNotIn(ATTRAPPE, text)

    def test_fehler_der_zwischenablage(self):
        def fabrik(modul):
            def kaputt(_text):
                raise modul.Abbruch("Die Zwischenablage ließ sich nicht setzen.")
            return kaputt

        code, text, _, geleert, browser = self.lauf(f"GEMINI_API_KEY={ATTRAPPE}\n", fabrik=fabrik)
        self.assertEqual(code, 1)
        self.assertIn("Abbruch:", text)
        self.assertNotIn(ATTRAPPE, text)
        self.assertEqual(geleert, [])
        browser.assert_not_called()

    def test_zwischenablage_bekommt_den_wert_ueber_stdin(self):
        modul = lade_modul()
        with mock.patch.object(modul.subprocess, "run") as run:
            modul.zwischenablage(ATTRAPPE)
        argumente = run.call_args.args[0]
        self.assertFalse(any(ATTRAPPE in a for a in argumente))
        self.assertEqual(run.call_args.kwargs["input"], ATTRAPPE)
        self.assertTrue(run.call_args.kwargs["capture_output"])

    def test_skript_liest_die_env_nur_ueber_den_pfad(self):
        modul = lade_modul()
        with mock.patch.dict(os.environ, {"HR_ENV_DATEI": "x.env"}):
            self.assertEqual(modul.env_datei(), Path("x.env"))


if __name__ == "__main__":
    unittest.main()
