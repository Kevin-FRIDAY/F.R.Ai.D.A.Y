# 3D-Engine (v2.6.0)

> Seit v2.9.0 sind es 70 Programme, siehe [91-3d-engine-70.md](91-3d-engine-70.md).

In der Werkstatt oben rechts: **⚙ 3D-Engine**. Dort gibt es drei Reiter: Projekte, 30 Programme, Programm-Auswahl.

## So benutzt du sie
1. In der Werkstatt etwas bauen lassen (z. B. „bau mir eine Turbine“).
2. 3D-Engine → **Aktuelles Werkstatt-Modell als Projekt übernehmen**. Friday rechnet sofort das CAD-Modell und prüft es.
3. Weitere Knöpfe: Festigkeit (FEM), Netzprüfung, OpenSCAD-Gegenprobe, 3D-Druck (G-Code), Blender, FreeCAD.

Sprache: „Welche 3D-Programme habe ich?“, „Speichere das als Projekt“, „Berechne die Festigkeit“, „Mach mir G-Code“, „Öffne das in Blender“.

Projekte liegen auf dem Mac in `~/Friday-Werkstatt/Projekte/` (Ordner modell, teile, zeichnungen, export, simulation, versionen). Jede Änderung wird als Version gesichert.

**Wichtig:** Alle Ergebnisse sind rechnerische Prüfungen. Friday gibt nie ein sicherheitskritisches Bauteil frei. Eine Festigkeitsrechnung wird nur gemeldet, wenn vorher die Prüfrechnung (Balken mit bekannter Lösung) unter 5 % Abweichung liegt.

## Prüftabelle der 30 Programme (Stand 2. Dezember 2026)

| Nr | Programm | Mac | Kosten | Was Friday damit macht |
|---|---|---|---|---|
| 1 | Blender | ja | kostenlos | Friday öffnet das Modell ohne Fenster in Blender, speichert .blend, FBX und OBJ und rendert ein Vorschaubild. |
| 2 | Autodesk Fusion | ja | Abo; kostenlos nur „Personal Use“ (eingeschränkt, nicht-kommerziell) | Friday erkennt Fusion und öffnet die STEP-Datei darin. |
| 3 | FreeCAD | ja | kostenlos | Friday wandelt das Modell ohne Fenster in ein FreeCAD-Dokument (.FCStd) und IGES um und prüft es mit dem FreeCAD-Kern. |
| 4 | Onshape | Browser | Free-Plan (Dokumente öffentlich), sonst Abo | Nicht eingebaut. Hochladen würde deine Konstruktion in die Cloud schicken – nur mit deiner Freigabe und API-Schlüssel. |
| 5 | OpenSCAD | ja | kostenlos | Friday schreibt den Bauplan als OpenSCAD-Skript, rechnet ihn mit OpenSCAD nach und vergleicht die Maße (Gegenprobe). |
| 6 | Rhino 3D / Grasshopper | ja | Kauflizenz (90 Tage Testversion) | Friday erkennt Rhino und öffnet STEP/IGES darin. |
| 7 | SketchUp | ja | Abo (SketchUp Free nur im Browser) | Friday erkennt SketchUp und öffnet Dateien darin. |
| 8 | SolidWorks | nein | Kauf/Abo | Läuft nicht auf macOS (nur Windows, auf dem Mac nur über eine Windows-VM). |
| 9 | OpenFOAM | eingeschränkt | kostenlos | Noch nicht eingebaut: offiziell nur für Linux, auf dem Mac nur über Docker oder Community-Builds. Strömung rechnet Friday deshalb noch nicht. |
| 10 | CalculiX | ja | kostenlos | Friday vernetzt ein Bauteil mit Gmsh und rechnet Verformung und Spannung mit CalculiX (Kragarm-Lastfall). Vorher prüft Friday den Rechner an einem Balken mit bekannter Lösung. |
| 11 | SimScale | Browser | Community-Plan kostenlos (Projekte öffentlich), API nur in Bezahlplänen | Nicht eingebaut (Cloud, Daten verlassen den Mac). |
| 12 | Gazebo Sim | eingeschränkt | kostenlos | Noch nicht eingebaut: macOS wird nur eingeschränkt unterstützt (Homebrew-Tap osrf/simulation). |
| 13 | KiCad | ja | kostenlos | Friday erkennt KiCad und öffnet es. Schaltpläne/Platinen zeichnest du selbst; automatische Prüfungen per kicad-cli folgen. |
| 14 | LTspice | ja | kostenlos | Friday erkennt LTspice und öffnet es. |
| 15 | QElectroTech | ja | kostenlos | Friday erkennt QElectroTech und öffnet es. Nicht in Homebrew – Installation von der Herstellerseite. |
| 16 | PrusaSlicer | ja | kostenlos | Friday skaliert das Modell aufs Druckbett, erzeugt echten G-Code und liest Druckzeit und Filament aus. |
| 17 | UltiMaker Cura | ja | kostenlos | Friday erkennt Cura und öffnet das Druckmodell darin. |
| 18 | MeshLab | ja | kostenlos | Friday prüft das Dreiecksnetz mit PyMeshLab (offene Kanten, Löcher, nicht-mannigfaltige Kanten) und speichert eine reparierte Fassung. |
| 19 | Meshy AI | Browser | Credits/Abo, kleines Gratis-Kontingent | Nicht eingebaut: Text/Bilder gehen an einen Cloud-Dienst und kosten Credits – nur mit deiner Freigabe und eigenem API-Schlüssel. |
| 20 | Tripo AI | Browser | Credits/Abo, kleines Gratis-Kontingent | Nicht eingebaut: Cloud-KI, nur mit deiner Freigabe und eigenem API-Schlüssel. |
| 21 | Unreal Engine 5 | ja | kostenlos bis 1 Mio. $ Umsatz | Friday erkennt den Epic Games Launcher/Unreal Editor und öffnet ihn. Braucht sehr viel Speicher (über 50 GB) und Xcode. |
| 22 | Godot Engine | ja | kostenlos | Friday erkennt Godot und öffnet es. Fridays GLB-Dateien lassen sich direkt in Godot importieren. |
| 23 | CadQuery | ja | kostenlos | Fridays CAD-Kern: macht aus dem Bauplan echte Volumenkörper und exportiert STEP, STL, 3MF, GLB, OBJ, PLY, IGES, BREP, SVG-Ansichten, DXF-Schnitt, Stückliste und Prüfbericht. |
| 24 | build123d | ja | kostenlos | Installiert, aber die verfügbare Version passt nicht zum OpenCascade-Kern von CadQuery 2.8 (Importfehler). Bräuchte eine eigene Python-Umgebung. |
| 25 | Houdini | ja | Apprentice kostenlos (nicht-kommerziell), sonst Abo | Friday erkennt Houdini und öffnet es. |
| 26 | ZBrush | ja | Maxon-Abo | Friday erkennt ZBrush und öffnet es. |
| 27 | Substance 3D Painter | ja | Adobe-Abo | Friday erkennt Substance Painter und öffnet es. |
| 28 | SolveSpace | ja | kostenlos | Friday erkennt SolveSpace und öffnet es. |
| 29 | Tinkercad | Browser | kostenlos mit Autodesk-Konto | Nur im Browser. Fridays STL/OBJ kannst du dort selbst importieren. |
| 30 | LibreCAD | ja | kostenlos | Friday erkennt LibreCAD und öffnet den DXF-Schnitt darin. Das Homebrew-Paket ist gesperrt (Apple-Prüfung) – Installation von der Herstellerseite. |
