"""Gemini-Schlüssel in die Zwischenablage legen, ohne ihn anzuzeigen (Plan P6).

Liest GEMINI_API_KEY aus der .env des ELP-Projekts, legt ihn in die Zwischenablage,
öffnet die Projekteinstellungen des Skripts und leert die Zwischenablage nach Enter.
Der Schlüssel wird nie ausgegeben, protokolliert oder gespeichert; auch Fehlermeldungen
nennen ihn nicht.

Pfade lassen sich für Tests überschreiben:
  HR_ENV_DATEI    statt der .env des ELP-Projekts
  HR_CLASP_DATEI  statt server/.clasp.json
"""
import json
import os
import subprocess
import sys
import webbrowser
from pathlib import Path

ENV_STANDARD = Path(r"C:\Claude Projekte\elearning-production-network\.env")
CLASP_STANDARD = Path(__file__).with_name(".clasp.json")
NAME = "GEMINI_API_KEY"


class Abbruch(Exception):
    """Sauberer Abbruch mit einer Meldung, die den Schlüssel nie enthält."""


def env_datei() -> Path:
    return Path(os.environ.get("HR_ENV_DATEI") or ENV_STANDARD)


def clasp_datei() -> Path:
    return Path(os.environ.get("HR_CLASP_DATEI") or CLASP_STANDARD)


def lies_schluessel(pfad: Path) -> str:
    if not pfad.is_file():
        raise Abbruch(f"Die Datei mit dem Schlüssel fehlt: {pfad}")
    try:
        text = pfad.read_text(encoding="utf-8")
    except (OSError, UnicodeDecodeError):
        raise Abbruch(f"Die Datei mit dem Schlüssel ließ sich nicht lesen: {pfad}") from None
    for zeile in text.splitlines():
        zeile = zeile.strip()
        if zeile.startswith("export "):
            zeile = zeile[len("export "):].lstrip()
        if zeile.startswith(f"{NAME}="):
            wert = zeile.split("=", 1)[1].strip().strip('"').strip("'").strip()
            if not wert:
                raise Abbruch(f"{NAME} ist in der Datei leer.")
            if any(z.isspace() for z in wert):
                raise Abbruch(f"{NAME} enthält Leerzeichen und sieht nicht wie ein Schlüssel aus.")
            return wert
    raise Abbruch(f"{NAME} steht nicht in der Datei.")


def lies_script_id(pfad: Path) -> str:
    try:
        script_id = json.loads(pfad.read_text(encoding="utf-8"))["scriptId"]
    except (OSError, ValueError, KeyError, TypeError):
        raise Abbruch(
            "server/.clasp.json fehlt oder hat keine scriptId. Das Skript im Hauptordner des Projekts starten."
        ) from None
    if not isinstance(script_id, str) or not script_id:
        raise Abbruch("server/.clasp.json hat keine scriptId.")
    return script_id


def zwischenablage(text: str) -> None:
    """Übergibt den Text über stdin, nie als Befehlsargument (sonst stünde er in der Prozessliste)."""
    try:
        subprocess.run(
            ["powershell", "-NoProfile", "-Command", "$input | Set-Clipboard"],
            input=text, text=True, check=True, capture_output=True,
        )
    except (OSError, subprocess.CalledProcessError):
        raise Abbruch("Die Zwischenablage ließ sich nicht setzen.") from None


def leere_zwischenablage() -> None:
    try:
        subprocess.run(
            ["powershell", "-NoProfile", "-Command", "Set-Clipboard -Value ' '"],
            check=True, capture_output=True,
        )
    except (OSError, subprocess.CalledProcessError):
        raise Abbruch("Die Zwischenablage ließ sich nicht leeren. Bitte von Hand etwas anderes kopieren.") from None


def main() -> int:
    try:
        script_id = lies_script_id(clasp_datei())
        schluessel = lies_schluessel(env_datei())
        zwischenablage(schluessel)
        del schluessel
    except Abbruch as grund:
        print(f"Abbruch: {grund}", file=sys.stderr)
        return 1
    try:
        webbrowser.open(f"https://script.google.com/home/projects/{script_id}/settings")
        print("Der Schlüssel liegt in der Zwischenablage.")
        print("Im Browser ganz unten bei „Skripteigenschaften“: „Skripteigenschaften bearbeiten“,")
        print("dann „Skripteigenschaft hinzufügen“. Attribut GEMINI_KEY, Wert mit Strg+V einfügen,")
        print("„Skripteigenschaften speichern“.")
        try:
            input("Danach hier Enter drücken (die Zwischenablage wird geleert) ...")
        except (EOFError, KeyboardInterrupt):
            print()
        leere_zwischenablage()
    except Abbruch as grund:
        print(f"Abbruch: {grund}", file=sys.stderr)
        return 1
    print("Zwischenablage geleert. Falls der Verlauf (Win+V) an ist, dort den Eintrag löschen.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
