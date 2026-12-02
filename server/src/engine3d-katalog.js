// FRIDAY 3D-Werkstatt · Integrationskatalog (Master-Integrationsliste v1.0, 70 Einträge)
// Übernommen aus dem Beitrag „3D-Werkstatt · Master-Integrationsliste“ (friday-beitraege, PR #1, MIT-Lizenz,
// eingereicht von Vibe Code / Mistral im Auftrag von Kevin). engine3d.js nimmt daraus die Programme 31–70;
// die ersten 30 bleiben in engine3d.js maßgeblich. Ehrlich: Der Katalog behauptet nichts, was nicht geprüft ist.
//
// Statuswerte (friday):
//   "rechnet"           = Friday steuert das Programm selbst und rechnet echt (nur nach Einzelnachweis)
//   "oeffnen"           = Friday erkennt die Installation und öffnet Dateien darin
//   "konto"             = Cloud/Konto/API-Schlüssel nötig – nur mit ausdrücklicher Benutzerfreigabe
//   "browser"           = läuft nur im Browser
//   "nicht_mac"         = läuft nicht auf macOS
//   "eingeschraenkt"    = auf dem Mac nur über Umwege (Docker, Wine, Selbstbau)
//   "nicht_kompatibel"  = installiert, aber derzeit nicht nutzbar
// mac: "ja" | "nein" | "browser" | "eingeschraenkt"

const BEREICHE = [
  "3D-Modellierung & CAD",
  "Maschinenbau & Simulation",
  "Elektronik & Elektrotechnik",
  "3D-Druck & Fertigung",
  "KI-3D & Visualisierung",
  "Spezialwerkzeuge",
  "Fahrzeug- & Verkehrssimulation",
  "Luftfahrt & Aerodynamik",
  "Robotik & Automatisierung",
  "3D-Scanning & Rekonstruktion",
  "Werkstoffe & Materialdaten",
  "Architektur, BIM & Gebäudetechnik",
];

const P = (nr, id, name, bereich, eintrag) => ({ nr, id, name, bereich: BEREICHE[bereich], ...eintrag });

export const PROGRAMME = [
  // ---- 1 · 3D-Modellierung und CAD (Nr. 1–15)
  P(1, "blender", "Blender", 0, {
    aufgabe: "3D-Modellierung, Animation, Rendering, Geometrie",
    integration: "Python API (bpy), Kommandozeile ohne Fenster (-b)",
    url: "https://www.blender.org/", lizenz: "GPL (Open Source)", kosten: "kostenlos", mac: "ja", friday: "rechnet",
    kann: "Öffnet Modelle ohne Fenster, speichert .blend/FBX/OBJ/GLB und rendert Vorschaubilder.",
    automatisierung: "Python (bpy), CLI (-b)", formate: ["BLEND", "FBX", "OBJ", "GLB", "STL", "PLY"],
    erkennung: { app: ["^Blender\\.app$"] }, install: { art: "cask", paket: "blender", groesse: "ca. 1 GB" },
  }),
  P(2, "fusion", "Autodesk Fusion", 0, {
    aufgabe: "CAD, Maschinenbau, Baugruppen",
    integration: "API / Skripte (nur innerhalb der laufenden App)",
    url: "https://www.autodesk.com/products/fusion", lizenz: "proprietär", kosten: "Abo; kostenlos nur „Personal Use“ (eingeschränkt)", mac: "ja", friday: "oeffnen",
    kann: "Erkennt Fusion und öffnet STEP-Dateien darin. Skript-Automatisierung läuft nur in der App.",
    automatisierung: "Python-API als Add-in in der App, keine CLI", formate: ["F3D", "STEP", "IGES", "STL", "3MF", "OBJ", "DXF"],
    erkennung: { app: ["^Autodesk Fusion.*\\.app$", "^Fusion 360\\.app$"] }, konto: "Autodesk-Konto nötig",
  }),
  P(3, "freecad", "FreeCAD", 0, {
    aufgabe: "Parametrisches CAD, technische Zeichnungen",
    integration: "Python API, freecadcmd ohne Fenster",
    url: "https://www.freecad.org/", lizenz: "LGPL (Open Source)", kosten: "kostenlos", mac: "ja", friday: "rechnet",
    kann: "Wandelt Modelle ohne Fenster in FreeCAD-Dokumente (.FCStd) und IGES um und prüft sie mit dem FreeCAD-Kern.",
    automatisierung: "Python (freecadcmd)", formate: ["FCStd", "STEP", "IGES", "STL", "OBJ", "DXF", "SVG", "IFC"],
    erkennung: { app: ["^FreeCAD.*\\.app$"] }, install: { art: "cask", paket: "freecad", groesse: "ca. 1,5 GB" },
  }),
  P(4, "onshape", "Onshape", 0, {
    aufgabe: "Browser-CAD, Baugruppen, Zusammenarbeit",
    integration: "REST API",
    url: "https://www.onshape.com/", lizenz: "proprietär (Cloud)", kosten: "Free-Plan (Dokumente öffentlich), sonst Abo", mac: "browser", friday: "konto",
    kann: "Nicht eingebaut. Hochladen schickt Konstruktionen in die Cloud – nur mit Freigabe und API-Schlüssel.",
    automatisierung: "REST-API mit API-Schlüssel", formate: ["STEP", "Parasolid", "STL", "IGES"], konto: "Onshape-Konto + API-Schlüssel",
  }),
  P(5, "openscad", "OpenSCAD", 0, {
    aufgabe: "Codebasierte 3D-Konstruktion",
    integration: "CLI / Skripte (openscad -o)",
    url: "https://openscad.org/", lizenz: "GPL (Open Source)", kosten: "kostenlos", mac: "ja", friday: "rechnet",
    kann: "Schreibt den Bauplan als OpenSCAD-Skript, rechnet ihn nach und vergleicht die Maße (Gegenprobe).",
    automatisierung: "Kommandozeile (openscad -o)", formate: ["SCAD", "STL", "3MF", "OFF", "DXF", "SVG"],
    erkennung: { app: ["^OpenSCAD.*\\.app$"] }, install: { art: "cask", paket: "openscad@snapshot", groesse: "ca. 100 MB" },
    hinweis: "Die alte Stable 2021.01 ist in Homebrew gesperrt, darum der aktuelle Entwicklungsstand.",
  }),
  P(6, "rhino", "Rhino 3D / Grasshopper", 0, {
    aufgabe: "Komplexe und parametrische Geometrien",
    integration: "Plugins / Skripte (RhinoCommon/Python nur in Rhino)",
    url: "https://www.rhino3d.com/", lizenz: "proprietär", kosten: "Kauflizenz (90 Tage Testversion)", mac: "ja", friday: "oeffnen",
    kann: "Erkennt Rhino und öffnet STEP/IGES darin. Rhino.Compute läuft nur unter Windows.",
    automatisierung: "RhinoCommon/Python in Rhino", formate: ["3DM", "STEP", "IGES", "STL", "OBJ", "DXF"],
    erkennung: { app: ["^Rhino.*\\.app$", "^Rhinoceros.*\\.app$"] }, konto: "Rhino-Lizenz nötig",
  }),
  P(7, "sketchup", "SketchUp", 0, {
    aufgabe: "Gebäude, Architektur, Konstruktionen",
    integration: "Ruby API (nur innerhalb der App)",
    url: "https://www.sketchup.com/", lizenz: "proprietär", kosten: "Abo (SketchUp Free nur im Browser)", mac: "ja", friday: "oeffnen",
    kann: "Erkennt SketchUp und öffnet Dateien darin.",
    automatisierung: "Ruby-API in SketchUp", formate: ["SKP", "DAE", "STL", "DXF", "IFC"],
    erkennung: { app: ["^SketchUp.*\\.app$"] }, konto: "Trimble-Konto/Abo nötig",
  }),
  P(8, "solidworks", "SolidWorks", 0, {
    aufgabe: "Professioneller Maschinenbau und Baugruppen",
    integration: "API / Automatisierung (nur Windows)",
    url: "https://www.solidworks.com/", lizenz: "proprietär", kosten: "Kauf/Abo", mac: "nein", friday: "nicht_mac",
    kann: "Läuft nicht auf macOS (nur Windows; auf dem Mac nur über eine Windows-VM).",
    automatisierung: "API nur unter Windows", formate: ["SLDPRT", "SLDASM", "STEP", "IGES"],
  }),
  P(9, "cadquery", "CadQuery", 0, {
    aufgabe: "Parametrische CAD-Modelle mit Python",
    integration: "Python",
    url: "https://cadquery.readthedocs.io/", lizenz: "Apache 2.0 (Open Source)", kosten: "kostenlos", mac: "ja", friday: "rechnet",
    kann: "CAD-Kern: macht aus Bauplänen echte Volumenkörper und exportiert STEP, STL, 3MF, GLB, OBJ, PLY, IGES, BREP, SVG, DXF, Stückliste und Prüfbericht.",
    automatisierung: "Python", formate: ["STEP", "STL", "3MF", "GLB", "OBJ", "PLY", "IGES", "BREP", "SVG", "DXF"],
    erkennung: { py: "cadquery" },
  }),
  P(10, "build123d", "build123d", 0, {
    aufgabe: "Programmatische 3D-Konstruktion",
    integration: "Python",
    url: "https://build123d.readthedocs.io/", lizenz: "Apache 2.0 (Open Source)", kosten: "kostenlos", mac: "ja", friday: "nicht_kompatibel",
    kann: "Kann mit dem OpenCascade-Kern von CadQuery in derselben Umgebung kollidieren (Importfehler); bräuchte eine eigene Python-Umgebung.",
    automatisierung: "Python", formate: ["STEP", "STL", "3MF", "GLB", "SVG", "DXF"],
    erkennung: { py: "build123d" },
  }),
  P(11, "houdini", "Houdini", 0, {
    aufgabe: "Prozedurale Geometrie und Simulation",
    integration: "Python API (hou) in der App",
    url: "https://www.sidefx.com/", lizenz: "proprietär", kosten: "Apprentice kostenlos (nicht-kommerziell), sonst Abo", mac: "ja", friday: "oeffnen",
    kann: "Erkennt Houdini und öffnet es.",
    automatisierung: "Python (hou) in Houdini", formate: ["HIP", "BGEO", "FBX", "OBJ", "USD", "GLB"],
    erkennung: { app: ["^Houdini.*\\.app$"] }, konto: "SideFX-Konto nötig",
  }),
  P(12, "zbrush", "ZBrush", 0, {
    aufgabe: "Hochdetaillierte organische 3D-Modelle",
    integration: "Dateiaustausch / Plugins",
    url: "https://www.maxon.net/en/zbrush", lizenz: "proprietär", kosten: "Maxon-Abo", mac: "ja", friday: "oeffnen",
    kann: "Erkennt ZBrush und öffnet es.",
    automatisierung: "keine externe Schnittstelle (ZScript nur intern)", formate: ["ZTL", "OBJ", "FBX", "STL"],
    erkennung: { app: ["^ZBrush.*\\.app$"] }, konto: "Maxon-Abo nötig",
  }),
  P(13, "solvespace", "SolveSpace", 0, {
    aufgabe: "Parametrisches CAD und Mechanismen",
    integration: "CLI / Dateiaustausch (solvespace-cli)",
    url: "https://solvespace.com/", lizenz: "GPL (Open Source)", kosten: "kostenlos", mac: "ja", friday: "oeffnen",
    kann: "Erkennt SolveSpace und öffnet es; Export aus .slvs über die CLI.",
    automatisierung: "solvespace-cli (Export)", formate: ["SLVS", "STEP", "STL", "DXF", "SVG"],
    erkennung: { app: ["^SolveSpace.*\\.app$"] }, install: { art: "cask", paket: "solvespace", groesse: "ca. 20 MB" },
  }),
  P(14, "tinkercad", "Tinkercad", 0, {
    aufgabe: "Einfache 3D-Modelle und Elektronikexperimente",
    integration: "Export / Web",
    url: "https://www.tinkercad.com/", lizenz: "proprietär (Browser)", kosten: "kostenlos mit Autodesk-Konto", mac: "browser", friday: "browser",
    kann: "Nur im Browser. STL/OBJ lassen sich dort selbst importieren.",
    automatisierung: "keine öffentliche API", formate: ["STL", "OBJ", "SVG"], konto: "Autodesk-Konto",
  }),
  P(15, "librecad", "LibreCAD", 0, {
    aufgabe: "Technische 2D-Zeichnungen",
    integration: "DXF / Dateiaustausch",
    url: "https://librecad.org/", lizenz: "GPL (Open Source)", kosten: "kostenlos", mac: "ja", friday: "oeffnen",
    kann: "Erkennt LibreCAD und öffnet den DXF-Schnitt darin. Das Homebrew-Paket ist gesperrt (Apple-Prüfung) – Installation von der Herstellerseite.",
    automatisierung: "keine Automatisierungs-Schnittstelle", formate: ["DXF", "DWG (lesen)", "SVG", "PDF"],
    erkennung: { app: ["^LibreCAD.*\\.app$"] },
  }),

  // ---- 2 · Maschinenbau und physikalische Simulation (Nr. 16–26)
  P(16, "openfoam", "OpenFOAM", 1, {
    aufgabe: "CFD, Strömungen, Aerodynamik",
    integration: "CLI",
    url: "https://www.openfoam.org/", lizenz: "GPL (Open Source)", kosten: "kostenlos", mac: "eingeschraenkt", friday: "eingeschraenkt",
    kann: "Noch nicht eingebaut: offiziell nur für Linux; auf dem Mac nur über Docker oder Community-Builds. Strömung rechnet Friday deshalb noch nicht.",
    automatisierung: "Kommandozeile (Linux)", formate: ["STL", "OBJ", "VTK"],
  }),
  P(17, "calculix", "CalculiX", 1, {
    aufgabe: "FEM, Festigkeit, Verformung",
    integration: "CLI (ccx)",
    url: "http://www.calculix.de/", lizenz: "GPL (Open Source)", kosten: "kostenlos", mac: "ja", friday: "rechnet",
    kann: "Vernetzt ein Bauteil mit Gmsh und rechnet Verformung und Spannung (Kragarm-Lastfall). Vorher Prüfrechnung an einem Balken mit bekannter Lösung.",
    automatisierung: "Kommandozeile (ccx) + Gmsh", formate: ["INP", "FRD", "DAT"],
    erkennung: { py: "ccx" }, install: { art: "conda", paket: "rechenkern", groesse: "ca. 400 MB (mit Gmsh, PyMeshLab, trimesh)" },
  }),
  P(18, "simscale", "SimScale", 1, {
    aufgabe: "Cloudbasierte technische Simulation",
    integration: "REST API / Cloud",
    url: "https://www.simscale.com/", lizenz: "proprietär (Cloud)", kosten: "Community-Plan kostenlos (Projekte öffentlich), API nur in Bezahlplänen", mac: "browser", friday: "konto",
    kann: "Nicht eingebaut (Cloud, Daten verlassen den Mac).",
    automatisierung: "API nur in Bezahlplänen", formate: ["STEP", "STL"], konto: "SimScale-Konto",
  }),
  P(19, "openmodelica", "OpenModelica", 1, {
    aufgabe: "Mechanische, elektrische und thermische Systeme",
    integration: "Modelica / API (omc)",
    url: "https://openmodelica.org/", lizenz: "OSMC-PL (Open Source)", kosten: "kostenlos", mac: "eingeschraenkt", friday: "eingeschraenkt",
    kann: "Noch nicht eingebaut: Systemsimulation (Modelica). Die offizielle macOS-Unterstützung ist eingeschränkt; Erkennung des Compilers, sobald er da ist.",
    automatisierung: "Kommandozeile (omc), Modelica", formate: ["MO", "MODELICA", "MAT", "CSV"],
    erkennung: { cli: ["omc"] },
  }),
  P(20, "elmer", "Elmer FEM", 1, {
    aufgabe: "Multiphysik und FEM",
    integration: "CLI",
    url: "https://www.elmerfem.org/", lizenz: "GPL/LGPL (Open Source)", kosten: "kostenlos", mac: "ja", friday: "eingeschraenkt",
    kann: "Noch nicht eingebaut: Multiphysik-FEM. Erkennung von ElmerSolver/ElmerGrid, sobald sie installiert sind (Herstellerseite/Conda).",
    automatisierung: "Kommandozeile (ElmerSolver, ElmerGrid)", formate: ["SIF", "VTU", "INP"],
    erkennung: { cli: ["ElmerSolver", "ElmerGrid"] },
  }),
  P(21, "moose", "MOOSE Framework", 1, {
    aufgabe: "Multiphysik und Materialsimulation",
    integration: "Framework / Python",
    url: "https://mooseframework.inl.gov/", lizenz: "LGPL 2.1 (Open Source)", kosten: "kostenlos", mac: "ja", friday: "eingeschraenkt",
    kann: "Noch nicht eingebaut: Multiphysik. Muss selbst mit CMake/Xcode gebaut werden.",
    automatisierung: "C++/Python-Framework (Selbstbau)", formate: ["INP", "EXODUS", "VTK"],
  }),
  P(22, "gmsh", "Gmsh", 1, {
    aufgabe: "2D- und 3D-Netzerzeugung",
    integration: "CLI / Python API",
    url: "https://gmsh.info/", lizenz: "GPL (Open Source)", kosten: "kostenlos", mac: "ja", friday: "rechnet",
    kann: "Vernetzt Bauteile als Teil der Festigkeitsrechnung (FEM); eigenständiges Programm wird zusätzlich erkannt.",
    automatisierung: "Kommandozeile / Python API", formate: ["MSH", "GEO", "STEP", "IGES", "STL"],
    erkennung: { app: ["^Gmsh\\.app$"], py: "gmsh" }, install: { art: "conda", paket: "rechenkern", groesse: "im Rechenkern enthalten" },
  }),
  P(23, "paraview", "ParaView", 1, {
    aufgabe: "Wissenschaftliche 3D-Datenvisualisierung",
    integration: "Python API (pvpython)",
    url: "https://www.paraview.org/", lizenz: "BSD (Open Source)", kosten: "kostenlos", mac: "ja", friday: "oeffnen",
    kann: "Erkennt ParaView und öffnet Simulationsdaten (VTK) darin.",
    automatisierung: "Python (pvpython) innerhalb von ParaView", formate: ["VTK", "VTU", "PVTU", "EXODUS", "STL"],
    erkennung: { app: ["^ParaView.*\\.app$"] }, install: { art: "cask", paket: "paraview", groesse: "ca. 2 GB" },
  }),
  P(24, "code_aster", "Code_Aster", 1, {
    aufgabe: "Mechanische FEM-Berechnungen",
    integration: "CLI",
    url: "https://code-aster.org/", lizenz: "GPL (Open Source)", kosten: "kostenlos", mac: "eingeschraenkt", friday: "eingeschraenkt",
    kann: "Noch nicht eingebaut: mechanische FEM. Offiziell nur für Linux; auf dem Mac nur über Docker.",
    automatisierung: "Kommandozeile (as_run / run_aster)", formate: ["MED", "COMM", "RESU"],
  }),
  P(25, "salome", "SALOME Platform", 1, {
    aufgabe: "CAD, Geometrie und Simulationsvorbereitung",
    integration: "Python API",
    url: "https://www.salome-platform.org/", lizenz: "LGPL (Open Source)", kosten: "kostenlos", mac: "eingeschraenkt", friday: "eingeschraenkt",
    kann: "Noch nicht eingebaut. Offiziell nur für Linux/Windows; auf dem Mac nur über Docker.",
    automatisierung: "Python API", formate: ["STEP", "IGES", "MED", "HDF"],
  }),
  P(26, "opensees", "OpenSees", 1, {
    aufgabe: "Tragwerke und strukturelle Simulation",
    integration: "Python / Tcl",
    url: "https://opensees.berkeley.edu/", lizenz: "BSD (Open Source)", kosten: "kostenlos", mac: "ja", friday: "eingeschraenkt",
    kann: "Noch nicht eingebaut: Tragwerks-FEM. Grundsätzlich über das Python-Paket openseespy machbar.",
    automatisierung: "Python (openseespy) / Tcl", formate: ["TCL", "PY", "CSV"],
    erkennung: { py: "openseespy" },
  }),

  // ---- 3 · Fahrzeugbau und Automobilentwicklung (Nr. 27–30)
  P(27, "carla", "CARLA Simulator", 6, {
    aufgabe: "Fahrzeug- und Verkehrssimulation",
    integration: "Python API",
    url: "https://carla.org/", lizenz: "MIT (Open Source)", kosten: "kostenlos", mac: "nein", friday: "nicht_mac",
    kann: "Läuft nicht auf macOS (offiziell nur Windows/Linux).",
    automatisierung: "Python API", formate: ["FBX", "OBJ", "PLY", "JSON"],
  }),
  P(28, "chrono", "Project Chrono", 6, {
    aufgabe: "Fahrzeugdynamik, Fahrwerk und Reifen",
    integration: "C++ / Python (PyChrono)",
    url: "https://projectchrono.org/", lizenz: "BSD (Open Source)", kosten: "kostenlos", mac: "ja", friday: "eingeschraenkt",
    kann: "Noch nicht eingebaut. Muss selbst mit CMake gebaut werden.",
    automatisierung: "C++ / Python (PyChrono)", formate: ["OBJ", "IRRMESH", "VTK", "CSV"],
  }),
  P(29, "torcs", "TORCS", 6, {
    aufgabe: "Fahrzeug- und Rennsimulation",
    integration: "Plugins / Schnittstellen",
    url: "https://torcs.sourceforge.net/", lizenz: "GPL (Open Source)", kosten: "kostenlos", mac: "eingeschraenkt", friday: "eingeschraenkt",
    kann: "Noch nicht eingebaut. Auf dem Mac nur selbst gebaut mit X11/Umwegen.",
    automatisierung: "Plugins / Roboter-Schnittstellen", formate: ["XML", "AC", "PNG"],
  }),
  P(30, "gazebo", "Gazebo Sim", 6, {
    aufgabe: "Physikalische Simulation mechanischer Systeme",
    integration: "ROS / Plugins",
    url: "https://gazebosim.org/", lizenz: "Apache 2.0 (Open Source)", kosten: "kostenlos", mac: "eingeschraenkt", friday: "eingeschraenkt",
    kann: "Noch nicht eingebaut: macOS wird nur eingeschränkt unterstützt (Homebrew-Tap osrf/simulation).",
    automatisierung: "Kommandozeile gz, SDF-Dateien", formate: ["SDF", "URDF", "DAE", "STL", "OBJ"],
    erkennung: { cli: ["gz"] },
  }),

  // ---- 4 · Luftfahrt und Aerodynamik (Nr. 31–35)
  P(31, "openvsp", "OpenVSP", 7, {
    aufgabe: "Flugzeuggeometrie und Tragflächen",
    integration: "API / CLI (vspscript, vspaero)",
    url: "https://openvsp.org/", lizenz: "NASA Open Source Agreement (Open Source)", kosten: "kostenlos", mac: "ja", friday: "oeffnen",
    kann: "Erkennt OpenVSP und öffnet Flugzeuggeometrien darin.",
    automatisierung: "Python API (vsp) / Kommandozeile", formate: ["VSP3", "STL", "STEP", "IGES", "DAE"],
    erkennung: { app: ["^OpenVSP.*\\.app$"] },
  }),
  P(32, "su2", "SU2", 7, {
    aufgabe: "Aerodynamik und Strömungsoptimierung",
    integration: "CLI / Python",
    url: "https://su2code.github.io/", lizenz: "LGPL (Open Source)", kosten: "kostenlos", mac: "ja", friday: "eingeschraenkt",
    kann: "Noch nicht eingebaut: CFD. Erkennung von SU2_CFD, sobald es installiert ist (Selbstbau/Conda).",
    automatisierung: "Kommandozeile (SU2_CFD) + Python", formate: ["CFG", "MESH", "VTK", "CSV"],
    erkennung: { cli: ["SU2_CFD"] },
  }),
  P(33, "xflr5", "XFLR5", 7, {
    aufgabe: "Tragflächen und aerodynamische Voranalyse",
    integration: "Export / Automatisierung",
    url: "https://www.xflr5.tech/", lizenz: "GPL (Open Source)", kosten: "kostenlos", mac: "eingeschraenkt", friday: "eingeschraenkt",
    kann: "Noch nicht eingebaut. XFLR5 ist ein Windows-Programm; auf dem Mac nur über Wine/Umwege.",
    automatisierung: "Export (XML/DAT) über Umwege", formate: ["XFL", "WING", "DAT", "XML"],
  }),
  P(34, "flightgear", "FlightGear", 7, {
    aufgabe: "Flugzeug- und Flugsimulation",
    integration: "Netzwerkprotokoll",
    url: "https://www.flightgear.org/", lizenz: "GPL (Open Source)", kosten: "kostenlos", mac: "ja", friday: "oeffnen",
    kann: "Erkennt FlightGear und startet es. Mitlaufende Rechnungen ließen sich über das Netzwerkprotokoll steuern.",
    automatisierung: "Netzwerkprotokoll (Telnet/HTTP) / CLI", formate: ["AC", "FBX", "OBJ", "XML"],
    erkennung: { app: ["^FlightGear.*\\.app$"] },
  }),
  P(35, "jsbsim", "JSBSim", 7, {
    aufgabe: "Flugmechanik und Flugdynamik",
    integration: "C++ / Python",
    url: "https://jsbsim.sourceforge.net/", lizenz: "LGPL (Open Source)", kosten: "kostenlos", mac: "ja", friday: "eingeschraenkt",
    kann: "Noch nicht eingebaut. Grundsätzlich über das Python-Paket jsbsim machbar.",
    automatisierung: "Python / C++", formate: ["XML", "CSV"],
    erkennung: { py: "jsbsim" },
  }),

  // ---- 5 · Robotik und Automatisierung (Nr. 36–40)
  P(36, "ros2", "ROS 2", 8, {
    aufgabe: "Roboterkommunikation und Steuerung",
    integration: "Python / C++ (rclpy, rclcpp)",
    url: "https://www.ros.org/", lizenz: "Apache 2.0 (Open Source)", kosten: "kostenlos", mac: "eingeschraenkt", friday: "eingeschraenkt",
    kann: "Noch nicht eingebaut. macOS wird nur eingeschränkt unterstützt; offizieller Weg ist Linux/Docker.",
    automatisierung: "Python (rclpy) / C++ (rclcpp)", formate: ["URDF", "XACRO", "BAG", "PY"],
  }),
  P(37, "moveit", "MoveIt 2", 8, {
    aufgabe: "Roboterarme und Bewegungsplanung",
    integration: "ROS 2",
    url: "https://moveit.ai/", lizenz: "BSD (Open Source)", kosten: "kostenlos", mac: "eingeschraenkt", friday: "eingeschraenkt",
    kann: "Noch nicht eingebaut. Setzt ROS 2 voraus (Linux/Docker).",
    automatisierung: "ROS 2 (Python/C++)", formate: ["URDF", "SRDF", "BAG"],
  }),
  P(38, "isaac", "NVIDIA Isaac Sim", 8, {
    aufgabe: "Robotik und virtuelle Simulation",
    integration: "Python API (Omniverse)",
    url: "https://developer.nvidia.com/isaac/sim", lizenz: "proprietär (NVIDIA)", kosten: "kostenlos (Einzelplatz), braucht RTX-GPU/Cloud", mac: "nein", friday: "nicht_mac",
    kann: "Läuft nicht auf dem Mac: braucht NVIDIA-RTX-Hardware; nur über Cloud/Umwege.",
    automatisierung: "Python API (Omniverse)", formate: ["USD", "USDA", "URDF", "FBX"], konto: "NVIDIA-Konto nötig",
  }),
  P(39, "webots", "Webots", 8, {
    aufgabe: "Roboter, Sensoren und autonome Systeme",
    integration: "Python / C",
    url: "https://cyberbotics.com/", lizenz: "Apache 2.0 (Open Source)", kosten: "kostenlos", mac: "ja", friday: "oeffnen",
    kann: "Erkennt Webots und öffnet es. Roboter- und Sensor-Simulationen laufen im eigenen Fenster.",
    automatisierung: "Python / C (Controller), CLI ohne Fenster", formate: ["WBT", "WORLD", "URDF", "OBJ"],
    erkennung: { app: ["^Webots\\.app$"] },
    hinweis: "Das Homebrew-Paket ist gesperrt – Installation von der Herstellerseite.",
  }),
  P(40, "mujoco", "MuJoCo", 8, {
    aufgabe: "Physiksimulation und Gelenkmechanik",
    integration: "Python API",
    url: "https://mujoco.readthedocs.io/", lizenz: "Apache 2.0 (Open Source)", kosten: "kostenlos", mac: "ja", friday: "eingeschraenkt",
    kann: "Noch nicht eingebaut. Grundsätzlich über das Python-Paket mujoco machbar.",
    automatisierung: "Python API (mujoco)", formate: ["MJCF (XML)", "URDF", "STL", "OBJ"],
    erkennung: { py: "mujoco" },
  }),

  // ---- 6 · Elektronik und Elektrotechnik (Nr. 41–43)
  P(41, "kicad", "KiCad", 2, {
    aufgabe: "Schaltpläne und Leiterplatten",
    integration: "CLI (kicad-cli) / Python",
    url: "https://www.kicad.org/", lizenz: "GPL (Open Source)", kosten: "kostenlos", mac: "ja", friday: "oeffnen",
    kann: "Erkennt KiCad und öffnet es. Schaltpläne/Platinen zeichnet der Benutzer; automatische Prüfungen per kicad-cli sind der nächste Schritt.",
    automatisierung: "kicad-cli (Export, ERC/DRC) und Python", formate: ["KICAD_PCB", "KICAD_SCH", "Gerber", "STEP", "SVG", "PDF"],
    erkennung: { app: ["^KiCad\\.app$"] }, install: { art: "cask", paket: "kicad", groesse: "ca. 5 GB (mit Bibliotheken)" },
  }),
  P(42, "ltspice", "LTspice", 2, {
    aufgabe: "Elektrische Schaltungssimulation",
    integration: "Netlist / CLI (eingeschränkt)",
    url: "https://www.analog.com/ltspice", lizenz: "proprietär, kostenlos (Analog Devices)", kosten: "kostenlos", mac: "ja", friday: "oeffnen",
    kann: "Erkennt LTspice und öffnet es.",
    automatisierung: "Kommandozeile auf dem Mac eingeschränkt", formate: ["ASC", "NET", "RAW"],
    erkennung: { app: ["^LTspice.*\\.app$"] }, install: { art: "cask", paket: "ltspice", groesse: "ca. 100 MB" },
  }),
  P(43, "qelectrotech", "QElectroTech", 2, {
    aufgabe: "Stromlaufpläne und Verdrahtungen",
    integration: "Dateiaustausch",
    url: "https://qelectrotech.org/", lizenz: "GPL (Open Source)", kosten: "kostenlos", mac: "ja", friday: "oeffnen",
    kann: "Erkennt QElectroTech und öffnet es. Nicht in Homebrew – Installation von der Herstellerseite.",
    automatisierung: "keine Automatisierungs-Schnittstelle", formate: ["QET", "DXF", "PDF", "SVG"],
    erkennung: { app: ["^qelectrotech.*\\.app$"] },
  }),

  // ---- 7 · 3D-Druck und industrielle Fertigung (Nr. 44–49)
  P(44, "prusaslicer", "PrusaSlicer", 3, {
    aufgabe: "3D-Druck und G-Code",
    integration: "CLI (--export-gcode)",
    url: "https://www.prusa3d.com/page/prusaslicer_424/", lizenz: "AGPL (Open Source)", kosten: "kostenlos", mac: "ja", friday: "rechnet",
    kann: "Skaliert das Modell aufs Druckbett, erzeugt echten G-Code und liest Druckzeit und Filament aus.",
    automatisierung: "Kommandozeile (--export-gcode)", formate: ["STL", "3MF", "OBJ", "G-Code"],
    erkennung: { app: ["^PrusaSlicer.*\\.app$"] }, install: { art: "cask", paket: "prusaslicer", groesse: "ca. 150 MB" },
  }),
  P(45, "cura", "UltiMaker Cura", 3, {
    aufgabe: "Slicing und Druckvorbereitung",
    integration: "CLI / Plugins",
    url: "https://ultimaker.com/software/ultimaker-cura/", lizenz: "LGPL (Open Source)", kosten: "kostenlos", mac: "ja", friday: "oeffnen",
    kann: "Erkennt Cura und öffnet das Druckmodell darin. CuraEngine-CLI braucht vollständige Druckerprofile.",
    automatisierung: "CuraEngine-Kommandozeile", formate: ["STL", "3MF", "OBJ", "G-Code"],
    erkennung: { app: ["^U[Ll]ti[Mm]aker Cura.*\\.app$", "^Cura.*\\.app$"] }, install: { art: "cask", paket: "ultimaker-cura", groesse: "ca. 600 MB" },
  }),
  P(46, "freecad_path", "FreeCAD Path Workbench", 3, {
    aufgabe: "CNC-Werkzeugwege",
    integration: "Python API (FreeCAD)",
    url: "https://www.freecad.org/", lizenz: "LGPL (Teil von FreeCAD)", kosten: "kostenlos", mac: "ja", friday: "eingeschraenkt",
    kann: "Noch nicht eingebaut. Friday erkennt die Path-Workbench zusammen mit FreeCAD; Werkzeugwege muss FreeCAD selbst rechnen.",
    automatisierung: "Python API (FreeCAD)", formate: ["FCStd", "G-Code", "NC"],
    erkennung: { app: ["^FreeCAD.*\\.app$"] }, install: { art: "cask", paket: "freecad", groesse: "ca. 1,5 GB" },
  }),
  P(47, "linuxcnc", "LinuxCNC", 3, {
    aufgabe: "CNC-Maschinensteuerung",
    integration: "Schnittstellen (HAL), Python",
    url: "https://linuxcnc.org/", lizenz: "GPL (Open Source)", kosten: "kostenlos", mac: "nein", friday: "nicht_mac",
    kann: "Läuft nicht auf macOS: braucht Linux mit Echtzeiterweiterung.",
    automatisierung: "Schnittstellen (HAL), Python", formate: ["NC", "G-Code", "HAL"],
  }),
  P(48, "kirimoto", "Kiri:Moto", 3, {
    aufgabe: "CAM, Fräsen, Laserschneiden",
    integration: "Browser / Export",
    url: "https://grid.space/kiri/", lizenz: "MIT (Open Source)", kosten: "kostenlos", mac: "ja", friday: "oeffnen",
    kann: "Erkennt die Kiri:Moto-Desktop-App und öffnet Druckmodelle darin; Fräsen, Laser und G-Code macht Kiri:Moto lokal im eigenen Fenster.",
    automatisierung: "Browser/Desktop-App, G-Code-Export", formate: ["STL", "3MF", "OBJ", "G-Code", "KMZ"],
    erkennung: { app: ["^Kiri:?Moto.*\\.app$", "^GridSpace.*\\.app$"] },
  }),
  P(49, "meshlab", "MeshLab", 3, {
    aufgabe: "Mesh-Reparatur und Optimierung",
    integration: "CLI (PyMeshLab)",
    url: "https://www.meshlab.net/", lizenz: "GPL (Open Source)", kosten: "kostenlos", mac: "ja", friday: "rechnet",
    kann: "Prüft Dreiecksnetze mit PyMeshLab (offene Kanten, Löcher, nicht-mannigfaltige Kanten) und speichert eine reparierte Fassung.",
    automatisierung: "PyMeshLab (Python)", formate: ["STL", "PLY", "OBJ", "OFF", "3MF"],
    erkennung: { app: ["^MeshLab.*\\.app$"], py: "pymeshlab" }, install: { art: "conda", paket: "rechenkern", groesse: "im Rechenkern enthalten" },
  }),

  // ---- 8 · KI-gestützte 3D-Generierung (Nr. 50–54)
  P(50, "meshy", "Meshy AI", 4, {
    aufgabe: "3D-Generierung aus Text und Bildern",
    integration: "API, sofern verfügbar",
    url: "https://www.meshy.ai/", lizenz: "proprietär (Cloud-KI)", kosten: "Credits/Abo, kleines Gratis-Kontingent", mac: "browser", friday: "konto",
    kann: "Nicht eingebaut: Text/Bilder gehen an einen Cloud-Dienst und kosten Credits – nur mit Freigabe und eigenem API-Schlüssel.",
    automatisierung: "REST-API mit Schlüssel", formate: ["GLB", "FBX", "OBJ", "USDZ", "STL"], konto: "Meshy-Konto + API-Schlüssel",
  }),
  P(51, "tripo", "Tripo AI", 4, {
    aufgabe: "KI-gestützte 3D-Modellerstellung",
    integration: "API, sofern verfügbar",
    url: "https://www.tripo3d.ai/", lizenz: "proprietär (Cloud-KI)", kosten: "Credits/Abo, kleines Gratis-Kontingent", mac: "browser", friday: "konto",
    kann: "Nicht eingebaut: Cloud-KI, nur mit Freigabe und eigenem API-Schlüssel.",
    automatisierung: "REST-API mit Schlüssel", formate: ["GLB", "FBX", "OBJ", "STL"], konto: "Tripo-Konto + API-Schlüssel",
  }),
  P(52, "unreal", "Unreal Engine 5", 4, {
    aufgabe: "Realistische 3D-Umgebungen",
    integration: "Python / Plugins",
    url: "https://www.unrealengine.com/", lizenz: "proprietär (Quellcode einsehbar)", kosten: "kostenlos bis 1 Mio. $ Umsatz", mac: "ja", friday: "oeffnen",
    kann: "Erkennt den Epic Games Launcher/Unreal Editor und öffnet ihn. Braucht viel Speicher (über 50 GB) und Xcode.",
    automatisierung: "Python im Editor", formate: ["UASSET", "FBX", "GLB", "USD"],
    erkennung: { app: ["^UnrealEditor\\.app$", "^Epic Games Launcher\\.app$"] }, konto: "Epic-Konto nötig",
  }),
  P(53, "godot", "Godot Engine", 4, {
    aufgabe: "Interaktive 3D-Werkstatt",
    integration: "GDScript / C#",
    url: "https://godotengine.org/", lizenz: "MIT (Open Source)", kosten: "kostenlos", mac: "ja", friday: "oeffnen",
    kann: "Erkennt Godot und öffnet es. GLB-Dateien lassen sich direkt in Godot importieren.",
    automatisierung: "Kommandozeile ohne Fenster (--headless), GDScript", formate: ["TSCN", "GLB", "GLTF", "OBJ"],
    erkennung: { app: ["^Godot.*\\.app$"] }, install: { art: "cask", paket: "godot", groesse: "ca. 200 MB" },
  }),
  P(54, "substance", "Substance 3D Painter", 4, {
    aufgabe: "Texturen und Materialien",
    integration: "Plugins / Export",
    url: "https://www.adobe.com/products/substance3d-painter.html", lizenz: "proprietär", kosten: "Adobe-Abo", mac: "ja", friday: "oeffnen",
    kann: "Erkennt Substance Painter und öffnet es.",
    automatisierung: "Python nur innerhalb der App", formate: ["SPP", "FBX", "OBJ", "GLB", "Texturen"],
    erkennung: { app: ["^Adobe Substance 3D Painter.*\\.app$"] }, konto: "Adobe-Abo nötig",
  }),

  // ---- 9 · 3D-Scanning und Rekonstruktion (Nr. 55–60)
  P(55, "meshroom", "Meshroom", 9, {
    aufgabe: "3D-Rekonstruktion aus Fotos",
    integration: "CLI",
    url: "https://alicevision.org/", lizenz: "MPL-2 / AliceVision (Open Source)", kosten: "kostenlos", mac: "eingeschraenkt", friday: "eingeschraenkt",
    kann: "Noch nicht eingebaut. Die Tiefenberechnung braucht CUDA (NVIDIA); auf Apple-Silicon eingeschränkt.",
    automatisierung: "Kommandozeile (meshroom_batch)", formate: ["OBJ", "ABC", "PLY", "GLTF"],
  }),
  P(56, "zephyr", "3DF Zephyr", 9, {
    aufgabe: "Photogrammetrie",
    integration: "Export / Automatisierung",
    url: "https://www.3dflow.net/3df-zephyr-photogrammetry-software/", lizenz: "proprietär", kosten: "Kauflizenz; kostenlose Testversion", mac: "ja", friday: "oeffnen",
    kann: "Erkennt 3DF Zephyr und öffnet es.",
    automatisierung: "Automatisierung nur über Dateiaustausch/Export", formate: ["ZEP", "OBJ", "PLY", "STL", "LAS"],
    erkennung: { app: ["^3DF Zephyr.*\\.app$"] }, konto: "3DFlow-Lizenz nötig",
  }),
  P(57, "cloudcompare", "CloudCompare", 9, {
    aufgabe: "Punktwolken und 3D-Scans",
    integration: "CLI / Plugins",
    url: "https://www.danielgm.net/cc/", lizenz: "GPL (Open Source)", kosten: "kostenlos", mac: "ja", friday: "oeffnen",
    kann: "Erkennt CloudCompare und öffnet Punktwolken/Scans darin; Mesh-Reparatur macht MeshLab.",
    automatisierung: "Kommandozeile (CloudCompare -cli) / Plugins", formate: ["PLY", "LAS", "E57", "OBJ", "STL"],
    erkennung: { app: ["^CloudCompare.*\\.app$"] }, install: { art: "cask", paket: "cloudcompare", groesse: "ca. 200 MB" },
  }),
  P(58, "open3d", "Open3D", 9, {
    aufgabe: "Punktwolken und 3D-Datenverarbeitung",
    integration: "Python API",
    url: "https://www.open3d.org/", lizenz: "MIT (Open Source)", kosten: "kostenlos", mac: "ja", friday: "eingeschraenkt",
    kann: "Noch nicht eingebaut. Grundsätzlich über das Python-Paket open3d machbar.",
    automatisierung: "Python API", formate: ["PLY", "PCD", "STL", "OBJ"],
    erkennung: { py: "open3d" },
  }),
  P(59, "colmap", "COLMAP", 9, {
    aufgabe: "Photogrammetrie und 3D-Rekonstruktion",
    integration: "CLI",
    url: "https://colmap.github.io/", lizenz: "BSD (Open Source)", kosten: "kostenlos", mac: "ja", friday: "eingeschraenkt",
    kann: "Noch nicht eingebaut. Erkennung der Kommandozeile, sobald COLMAP installiert ist (Homebrew).",
    automatisierung: "Kommandozeile (colmap)", formate: ["BIN", "PLY", "TXT"],
    erkennung: { cli: ["colmap"] },
  }),
  P(60, "opendronemap", "OpenDroneMap", 9, {
    aufgabe: "Drohnenbilder und Geländemodelle",
    integration: "CLI / API",
    url: "https://opendronemap.org/", lizenz: "AGPL (Open Source)", kosten: "kostenlos", mac: "eingeschraenkt", friday: "eingeschraenkt",
    kann: "Noch nicht eingebaut. Läuft auf dem Mac nur in Docker.",
    automatisierung: "Kommandozeile (Docker) / WebODM", formate: ["TIF", "OBJ", "PLY", "LAS"],
  }),

  // ---- 10 · Werkstoffe und Materialwissenschaft (Nr. 61–63)
  P(61, "materials_project", "Materials Project", 10, {
    aufgabe: "Werkstoffdaten und Materialeigenschaften",
    integration: "REST API",
    url: "https://materialsproject.org/", lizenz: "proprietär (Datenbank), offene API", kosten: "kostenlos mit Konto (API-Schlüssel)", mac: "browser", friday: "konto",
    kann: "Nicht eingebaut: Werkstoffdaten liegen in der Cloud. Abfragen nur mit Freigabe und eigenem API-Schlüssel.",
    automatisierung: "REST API (mp-api) mit Schlüssel", formate: ["JSON", "CSV"], konto: "Materials-Project-Konto + API-Schlüssel",
  }),
  P(62, "nist", "NIST Materials Data", 10, {
    aufgabe: "Werkstoffinformationen und Referenzdaten",
    integration: "Datenzugriff / API je Dienst",
    url: "https://www.nist.gov/mml/materials-data", lizenz: "Public Domain (US-Regierung)", kosten: "kostenlos", mac: "browser", friday: "browser",
    kann: "Frei zugängliche Referenzdaten im Web – Friday öffnet die Seiten; maschinelle Abfragen je Dienst unterschiedlich.",
    automatisierung: "Datenzugriff je Dienst (Web/API)", formate: ["HTML", "CSV", "XML"],
  }),
  P(63, "coolprop", "CoolProp", 10, {
    aufgabe: "Thermodynamische Stoffwerte",
    integration: "Python API",
    url: "http://www.coolprop.org/", lizenz: "MIT/PSF (Open Source)", kosten: "kostenlos", mac: "ja", friday: "eingeschraenkt",
    kann: "Noch nicht eingebaut. Grundsätzlich über das Python-Paket CoolProp machbar.",
    automatisierung: "Python API", formate: ["JSON", "CSV"],
    erkennung: { py: "CoolProp" },
  }),

  // ---- 11 · Architektur, BIM und Gebäudetechnik (Nr. 64–69)
  P(64, "bonsai", "Bonsai BIM", 11, {
    aufgabe: "BIM und IFC in Blender",
    integration: "Python API",
    url: "https://bonsaibim.org/", lizenz: "GPL (Open Source)", kosten: "kostenlos", mac: "ja", friday: "oeffnen",
    kann: "Noch nicht eingebaut. Bonsai läuft als Blender-Add-on; IFC-Bauwerke öffnet Friday über Blender, sobald Bonsai erkannt wird.",
    automatisierung: "Python API (IfcOpenShell/Bonsai)", formate: ["IFC", "BLEND", "JSON"],
  }),
  P(65, "ifcopenshell", "IfcOpenShell", 11, {
    aufgabe: "IFC-Dateien erstellen und bearbeiten",
    integration: "Python API",
    url: "https://ifcopenshell.org/", lizenz: "LGPL (Open Source)", kosten: "kostenlos", mac: "ja", friday: "eingeschraenkt",
    kann: "Noch nicht eingebaut. Grundsätzlich über das Python-Paket ifcopenshell machbar.",
    automatisierung: "Python API", formate: ["IFC", "IFCJSON"],
    erkennung: { py: "ifcopenshell" },
  }),
  P(66, "speckle", "Speckle", 11, {
    aufgabe: "CAD-/BIM-Datenaustausch und Versionierung",
    integration: "REST / SDK",
    url: "https://www.speckle.systems/", lizenz: "Apache 2.0 (Open Source, Server/SDK)", kosten: "kostenlos (eigener Server möglich), Cloud-Konto", mac: "browser", friday: "konto",
    kann: "Nicht eingebaut: Austausch über Cloud oder eigenen Server – nur mit Freigabe.",
    automatisierung: "REST / SDK (Python, Rhino, Revit, Blender)", formate: ["IFC", "STEP", "JSON"], konto: "Speckle-Konto oder eigener Server",
  }),
  P(67, "energyplus", "EnergyPlus", 11, {
    aufgabe: "Gebäudeenergie und Gebäudetechnik",
    integration: "CLI / API",
    url: "https://energyplus.net/", lizenz: "EnergyPlus-Lizenz (BSD-artig, Open Source)", kosten: "kostenlos", mac: "ja", friday: "eingeschraenkt",
    kann: "Noch nicht eingebaut. Erkennung der Kommandozeile (energyplus), sobald EnergyPlus installiert ist.",
    automatisierung: "Kommandozeile (energyplus)", formate: ["IDF", "EPW", "CSV"],
    erkennung: { cli: ["energyplus"] },
  }),
  P(68, "openstudio", "OpenStudio", 11, {
    aufgabe: "Gebäudemodelle und Energieanalysen",
    integration: "Ruby API",
    url: "https://openstudio.net/", lizenz: "BSD (Open Source)", kosten: "kostenlos", mac: "ja", friday: "oeffnen",
    kann: "Erkennt OpenStudio und öffnet es.",
    automatisierung: "Ruby API / Kommandozeile", formate: ["OSM", "IDF", "HPXML"],
    erkennung: { app: ["^OpenStudio.*\\.app$"] },
  }),
  P(69, "ladybug", "Ladybug Tools", 11, {
    aufgabe: "Klima, Sonne und Umweltanalysen",
    integration: "Python / Grasshopper",
    url: "https://www.ladybug.tools/", lizenz: "GPL (Open Source)", kosten: "kostenlos", mac: "ja", friday: "eingeschraenkt",
    kann: "Noch nicht eingebaut. Grundsätzlich über die Python-Pakete (ladybug-core) machbar.",
    automatisierung: "Python / Grasshopper-Plugins", formate: ["EPW", "IDF", "JSON"],
    erkennung: { py: "ladybug_core" },
  }),

  // ---- 12 · Ergänzende CAD- und Fertigungswerkzeuge (Nr. 70)
  P(70, "rhino_automatisierung", "Rhino 3D / Grasshopper – Automatisierungsmodule", 5, {
    aufgabe: "Parametrische Konstruktionsabläufe und Geometrieoptimierung",
    integration: "Python / Grasshopper",
    url: "https://www.rhino3d.com/", lizenz: "proprietär (Teil von Rhino)", kosten: "in der Rhino-Lizenz enthalten", mac: "ja", friday: "oeffnen",
    kann: "Noch nicht eingebaut: parametrische Abläufe und Optimierung laufen in Rhino/Grasshopper. Friday erkennt Rhino und öffnet Dateien darin.",
    automatisierung: "Python / Grasshopper", formate: ["3DM", "GH", "GHX"],
    erkennung: { app: ["^Rhino.*\\.app$", "^Rhinoceros.*\\.app$"] }, konto: "Rhino-Lizenz nötig",
  }),
];

export const NACH_ID = new Map(PROGRAMME.map((p) => [p.id, p]));
export { BEREICHE };

// Projektdatei-Formate (Abschnitt B der Masterliste)
export const PROJEKT_FORMATE = [
  "STEP", "STP", "STL", "OBJ", "3MF", "FBX", "GLB", "GLTF", "PLY", "DXF", "SVG",
  "IGES", "IGS", "IFC", "G-Code", "native CAD-Dateien", "JSON-Projektbeschreibung",
];
