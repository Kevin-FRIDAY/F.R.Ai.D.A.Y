# Anlagen-Planer: Solarpark, Ladepark, Batteriespeicher (v13.1.0)

So wie beim Windpark plant Friday jetzt auch andere Anlagen an einer echten Stelle. Sie sucht mit öffentlichen Daten freie Flächen, rechnet alles durch und zeigt jeden Schritt im Weltgeschehen, während sie davon erzählt. Jede Karte hat einen aufklappbaren **Rechenweg**.

## So sagst du es

| Anlage | Beispiele |
|---|---|
| Solarpark | „Friday, bau mir in Brandenburg einen Solarpark“, „plane einen 100-MW-Solarpark in Deutschland“, „bau hier einen Solarpark“ |
| Ladepark für E-Autos | „bau mir in Leipzig Ladestationen für E-Autos“, „plane hier einen Schnellladepark“ |
| Batteriespeicher | „bau mir einen Batteriespeicher bei Magdeburg“, „plane hier einen Großspeicher“ |

- **„hier“** = die Stelle, die du gerade auf dem Globus oder der 3D-Karte angetippt hast.
- **„in Deutschland“** beim Solarpark: Friday vergleicht 10 Regionen und nimmt die sonnigste.
- Ohne Ort nimmt der Ladepark/Speicher dein Zuhause (Einstellungen → Profil → Stadt).
- „Was kannst du planen?“ zählt alle Planer auf.

## Was Friday rechnet

**Solarpark:** Bestand aus OpenStreetMap → Sonne (ein ganzes Wetterjahr, Stunde für Stunde) → Flächensuche auf 10.000 Feldern à 100 m (Acker/Wiese ja; Wohngebiet, Wald, Wasser, Schutzgebiet, zu steil nein; Abstand zu Häusern, Autobahn, Bahn) → beste zusammenhängende Fläche → 5.400 Varianten (Ausrichtung, Neigung, Ost-West, Reihenabstand, Modultyp, Wechselrichter-Verhältnis) mit Reihenschatten → **Gestell-Test** bei Sturm und Schnee nach Eurocode (das zu leichte Profil versagt rot, das gewählte hält grün) → Netzanschluss und Umspannwerk → Kosten und Strompreis → Strom im Jahr, Haushalte, CO₂.

**Ladepark:** vorhandene Ladesäulen → Nachfrage (Verkehr, E-Auto-Anteil, Tagesgang) → Suche nach Parkplätzen an Hauptstraßen, Supermärkten, Tankstellen → 210 Varianten (Zahl × Leistung, Netzanschluss, Pufferspeicher) mit Warteschlangen-Simulation über 4 Wochen → **Trafo-Test** bei 35 °C und Kabel mit Spannungsfall → Kosten, Einnahmen, Amortisation.

**Batteriespeicher:** Umspannwerke in der Nähe → echte Strompreise (Energy-Charts, Stunde für Stunde) → Fläche nahe am Umspannwerk → 80 Varianten (Leistung, Dauer, Zellchemie, Zyklen), jeder Tag wird gehandelt (billig laden, teuer verkaufen) → **Hitze-Test** der Container-Kühlung bei 38 °C → Kosten, Erlös, Kapitalwert.

## Quellen

OpenStreetMap (Overpass), Open-Meteo (ERA5-Wetterjahr), AWS Terrain Tiles (Höhen und Hangneigung), Photon (Ortsnamen), Energy-Charts (Strompreise), Esri-Satellitenbild für die Nahansicht. Normen: DIN EN 1991-1-4/NA (Wind), 1991-1-3/NA (Schnee), IEC 60076-7 (Trafo), VDE 0276-603 (Kabel). Kosten: Richtwerte Deutschland 2025.

Ohne Internet rechnet Friday mit Ersatzdaten und sagt dir das auf der Karte.

## Für später

Ein neuer Planer ist eine Datei in `server/src/planer/` mit `erkenne(text)` und `planen({ ort })`, eingetragen in `server/src/anlagenplaner.js`. Der gemeinsame Kern (`planer/kern.js`, `planer/landraster.js`) liefert Ort, Gelände, Flächenraster, Wetter, Normen und Kosten.
