# 112 · Bauen, Zerlegen und CAD nur noch per Sprache in der Werkstatt-Zentrale (ab v6.2.0)

Im Werkzeug-Menü unter **BAU** sind die Kacheln „Auto-Studio“, „Sportwagen bauen“,
„Flugzeug bauen“, „Zerlege-Labor“ und „3D-Engine (CAD)“ weg. Übrig ist die
**Werkstatt-Zentrale**. Alles andere sagst du einfach, und Friday baut es dort.
Die alten Kacheln liegen in `extras/ausgebaut/bau-kacheln/`.

## Was du sagst

| Du sagst | Was passiert | Reiter oben |
|---|---|---|
| „Friday, bau mir eine Wohnung mit 80 Quadratmetern“ | Wohnung mit Grundriss, Möbeln, Leitungen | 🏠 Haus |
| „Bau mir ein Einfamilienhaus / Mehrfamilienhaus mit 4 Etagen“ | Haus mit Etagen | 🏠 Haus |
| „Zeig mir die Wohnung von innen“, „Nächster Raum“ | Rundgang | 🏠 Haus |
| „Zeig mir die BMW-M-Modelle“, „Bau mir einen Audi RS 6“ | Auto im Studio | 🏁 Autos |
| „Bau mir einen Sportwagen / ein Flugzeug / einen Kampfjet / ein Schiff“ | 3D-Modell, ohne Guthaben | 🧊 3D |
| „Bau mir eine Turbine / ein Solarmodul / einen Akkuschrauber“ | Konstruktionsmodell mit Maßen | 🧊 3D |
| „Zerleg das“ | Was gerade auf dem Tisch steht (Turbine, Haus, Auto …), fliegt auseinander | 🔧 Zerlegen |
| „Zerleg den Motor“, „Explosionsansicht vom Triebwerk“, „Öffne das Zerlege-Labor“ | Zerlege-Labor mit V8, Triebwerk, Getriebe, PC … | 🔧 Zerlegen |
| „Nimm die Räder raus“, „Bau alles wieder zusammen“ | Beim Zerlegen | 🔧 Zerlegen |
| „Speichere das als Projekt“, „Öffne die 3D-Engine“ | CAD-Projekt am Mac (FreeCAD, Blender …) | ⚙ Engine |
| „Öffne die Werkstatt-Zentrale“ | Zentrale auf dem letzten Reiter | – |

Neu ist der Reiter **🔧 Zerlegen** in der Leiste oben. Antippen zerlegt das Modell auf
dem Tisch. Steht nichts da, geht das Zerlege-Labor auf.

## Zurückholen

`git apply -R extras/ausgebaut/bau-kacheln/rueckbau.patch`, dann neue Version und PR.
