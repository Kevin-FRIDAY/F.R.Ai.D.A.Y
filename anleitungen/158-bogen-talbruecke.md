# Echte Ingenieur-Rechnung beim Bauen + Bogen-Talbrücke (v12.9.0)

Friday rechnet jetzt alles, was sie auf der Karte baut, wie ein Statiker durch: Lasten, Maße und Stabilität.
Jedes Bauteil bekommt einen **Nachweis** (wie viel Prozent es von dem trägt, was es tragen kann).
Hält etwas nicht (über 100 %), **verstärkt Friday es selbst** und rechnet neu, bis alles hält.
Im Fenster steht dann unter „Nachweise“ jede Zahl und unter „Verstärkt“, was sie ändern musste.

## Was gerechnet wird

| Bau | Nachweise |
|---|---|
| Hochhaus / Mehrfamilienhaus | Stützen (Druck + Knicken), Betonkern (Druck und Zug bei Sturm), Schwanken oben (höchstens Höhe/500), Kippen, Pfähle; Wind nach Höhe und Windzone, Eigenfrequenz, ab 150 m Schwingungstilger, bei sehr hohen Türmen Outrigger-Geschosse |
| Talbrücke | jeder Pfeiler einzeln (Druck, Knicken, Sturm quer), Pfähle nach Baugrund, Überbau (Druck in der Fahrbahnplatte, Spannstahl) |
| Bogen-Talbrücke | dazu Bogen (Druck im Beton) und Kämpfer (Pressung auf den Fels) |
| Balken- und Holzbrücke | Hauptträger (Biegung, Durchbiegung unter Verkehr), Lager und Bolzen |

Normen dahinter (vereinfacht): EN 1990, EN 1991 (Nutzlasten, Wind, Verkehr), EN 1992 (Beton), EN 1993 (Stahl), EN 1995 (Holz), EN 1997 (Pfähle).
Den Baugrund schätzt Friday aus der Lage (Mittelgebirge = Fels, Küste/Aue = weicher Boden). Vor einem echten Bau wird gebohrt.

## Bogen-Talbrücke

Über einem tiefen Tal plant Friday eine Bogenbrücke, zeigt dabei die Pläne und erzählt dazu, und baut sie dann Schritt für Schritt an die echte Stelle.

## So geht's

1. Markier die Stelle in Google Maps (oder flieg in der 3D-Karte hin), mitten ins Tal.
2. Sag: **„Friday, plane hier eine Brücke“** oder **„bau mir da eine Talbrücke“**.

Ist das Tal mindestens 50 Meter tief, wird es eine Bogen-Talbrücke, auch wenn unten ein Fluss fließt
(zum Beispiel die Lenne). Bei flachen Flüssen bleibt alles wie bisher.

## Was Friday macht

1. **Scan**: Raster über die Stelle, Geländemodell in 8 Richtungen (je 1,6 km, alle 25 m).
2. **Planmappe** (5 Blätter, Friday erzählt zu jedem):
   - Geländeschnitt: Talbreite von Hang zu Hang, Höhe, Kämpfer in m NN, Hangneigung, Stationierung
   - Bogen und Lasten: Eigengewicht, Verkehr (Lastmodell 1, 30 t je Achse), Bogenschub H, Kämpferkraft N, Ausnutzung des Betons
   - Gründung: Bohrpfähle (im Fels verrohrt gebohrt, Rammen geht dort nicht), Pfahlkopfplatte, Stahlkorb, hohler Pfeiler, Lager
   - Pfeiler einzeln: jeder Pfeiler mit Höhe, Querschnitt, Last, Knicken, Sturm und Pfählen
   - Überbau und Mengen: Hohlkasten, Taktschiebeverfahren, Temperatur (im Sommer x cm länger), Beton, Stahl, Kosten, Bauzeit
3. **Bau in 3D**: Gründung → Bogen von beiden Hängen → Bogenschluss → Pfeiler → Widerlager → Hohlkasten in Takten rübergeschoben → Fahrbahn.
4. Am Ende alle Zahlen, wie viele Nachweise halten (und welcher am knappsten ist) und die Frage: **„Soll ich die Planmappe fürs Straßenbauamt fertig machen?“**

## Befehle danach

- **„Ja“** → Planmappe (5 SVG-Blätter), Anschreiben ans Straßenbauamt und alle Zahlen landen in
  `~/Friday-Archiv/Bauplaene/<Datum> <Name>/`. Anrufen und abschicken machst du selbst.
- **„Bauherrenmodus“** oder **„zeig mir die Brücke von unten“** → Blick vom Talgrund hoch, Abendlicht.
- **„Zeig mir die Planmappe“** → Blätter durchblättern (Pfeiltasten, Wischen, Tippen).
- Im Fenster: Knöpfe **📐 Planmappe** und **🏞 Bauherrenmodus**, die kleinen Blätter sind antippbar.

## Woher die Zahlen kommen

- Gelände: Copernicus-Höhenmodell (Open-Meteo), Wege/Flüsse: OpenStreetMap
- Lasten nach DIN EN 1991-2, Beton C50/60 nach DIN EN 1992, Bohrpfähle nach DIN EN 1997 (Teilsicherheit 1,4)
- Der Baugrund wird aus der Lage geschätzt (Mittelgebirge mit tiefem Tal = Fels)
