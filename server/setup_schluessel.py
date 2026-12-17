"""Gemini-Schlüssel in die Zwischenablage legen, ohne ihn anzuzeigen (Plan P6).

Liest GEMINI_API_KEY aus der .env des ELP-Projekts, legt ihn in die Zwischenablage,
öffnet die Projekteinstellungen des Skripts und leert die Zwischenablage nach Enter.
Der Schlüssel wird nie ausgegeben, protokolliert oder gespeichert.
"""
import json
import subprocess
import sys
import webbrowser
from pathlib import Path

ENV = Path(r"C:\Claude Projekte\elearning-production-network\.env")
CLASP = Path(__file__).with_name(".clasp.json")


def lies_schluessel() -> str:
    for zeile in ENV.read_text(encoding="utf-8").splitlines():
        zeile = zeile.strip()
        if zeile.startswith("GEMINI_API_KEY="):
            return zeile.split("=", 1)[1].strip().strip('"').strip("'")
    sys.exit("GEMINI_API_KEY nicht in der .env gefunden.")


def zwischenablage(text: str) -> None:
    subprocess.run(
        ["powershell", "-NoProfile", "-Command", "$input | Set-Clipboard"],
        input=text, text=True, check=True,
    )


def main() -> None:
    schluessel = lies_schluessel()
    script_id = json.loads(CLASP.read_text(encoding="utf-8"))["scriptId"]
    zwischenablage(schluessel)
    del schluessel
    webbrowser.open(f"https://script.google.com/home/projects/{script_id}/settings")
    print("Der Schlüssel liegt in der Zwischenablage.")
    print("Im Browser: Skripteigenschaften bearbeiten -> Eigenschaft hinzufügen,")
    print("Attribut GEMINI_KEY, Wert mit Strg+V einfügen, speichern.")
    input("Danach hier Enter drücken (die Zwischenablage wird geleert) ...")
    subprocess.run(["powershell", "-NoProfile", "-Command", "Set-Clipboard -Value ' '"], check=True)
    print("Zwischenablage geleert. Falls der Verlauf (Win+V) an ist, dort den Eintrag löschen.")


if __name__ == "__main__":
    main()
