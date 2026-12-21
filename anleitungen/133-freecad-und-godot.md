# Friday baut mit Blender, FreeCAD und Godot (v9.3.0)

Nach jedem Bau in der 3D-Werkstatt arbeiten jetzt drei Programme auf dem Mac:

1. **Blender** baut das Modell nach: Blaupause, jeder Bauschritt, fertiges Bild und das Bauvideo mit Kran und Werkzeugen.
2. **FreeCAD** konstruiert dasselbe Modell als echtes CAD-Modell in Millimetern:
   - eine Gruppe je Bauabschnitt, jedes Teil mit Namen (`.FCStd`, in FreeCAD öffnen)
   - `STEP`-Datei für jedes andere CAD-Programm
   - **Maßzeichnung A3**: Ansicht von vorne, Draufsicht, Seitenansicht, Gesamtmaße und Schriftfeld
3. **Godot** macht daraus eine **begehbare Welt**: Du stehst auf deinem Bau (bei der Brücke vorne auf der Fahrbahn) und kannst herumlaufen.

## Alles Hand in Hand

Du sagst nur, was du willst, z. B. „Friday, baue mir eine 4-Zimmer-Wohnung mit 105 qm“. Dann läuft alles von selbst,
in der Werkstatt, ohne dass sich ein Extra-Fenster öffnet. Friday erklärt jeden Schritt und baut ihn, während sie spricht:

1. Grundriss mit allen Räumen
2. Wände und Fenster
3. Räume und Türen, mit Küche, Bad und Möbeln
4. Wasser und Abwasser
5. Strom
6. Fußbodenheizung
7. Treppenhaus
8. „Fertig, Chef. Hier ist deine 4-Zimmer-Wohnung mit 105 Quadratmetern.“

Erst wenn Friday einen Schritt erklärt hat, kommt der nächste. Das gilt für jeden Bau (Häuser, Brücken, Autos …).
Im Hintergrund arbeiten Blender, FreeCAD und Godot mit. Ihre Ergebnisse findest du im Blender-Bauraum
(Knopf **🎬 Blender** unten rechts), die Maßzeichnung in der Kachel **📐 FreeCAD**.

Die Godot-Welt liegt fertig im Archiv. Wer will, öffnet sie selbst in Godot
(Importieren → `project.godot`), Steuerung: W A S D laufen, Maus umsehen, F fliegen, Q beenden.

## Wo liegen die Dateien?

Alles in einem Ordner: `~/Friday-Archiv/Blender/<Datum>-<Name>/`

- `freecad/` – `<name>.FCStd`, `<name>-freecad.step`, `<name>-zeichnung.svg`
- `godot/` – die begehbare Godot-Welt

## Voraussetzungen und Ausschalten

FreeCAD und Godot müssen unter `/Programme` liegen (Werkstatt → 3D-Engine → installieren).
Fehlt eins, baut Friday einfach ohne. Ausschalten: in `server/data/einstellungen.json`
`"freecad": false` oder `"godot": false` eintragen.

Die FreeCAD-Zeichnung ist ein Konzeptmodell: Maße aus dem Bauplan, keine Statik-Berechnung.
