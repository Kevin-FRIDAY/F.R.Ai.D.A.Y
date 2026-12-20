# Friday baut mit Blender, FreeCAD und Godot (v9.3.0)

Nach jedem Bau in der 3D-Werkstatt arbeiten jetzt drei Programme auf dem Mac:

1. **Blender** baut das Modell nach: Blaupause, jeder Bauschritt, fertiges Bild und das Bauvideo mit Kran und Werkzeugen.
2. **FreeCAD** konstruiert dasselbe Modell als echtes CAD-Modell in Millimetern:
   - eine Gruppe je Bauabschnitt, jedes Teil mit Namen (`.FCStd`, in FreeCAD öffnen)
   - `STEP`-Datei für jedes andere CAD-Programm
   - **Maßzeichnung A3**: Ansicht von vorne, Draufsicht, Seitenansicht, Gesamtmaße und Schriftfeld
3. **Godot** macht daraus eine **begehbare Welt**: Du stehst auf deinem Bau (bei der Brücke vorne auf der Fahrbahn) und kannst herumlaufen.

## So siehst du es

Im Blender-Bauraum (Knopf **🎬 Blender** unten rechts) stehen in der Leiste unten neue Kacheln:

- **📐 FreeCAD**: zeigt die Maßzeichnung.
- **🎮 Godot**: startet Godot am Mac. Dann:
  - **W A S D** laufen, **Maus** umsehen, **Leertaste** springen, **Shift** rennen
  - **F** fliegen an/aus (im Flug: Leertaste hoch, C runter)
  - **R** zurück zum Start, **Esc** Maus frei, **Q** beenden

## Wo liegen die Dateien?

Alles in einem Ordner: `~/Friday-Archiv/Blender/<Datum>-<Name>/`

- `freecad/` – `<name>.FCStd`, `<name>-freecad.step`, `<name>-zeichnung.svg`
- `godot/` – das Godot-Projekt (in Godot über „Importieren“ öffnen, `project.godot` wählen)

## Voraussetzungen und Ausschalten

FreeCAD und Godot müssen unter `/Programme` liegen (Werkstatt → 3D-Engine → installieren).
Fehlt eins, baut Friday einfach ohne. Ausschalten: in `server/data/einstellungen.json`
`"freecad": false` oder `"godot": false` eintragen.

Die FreeCAD-Zeichnung ist ein Konzeptmodell: Maße aus dem Bauplan, keine Statik-Berechnung.
