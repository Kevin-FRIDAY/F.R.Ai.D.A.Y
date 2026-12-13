# Bau-Kacheln (Auto-Studio, Sportwagen bauen, Flugzeug bauen, Zerlege-Labor, 3D-Engine (CAD))

- **Was war das?** Fünf Kacheln im Werkzeug-Menü unter BAU, neben der Werkstatt-Zentrale.
- **Entfernt am / in Version:** 13.12.2026, v6.2.0
- **Warum?** Kevin: „Alles fliegt raus, was rot markiert ist, und fügst alles in die Zentralwerkstatt hinzu. Das heißt, dass alles über Sprache geht.“ Die Funktionen gibt es weiter, per Sprache in der Werkstatt-Zentrale:
  - „Friday, bau mir eine Wohnung mit 80 Quadratmetern“ / „… ein Einfamilienhaus“ → Reiter Haus
  - „Zeig mir die BMW-M-Modelle“, „Bau mir einen Audi RS 6“ → Reiter Auto-Studio
  - „Bau mir einen Sportwagen / ein Flugzeug / einen Kampfjet / ein Schiff“ → Reiter 3D-Werkstatt
  - „Bau mir eine Turbine / ein Solarmodul / einen Akkuschrauber“ → Konstruktionsmodell in der 3D-Werkstatt; „Speichere das als Projekt“ und „Öffne die 3D-Engine“ → Reiter 3D-Engine
  - „Zerleg das“ → zerlegt, was gerade auf dem Tisch steht; „Zerleg den Motor“, „Explosionsansicht vom Triebwerk“, „Öffne das Zerlege-Labor“ → Zerlege-Labor. Neuer Reiter „Zerlegen“ in der Leiste.
- **Dateien:** Keine Datei gelöscht, nur fünf Zeilen in `dashboard/modi-daten.js`. Die Zeilen liegen in `dateien/dashboard/modi-daten-bau-kacheln.js`.
- **Hing zusammen mit:** `FridayStudio` (dashboard/autostudio.js), `FridayZerlege` (dashboard/zerlegelabor.js), `FridayEngine3d` (dashboard/engine3d.js). Alles ist noch da.

## Zurückholen

1. Im Friday-Ordner: `git apply -R extras/ausgebaut/bau-kacheln/rueckbau.patch` (klappt, solange modi-daten.js sich nicht stark geändert hat; sonst die fünf Zeilen aus `dateien/dashboard/modi-daten-bau-kacheln.js` von Hand unter „Werkstatt (3D)“ einsetzen).
2. Neue Version, testen, PR.

Code-Stand vor dem Entfernen: [ansehen](https://github.com/kevin-friday/f.r.ai.d.a.y/tree/923902a)
