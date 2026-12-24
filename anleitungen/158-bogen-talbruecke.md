# Bogen-Talbrücke wie ein Ingenieurbüro (v12.9.0)

Nach Kevins Video „Jarvis hat Bauingenieure ersetzt“: Friday plant über einem tiefen Tal eine Bogenbrücke,
zeigt dabei die Pläne und erzählt dazu, und baut sie dann Schritt für Schritt an die echte Stelle.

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
   - Pfeiler einzeln: jeder Pfeiler mit Höhe, Querschnitt, Last und Pfählen
   - Überbau und Mengen: Hohlkasten, Taktschiebeverfahren, Temperatur (im Sommer x cm länger), Beton, Stahl, Kosten, Bauzeit
3. **Bau in 3D**: Gründung → Bogen von beiden Hängen → Bogenschluss → Pfeiler → Widerlager → Hohlkasten in Takten rübergeschoben → Fahrbahn.
4. Am Ende alle Zahlen und die Frage: **„Soll ich die Planmappe fürs Straßenbauamt fertig machen?“**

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
