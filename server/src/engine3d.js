// Friday 3D-Engine (v2.6.0, seit v2.9.0 mit 70 Programmen): zentrale Schicht über den Programmen aus Kevins Masterliste.
// Programme 31–70 kommen aus engine3d-katalog.js (angenommener Beitrag aus friday-beitraege).
// Ehrlich: Friday rechnet nur mit Programmen, die wirklich installiert sind und sich automatisieren lassen.
// Bezahl-/Konto-/Cloud-Programme stehen mit ihrem echten Status in der Liste, werden aber nicht vorgetäuscht.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DATA_DIR } from "./config.js";
import { sendToAgent, isAgentOnline } from "./agent-hub.js";
import { eintragen } from "./logbuch.js";
import { PROGRAMME as KATALOG70, BEREICHE as BEREICHE70 } from "./engine3d-katalog.js";

// friday: "rechnet" = Friday steuert es selbst und rechnet echt · "oeffnen" = erkennen + Dateien darin öffnen
//         "konto" = Cloud/Konto/Bezahl-API, nicht eingebaut · "browser" = nur im Browser · "nicht_mac" = läuft nicht auf macOS
//         "eingeschraenkt" = auf dem Mac nur über Umwege · "nicht_kompatibel" = installiert, aber derzeit nicht nutzbar
// Die ersten sechs Bereiche sind die bisherigen (gleiche Reihenfolge), dazu sechs aus der 70er-Masterliste.
export const BEREICHE = [...BEREICHE70];
const P = (nr, id, name, bereich, url, lizenz, kosten, mac, friday, kann, automatisierung, formate, extra = {}) =>
  ({ nr, id, name, bereich: BEREICHE[bereich], url, lizenz, kosten, mac, friday, kann, automatisierung, formate, ...extra });

export const PROGRAMME = [
  P(1, "blender", "Blender", 0, "https://www.blender.org/", "GPL (Open Source)", "kostenlos", "ja", "rechnet",
    "Friday öffnet das Modell ohne Fenster in Blender, speichert .blend, FBX und OBJ und rendert ein Vorschaubild.",
    "Python (bpy), Kommandozeile ohne Fenster (-b)", ["BLEND", "FBX", "OBJ", "GLB", "STL", "PLY"],
    { app: ["^Blender\\.app$"], install: { art: "cask", paket: "blender", groesse: "ca. 1 GB" }, aufgabe: "blender" }),
  P(2, "fusion", "Autodesk Fusion", 0, "https://www.autodesk.com/products/fusion-360", "proprietär", "Abo; kostenlos nur „Personal Use“ (eingeschränkt, nicht-kommerziell)", "ja", "oeffnen",
    "Friday erkennt Fusion und öffnet die STEP-Datei darin.", "Python-API nur innerhalb der laufenden Fusion-App (Add-ins), keine Kommandozeile",
    ["F3D", "STEP", "IGES", "STL", "3MF", "OBJ", "DXF"], { app: ["^Autodesk Fusion.*\\.app$", "^Fusion 360\\.app$"], konto: "Autodesk-Konto nötig" }),
  P(3, "freecad", "FreeCAD", 0, "https://www.freecad.org/", "LGPL (Open Source)", "kostenlos", "ja", "rechnet",
    "Friday wandelt das Modell ohne Fenster in ein FreeCAD-Dokument (.FCStd) und IGES um und prüft es mit dem FreeCAD-Kern.",
    "Python, freecadcmd ohne Fenster", ["FCStd", "STEP", "IGES", "STL", "OBJ", "DXF", "SVG", "IFC"],
    { app: ["^FreeCAD.*\\.app$"], install: { art: "cask", paket: "freecad", groesse: "ca. 1,5 GB" }, aufgabe: "freecad" }),
  P(4, "onshape", "Onshape", 0, "https://www.onshape.com/", "proprietär (Cloud)", "Free-Plan (Dokumente öffentlich), sonst Abo", "browser", "konto",
    "Nicht eingebaut. Hochladen würde deine Konstruktion in die Cloud schicken – nur mit deiner Freigabe und API-Schlüssel.", "REST-API mit API-Schlüssel",
    ["STEP", "Parasolid", "STL", "IGES"], { konto: "Onshape-Konto + API-Schlüssel" }),
  P(5, "openscad", "OpenSCAD", 0, "https://openscad.org/", "GPL (Open Source)", "kostenlos", "ja", "rechnet",
    "Friday schreibt den Bauplan als OpenSCAD-Skript, rechnet ihn mit OpenSCAD nach und vergleicht die Maße (Gegenprobe).",
    "Kommandozeile (openscad -o)", ["SCAD", "STL", "3MF", "OFF", "DXF", "SVG"],
    { app: ["^OpenSCAD.*\\.app$"], install: { art: "cask", paket: "openscad@snapshot", groesse: "ca. 100 MB" }, aufgabe: "openscad",
      hinweis: "Die alte Stable-Version 2021.01 ist in Homebrew gesperrt, darum nimmt Friday den aktuellen Entwicklungsstand." }),
  P(6, "rhino", "Rhino 3D / Grasshopper", 0, "https://www.rhino3d.com/", "proprietär", "Kauflizenz (90 Tage Testversion)", "ja", "oeffnen",
    "Friday erkennt Rhino und öffnet STEP/IGES darin.", "RhinoCommon/Python nur in Rhino; Rhino.Compute nur unter Windows",
    ["3DM", "STEP", "IGES", "STL", "OBJ", "DXF"], { app: ["^Rhino.*\\.app$", "^Rhinoceros.*\\.app$"], konto: "Lizenz nötig" }),
  P(7, "sketchup", "SketchUp", 0, "https://www.sketchup.com/", "proprietär", "Abo (SketchUp Free nur im Browser)", "ja", "oeffnen",
    "Friday erkennt SketchUp und öffnet Dateien darin.", "Ruby-API nur innerhalb von SketchUp", ["SKP", "DAE", "STL", "DXF", "IFC"],
    { app: ["^SketchUp.*\\.app$"], konto: "Trimble-Konto/Abo nötig" }),
  P(8, "solidworks", "SolidWorks", 1, "https://www.solidworks.com/", "proprietär", "Kauf/Abo", "nein", "nicht_mac",
    "Läuft nicht auf macOS (nur Windows, auf dem Mac nur über eine Windows-VM).", "API nur unter Windows", ["SLDPRT", "SLDASM", "STEP", "IGES"]),
  P(9, "openfoam", "OpenFOAM", 1, "https://www.openfoam.org/", "GPL (Open Source)", "kostenlos", "eingeschraenkt", "eingeschraenkt",
    "Noch nicht eingebaut: offiziell nur für Linux, auf dem Mac nur über Docker oder Community-Builds. Strömung rechnet Friday deshalb noch nicht.",
    "Kommandozeile (Linux)", ["STL", "OBJ", "VTK"]),
  P(10, "calculix", "CalculiX", 1, "http://www.calculix.de/", "GPL (Open Source)", "kostenlos", "ja", "rechnet",
    "Friday vernetzt ein Bauteil mit Gmsh und rechnet Verformung und Spannung mit CalculiX (Kragarm-Lastfall). Vorher prüft Friday den Rechner an einem Balken mit bekannter Lösung.",
    "Kommandozeile (ccx) + Gmsh-Python", ["INP", "FRD", "DAT"],
    { py: "ccx", install: { art: "conda", paket: "rechenkern", groesse: "ca. 400 MB (mit Gmsh, MeshLab-Python, trimesh)" }, aufgabe: "fem" }),
  P(11, "simscale", "SimScale", 1, "https://www.simscale.com/", "proprietär (Cloud)", "Community-Plan kostenlos (Projekte öffentlich), API nur in Bezahlplänen", "browser", "konto",
    "Nicht eingebaut (Cloud, Daten verlassen den Mac).", "API nur in Bezahlplänen", ["STEP", "STL"], { konto: "SimScale-Konto" }),
  P(12, "gazebo", "Gazebo Sim", 1, "https://gazebosim.org/", "Apache 2.0 (Open Source)", "kostenlos", "eingeschraenkt", "eingeschraenkt",
    "Noch nicht eingebaut: macOS wird nur eingeschränkt unterstützt (Homebrew-Tap osrf/simulation).", "Kommandozeile gz, SDF-Dateien", ["SDF", "URDF", "DAE", "STL", "OBJ"],
    { cli: ["gz"] }),
  P(13, "kicad", "KiCad", 2, "https://www.kicad.org/", "GPL (Open Source)", "kostenlos", "ja", "oeffnen",
    "Friday erkennt KiCad und öffnet es. Schaltpläne/Platinen zeichnest du selbst; automatische Prüfungen per kicad-cli folgen.", "kicad-cli (Export, ERC/DRC) und Python",
    ["KICAD_PCB", "KICAD_SCH", "Gerber", "STEP", "SVG", "PDF"], { app: ["^KiCad\\.app$"], install: { art: "cask", paket: "kicad", groesse: "ca. 5 GB (mit Bibliotheken)" } }),
  P(14, "ltspice", "LTspice", 2, "https://www.analog.com/ltspice", "proprietär, kostenlos (Analog Devices)", "kostenlos", "ja", "oeffnen",
    "Friday erkennt LTspice und öffnet es.", "Kommandozeile auf dem Mac eingeschränkt", ["ASC", "NET", "RAW"],
    { app: ["^LTspice.*\\.app$"], install: { art: "cask", paket: "ltspice", groesse: "ca. 100 MB" } }),
  P(15, "qelectrotech", "QElectroTech", 2, "https://qelectrotech.org/", "GPL (Open Source)", "kostenlos", "ja", "oeffnen",
    "Friday erkennt QElectroTech und öffnet es. Nicht in Homebrew – Installation von der Herstellerseite.", "keine Automatisierungs-Schnittstelle",
    ["QET", "DXF", "PDF", "SVG"], { app: ["^qelectrotech.*\\.app$"] }),
  P(16, "prusaslicer", "PrusaSlicer", 3, "https://www.prusa3d.com/page/prusaslicer_424/", "AGPL (Open Source, wird als eigenes Programm aufgerufen)", "kostenlos", "ja", "rechnet",
    "Friday skaliert das Modell aufs Druckbett, erzeugt echten G-Code und liest Druckzeit und Filament aus.", "Kommandozeile (--export-gcode)",
    ["STL", "3MF", "OBJ", "G-Code"], { app: ["^PrusaSlicer.*\\.app$"], install: { art: "cask", paket: "prusaslicer", groesse: "ca. 150 MB" }, aufgabe: "slicen" }),
  P(17, "cura", "UltiMaker Cura", 3, "https://ultimaker.com/software/ultimaker-cura/", "LGPL (Open Source)", "kostenlos", "ja", "oeffnen",
    "Friday erkennt Cura und öffnet das Druckmodell darin.", "CuraEngine-Kommandozeile braucht vollständige Druckerprofile", ["STL", "3MF", "OBJ", "G-Code"],
    { app: ["^U[Ll]ti[Mm]aker Cura.*\\.app$", "^Cura.*\\.app$"], install: { art: "cask", paket: "ultimaker-cura", groesse: "ca. 600 MB" } }),
  P(18, "meshlab", "MeshLab", 3, "https://www.meshlab.net/", "GPL (Open Source)", "kostenlos", "ja", "rechnet",
    "Friday prüft das Dreiecksnetz mit PyMeshLab (offene Kanten, Löcher, nicht-mannigfaltige Kanten) und speichert eine reparierte Fassung.", "PyMeshLab (Python)",
    ["STL", "PLY", "OBJ", "OFF", "3MF"], { app: ["^MeshLab.*\\.app$"], py: "pymeshlab", install: { art: "conda", paket: "rechenkern", groesse: "im Rechenkern enthalten" }, aufgabe: "netz" }),
  P(19, "meshy", "Meshy AI", 4, "https://www.meshy.ai/", "proprietär (Cloud-KI)", "Credits/Abo, kleines Gratis-Kontingent", "browser", "konto",
    "Nicht eingebaut: Text/Bilder gehen an einen Cloud-Dienst und kosten Credits – nur mit deiner Freigabe und eigenem API-Schlüssel.", "REST-API mit Schlüssel",
    ["GLB", "FBX", "OBJ", "USDZ", "STL"], { konto: "Meshy-Konto + API-Schlüssel" }),
  P(20, "tripo", "Tripo AI", 4, "https://www.tripo3d.ai/", "proprietär (Cloud-KI)", "Credits/Abo, kleines Gratis-Kontingent", "browser", "konto",
    "Nicht eingebaut: Cloud-KI, nur mit deiner Freigabe und eigenem API-Schlüssel.", "REST-API mit Schlüssel", ["GLB", "FBX", "OBJ", "STL"],
    { konto: "Tripo-Konto + API-Schlüssel" }),
  P(21, "unreal", "Unreal Engine 5", 4, "https://www.unrealengine.com/", "proprietär (Quellcode einsehbar)", "kostenlos bis 1 Mio. $ Umsatz", "ja", "oeffnen",
    "Friday erkennt den Epic Games Launcher/Unreal Editor und öffnet ihn. Braucht sehr viel Speicher (über 50 GB) und Xcode.", "Python im Editor",
    ["UASSET", "FBX", "GLB", "USD"], { app: ["^UnrealEditor\\.app$", "^Epic Games Launcher\\.app$"], konto: "Epic-Konto nötig" }),
  P(22, "godot", "Godot Engine", 4, "https://godotengine.org/", "MIT (Open Source)", "kostenlos", "ja", "oeffnen",
    "Friday erkennt Godot und öffnet es. Fridays GLB-Dateien lassen sich direkt in Godot importieren.", "Kommandozeile ohne Fenster (--headless), GDScript",
    ["TSCN", "GLB", "GLTF", "OBJ"], { app: ["^Godot.*\\.app$"], install: { art: "cask", paket: "godot", groesse: "ca. 200 MB" } }),
  P(23, "cadquery", "CadQuery", 5, "https://cadquery.readthedocs.io/", "Apache 2.0 (Open Source)", "kostenlos", "ja", "rechnet",
    "Fridays CAD-Kern: macht aus dem Bauplan echte Volumenkörper und exportiert STEP, STL, 3MF, GLB, OBJ, PLY, IGES, BREP, SVG-Ansichten, DXF-Schnitt, Stückliste und Prüfbericht.",
    "Python", ["STEP", "STL", "3MF", "GLB", "OBJ", "PLY", "IGES", "BREP", "SVG", "DXF"], { py: "cadquery", aufgabe: "bauen" }),
  P(24, "build123d", "build123d", 5, "https://build123d.readthedocs.io/", "Apache 2.0 (Open Source)", "kostenlos", "ja", "nicht_kompatibel",
    "Installiert, aber die verfügbare Version passt nicht zum OpenCascade-Kern von CadQuery 2.8 (Importfehler). Bräuchte eine eigene Python-Umgebung.",
    "Python", ["STEP", "STL", "3MF", "GLB", "SVG", "DXF"], { py: "build123d" }),
  P(25, "houdini", "Houdini", 5, "https://www.sidefx.com/", "proprietär", "Apprentice kostenlos (nicht-kommerziell), sonst Abo", "ja", "oeffnen",
    "Friday erkennt Houdini und öffnet es.", "Python (hou) in Houdini", ["HIP", "BGEO", "FBX", "OBJ", "USD", "GLB"],
    { app: ["^Houdini.*\\.app$"], konto: "SideFX-Konto nötig" }),
  P(26, "zbrush", "ZBrush", 5, "https://www.maxon.net/en/zbrush", "proprietär", "Maxon-Abo", "ja", "oeffnen",
    "Friday erkennt ZBrush und öffnet es.", "keine externe Schnittstelle (ZScript nur intern)", ["ZTL", "OBJ", "FBX", "STL"],
    { app: ["^ZBrush.*\\.app$"], konto: "Maxon-Abo nötig" }),
  P(27, "substance", "Substance 3D Painter", 5, "https://www.adobe.com/products/substance3d-painter.html", "proprietär", "Adobe-Abo", "ja", "oeffnen",
    "Friday erkennt Substance Painter und öffnet es.", "Python nur innerhalb der App", ["SPP", "FBX", "OBJ", "GLB", "Texturen"],
    { app: ["^Adobe Substance 3D Painter.*\\.app$"], konto: "Adobe-Abo nötig" }),
  P(28, "solvespace", "SolveSpace", 5, "https://solvespace.com/", "GPL (Open Source)", "kostenlos", "ja", "oeffnen",
    "Friday erkennt SolveSpace und öffnet es.", "solvespace-cli (Export aus .slvs)", ["SLVS", "STEP", "STL", "DXF", "SVG"],
    { app: ["^SolveSpace.*\\.app$"], install: { art: "cask", paket: "solvespace", groesse: "ca. 20 MB" } }),
  P(29, "tinkercad", "Tinkercad", 5, "https://www.tinkercad.com/", "proprietär (Browser)", "kostenlos mit Autodesk-Konto", "browser", "browser",
    "Nur im Browser. Fridays STL/OBJ kannst du dort selbst importieren.", "keine öffentliche API", ["STL", "OBJ", "SVG"], { konto: "Autodesk-Konto" }),
  P(30, "librecad", "LibreCAD", 5, "https://librecad.org/", "GPL (Open Source)", "kostenlos", "ja", "oeffnen",
    "Friday erkennt LibreCAD und öffnet den DXF-Schnitt darin. Das Homebrew-Paket ist gesperrt (Apple-Prüfung) – Installation von der Herstellerseite.",
    "keine Automatisierungs-Schnittstelle", ["DXF", "DWG (lesen)", "SVG", "PDF"], { app: ["^LibreCAD.*\\.app$"] }),
];

// Programme 31–70 aus dem Beitrags-Katalog. Ehrlichkeitsregel: „rechnet“ nur, wenn Friday das Programm wirklich
// selbst benutzt (Gmsh steckt im FEM-Ablauf). Alles andere wird höchstens erkannt und geöffnet.
const ECHT_GERECHNET = new Set(["gmsh"]);
// Python-Modulname, falls er vom Paketnamen abweicht (für die Erkennung im CAD-Kern).
const PY_MODUL = { ladybug_core: "ladybug" };
{
  const schon = new Set(PROGRAMME.map((p) => p.id));
  let nr = PROGRAMME.length;
  for (const k of KATALOG70) {
    if (schon.has(k.id)) continue;
    const { erkennung = {}, aufgabe: zweck, integration, nr: _nr, ...rest } = k;
    const friday = rest.friday === "rechnet" && !ECHT_GERECHNET.has(k.id) ? "oeffnen" : rest.friday;
    PROGRAMME.push({
      ...rest, nr: ++nr, friday, zweck, automatisierung: rest.automatisierung || integration,
      ...(erkennung.app ? { app: erkennung.app } : {}), ...(erkennung.cli ? { cli: erkennung.cli } : {}),
      ...(erkennung.py ? { py: PY_MODUL[erkennung.py] || erkennung.py } : {}),
    });
  }
}
const NACH_ID = new Map(PROGRAMME.map((p) => [p.id, p]));

// Projektarten aus Kevins Liste (B) mit passender Programm-Reihenfolge.
const PROJEKTARTEN = [
  { id: "schiff", name: "Schiffe und Boote", worte: ["schiff", "boot", "segelboot", "motorboot", "yacht", "kajak"], programme: ["cadquery", "freecad", "blender", "calculix"] },
  { id: "flugzeug", name: "Flugzeuge und Flugzeugkomponenten", worte: ["flugzeug", "jet", "flieger", "rumpf", "cockpit"], programme: ["cadquery", "freecad", "openvsp", "blender", "openfoam", "flightgear"] },
  { id: "turbine", name: "Turbinen und Triebwerksmodelle", worte: ["turbine", "triebwerk", "verdichter"], programme: ["cadquery", "calculix", "freecad", "openfoam"] },
  { id: "tragflaeche", name: "Tragflächen und Aerodynamikmodelle", worte: ["tragfläche", "tragflaeche", "flügel", "fluegel", "aerodynamik", "naca", "strömung", "stroemung"], programme: ["cadquery", "openvsp", "xflr5", "su2", "openfoam", "simscale", "calculix"] },
  { id: "auto", name: "Autos und Fahrzeugkomponenten", worte: ["auto", "fahrzeug", "karosserie", "porsche", "bmw", "felge"], programme: ["cadquery", "blender", "freecad", "fusion", "chrono"] },
  { id: "motorrad", name: "Motorräder und Motoren", worte: ["motorrad", "motor", "zylinderkopf", "kurbelwelle"], programme: ["cadquery", "freecad", "calculix"] },
  { id: "zug", name: "Züge und Schienenfahrzeuge", worte: ["zug", "lok", "waggon", "schiene", "bahn"], programme: ["cadquery", "freecad", "blender"] },
  { id: "roboter", name: "Roboter und mechanische Systeme", worte: ["roboter", "greifer", "mechanik", "gelenk"], programme: ["cadquery", "freecad", "webots", "mujoco", "gazebo", "solvespace", "ros2"] },
  { id: "maschine", name: "Maschinen und Werkzeuge", worte: ["maschine", "werkzeug", "bohrer", "akkuschrauber", "fräse", "fraese"], programme: ["cadquery", "freecad", "calculix"] },
  { id: "getriebe", name: "Getriebe und Antriebssysteme", worte: ["getriebe", "zahnrad", "antrieb", "welle"], programme: ["cadquery", "freecad", "calculix", "fusion"] },
  { id: "gebaeude", name: "Gebäude, Dächer und Architektur", worte: ["haus", "gebäude", "gebaeude", "dach", "architektur", "wohnung"], programme: ["cadquery", "freecad", "bonsai", "sketchup", "blender", "energyplus", "openstudio"] },
  { id: "solar", name: "Solarpaneele und Energiesysteme", worte: ["solar", "photovoltaik", "pv", "energie", "windrad"], programme: ["cadquery", "freecad", "calculix"] },
  { id: "akku", name: "Akkus und Elektronikgehäuse", worte: ["akku", "batterie", "gehäuse", "gehaeuse"], programme: ["cadquery", "freecad", "kicad", "prusaslicer"] },
  { id: "platine", name: "Leiterplatten und elektrische Schaltungen", worte: ["platine", "leiterplatte", "schaltung", "pcb", "schaltplan", "stromlaufplan"], programme: ["kicad", "ltspice", "qelectrotech"] },
  { id: "anlage", name: "Industrielle Anlagen", worte: ["anlage", "fabrik", "förderband", "foerderband", "rohrleitung"], programme: ["cadquery", "freecad", "blender"] },
  { id: "scan", name: "3D-Scans und Rekonstruktion", worte: ["3d-scan", "einscannen", "fotogrammetrie", "punktwolke", "drohnenbilder"], programme: ["meshlab", "cloudcompare", "meshroom", "colmap", "open3d"] },
  { id: "werkstoff", name: "Werkstoffe und Materialdaten", worte: ["werkstoff", "legierung", "materialdaten", "stoffwerte"], programme: ["coolprop", "nist", "materials_project"] },
  { id: "erfindung", name: "Individuelle Erfindungen und Sonderkonstruktionen", worte: [], programme: ["cadquery", "openscad", "freecad", "blender"] },
];
const AUFGABEN_WORTE = [
  { worte: ["festigkeit", "belastung", "verformung", "spannung", "hält das", "haelt das", "aushält", "aushaelt", "tragen", "fem"], programm: "calculix", grund: "Festigkeit/Belastung" },
  { worte: ["3d-druck", "3d druck", "gedruckt", "drucken", "g-code", "gcode", "slicen"], programm: "prusaslicer", grund: "3D-Druck" },
  { worte: ["scan", "punktwolke", "netz reparieren", "mesh"], programm: "meshlab", grund: "Netz/Scan" },
  { worte: ["rendern", "animation", "fbx", "realistisch"], programm: "blender", grund: "Darstellung/Animation" },
  { worte: ["strömung", "stroemung", "aerodynamik", "luftstrom", "cfd"], programm: "openfoam", grund: "Strömung" },
  { worte: ["zeichnung", "dxf", "technische zeichnung"], programm: "freecad", grund: "Zeichnung" },
  { worte: ["ergebnis ansehen", "ergebnisse ansehen", "spannungsbild", "vtk"], programm: "paraview", grund: "Ergebnisse ansehen" },
  { worte: ["heizlast", "energiebedarf", "gebäudeenergie", "gebaeudeenergie"], programm: "energyplus", grund: "Gebäudeenergie" },
  { worte: ["stoffwerte", "materialdaten", "dichte von", "e-modul"], programm: "coolprop", grund: "Werkstoffdaten" },
];

// ---------------------------------------------------------------- Zustand
const ZUSTAND_DATEI = path.join(DATA_DIR, "engine3d.json");
let zustand = { scan: null, installs: {} };
try { zustand = { ...zustand, ...JSON.parse(fs.readFileSync(ZUSTAND_DATEI, "utf8")) }; } catch { /* erster Start */ }
function speichereZustand() {
  try { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(ZUSTAND_DATEI, JSON.stringify(zustand, null, 1)); } catch (e) { console.error("engine3d:", e.message); }
}
export const wurzel = () => path.resolve(process.env.FRIDAY_WERKSTATT_DIR || path.join(os.homedir(), "Friday-Werkstatt"));
const projekteDir = () => path.join(wurzel(), "Projekte");

function programmStatus(p) {
  const s = zustand.scan?.programme?.[p.id];
  const inst = zustand.installs?.[p.id];
  let status, text;
  if (p.friday === "nicht_mac") { status = "nicht_mac"; text = "Nicht für Mac"; }
  else if (s?.installiert && (p.friday === "nicht_kompatibel" || s.defekt)) { status = "nicht_kompatibel"; text = s.defekt ? `Installiert, lädt nicht: ${s.defekt}` : "Installiert, nicht kompatibel"; }
  else if (s?.installiert) { status = "installiert"; text = s.version ? `Installiert · ${s.version}` : "Installiert"; }
  else if (inst?.status === "laeuft") { status = "installiert_gerade"; text = "Wird installiert …"; }
  else if (p.friday === "browser" || p.mac === "browser") { status = "browser"; text = p.konto ? `Browser · ${p.konto}` : "Nur im Browser"; }
  else if (p.friday === "konto") { status = "konto"; text = p.konto || "Konto nötig"; }
  else if (p.friday === "eingeschraenkt") { status = "eingeschraenkt"; text = "Auf dem Mac nur über Umwege"; }
  else if (p.install) { status = "installierbar"; text = `Nicht installiert · ${p.install.groesse}`; }
  else { status = "fehlt"; text = p.konto ? `Nicht installiert · ${p.konto}` : "Nicht installiert · Herstellerseite"; }
  return { status, text, version: s?.version || null, pfad: s?.pfad || null, installJob: inst || null };
}

export function uebersicht() {
  const programme = PROGRAMME.map((p) => {
    const { app, py, cli, ...rest } = p;
    return { ...rest, ...programmStatus(p) };
  });
  const zahl = (st) => programme.filter((p) => p.status === st).length;
  return {
    bereiche: BEREICHE, programme, projektarten: PROJEKTARTEN.map(({ id, name }) => ({ id, name })),
    scan: zustand.scan ? { zeit: zustand.scan.zeit, pakete: zustand.scan.pakete } : null,
    macOnline: isAgentOnline(),
    zaehler: { gesamt: programme.length, installiert: zahl("installiert"), rechnet: programme.filter((p) => p.status === "installiert" && p.friday === "rechnet").length },
    ordner: wurzel(),
  };
}

export async function scanne() {
  if (!isAgentOnline()) return { ok: false, error: "Der Mac ist gerade nicht verbunden." };
  const muster = PROGRAMME.filter((p) => p.app || p.cli).map((p) => ({ id: p.id, app: p.app || [], cli: p.cli || [] }));
  const r = await sendToAgent("engine3d_scan", { value: JSON.stringify({ muster }) }, 90000);
  if (!r?.ok) return { ok: false, error: r?.error || "Erkennung fehlgeschlagen." };
  const programme = {};
  for (const f of r.funde || []) programme[f.id] = { installiert: true, version: (String(f.version || "").match(/\d+(\.\d+)+/) || [f.version || null])[0], pfad: f.pfad || null };
  const pk = r.pakete || {};
  for (const p of PROGRAMME) {
    if (!p.py) continue;
    const v = p.py === "ccx" ? (pk.ccx ? "2.x (conda-forge)" : null) : pk[p.py];
    if (typeof v === "string" && v.startsWith("fehler")) programme[p.id] = { installiert: true, defekt: v.slice(8, 120), version: null, pfad: "friday-cad (Python)" };
    else if (v) programme[p.id] = { installiert: true, version: programme[p.id]?.version || (typeof v === "string" && v !== "ok" ? (p.id === "meshlab" ? `PyMeshLab ${v}` : v) : null), pfad: programme[p.id]?.pfad || "friday-cad (Python)" };
  }
  if (pk.ccx_version && programme.calculix) programme.calculix.version = pk.ccx_version;
  zustand.scan = { zeit: new Date().toISOString(), programme, pakete: pk, macos: r.macos || null };
  speichereZustand();
  return { ok: true, ...uebersicht() };
}

// Nur Programme aus dem Katalog mit Installationsweg – nie beliebige Pakete.
export async function installiere(id) {
  const p = NACH_ID.get(String(id || ""));
  if (!p?.install) return { ok: false, error: "Dieses Programm kann Friday nicht selbst installieren." };
  if (!isAgentOnline()) return { ok: false, error: "Der Mac ist gerade nicht verbunden." };
  const r = await sendToAgent("engine3d_install", { value: JSON.stringify({ art: p.install.art, paket: p.install.paket }) }, 20000);
  if (!r?.ok) return { ok: false, error: r?.error || "Installation konnte nicht starten." };
  for (const q of PROGRAMME) if (q.install?.paket === p.install.paket) zustand.installs[q.id] = { status: "laeuft", job: r.job, start: Date.now() };
  speichereZustand();
  eintragen({ bereich: "werkstatt", titel: `3D-Engine: ${p.name} wird installiert`, details: `${p.install.art} ${p.install.paket}`, quelle: "dashboard" });
  verfolge(r.job, async (job) => {
    for (const q of PROGRAMME) if (q.install?.paket === p.install.paket) zustand.installs[q.id] = { status: job.ok ? "fertig" : "fehler", meldung: job.ok ? "" : String(job.error || job.ausgabe || "").slice(-300) };
    speichereZustand();
    await scanne().catch(() => {});
  });
  return { ok: true, job: r.job };
}

// ---------------------------------------------------------------- Projekte
const slug = (t) => String(t || "projekt").toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "projekt";
const jetzt = () => new Date().toISOString();
function projektPfad(id) {
  const safe = String(id || "");
  if (!/^[a-z0-9-]{3,60}$/.test(safe)) return null;
  const p = path.join(projekteDir(), safe);
  return fs.existsSync(path.join(p, "projekt.json")) ? p : null;
}
function lies(id) { const p = projektPfad(id); if (!p) return null; try { return JSON.parse(fs.readFileSync(path.join(p, "projekt.json"), "utf8")); } catch { return null; } }
function schreibe(pr) {
  const p = path.join(projekteDir(), pr.id);
  pr.geaendert = jetzt();
  fs.writeFileSync(path.join(p, "projekt.json.tmp"), JSON.stringify(pr, null, 1));
  fs.renameSync(path.join(p, "projekt.json.tmp"), path.join(p, "projekt.json"));
}
function protokoll(pr, eintrag) {
  pr.protokoll = [...(pr.protokoll || []), { zeit: jetzt(), ...eintrag }].slice(-300);
}
// Automatische Sicherung: jede Änderung legt eine Version (Plan + Projektdaten) in versionen/ ab.
function sichereVersion(pr, notiz) {
  const dir = path.join(projekteDir(), pr.id, "versionen");
  fs.mkdirSync(dir, { recursive: true });
  const nr = (pr.versionen?.length || 0) + 1;
  const datei = `v${String(nr).padStart(3, "0")}`;
  try { fs.copyFileSync(path.join(projekteDir(), pr.id, "plan.json"), path.join(dir, `${datei}-plan.json`)); } catch { /* kein Plan */ }
  pr.versionen = [...(pr.versionen || []), { nr, zeit: jetzt(), notiz, datei: `versionen/${datei}-plan.json` }];
  fs.writeFileSync(path.join(dir, `${datei}-projekt.json`), JSON.stringify({ ...pr, protokoll: undefined }, null, 1));
}

export function erkenneArt(text) {
  const t = ` ${String(text || "").toLowerCase()} `;
  for (const a of PROJEKTARTEN) if (a.worte.some((w) => new RegExp(`(^|[^a-zäöüß])${w.replace(/[-]/g, "\\-")}`, "i").test(t))) return a;
  return PROJEKTARTEN.find((a) => a.id === "erfindung");
}

// Automatische Programmauswahl: Projektart + Aufgabe → Programme, nur mit echtem Verfügbarkeits-Status.
export function analysiere(text) {
  const art = erkenneArt(text);
  const t = String(text || "").toLowerCase();
  const ids = [...art.programme];
  const gruende = {};
  for (const a of AUFGABEN_WORTE) if (a.worte.some((w) => t.includes(w))) { if (!ids.includes(a.programm)) ids.unshift(a.programm); gruende[a.programm] = a.grund; }
  const vorschlag = ids.map((id) => NACH_ID.get(id)).filter(Boolean).map((p) => {
    const st = programmStatus(p);
    const nutzbar = st.status === "installiert" && p.friday === "rechnet";
    return { id: p.id, name: p.name, status: st.status, text: st.text, nutzbar, grund: gruende[p.id] || art.name, kann: p.kann };
  });
  const nutzbar = vorschlag.filter((v) => v.nutzbar);
  const satz = nutzbar.length
    ? `Für „${art.name}“ nehme ich ${nutzbar.map((v) => v.name).join(", ")}.`
    : `Für „${art.name}“ ist gerade kein passendes Programm einsatzbereit.`;
  const fehlt = vorschlag.filter((v) => !v.nutzbar && v.status === "installierbar").map((v) => v.name);
  return { art: { id: art.id, name: art.name }, vorschlag, satz: fehlt.length ? `${satz} Kostenlos nachinstallierbar: ${fehlt.join(", ")}.` : satz };
}

function kurz(pr) {
  return { id: pr.id, name: pr.name, art: pr.art, status: pr.status, geaendert: pr.geaendert, erstellt: pr.erstellt, teile: pr.teile, abmessungen_mm: pr.abmessungen_mm, masse_kg: pr.masse_kg, laeuft: (pr.laufend || []).length };
}
export function listeProjekte() {
  let namen = [];
  try { namen = fs.readdirSync(projekteDir()); } catch { return []; }
  return namen.map((n) => lies(n)).filter(Boolean).map(kurz).sort((a, b) => String(b.geaendert).localeCompare(String(a.geaendert)));
}
export function holeProjekt(id) { return lies(id); }

export function erstelleProjekt({ name, beschreibung, plan }) {
  if (!plan || !Array.isArray(plan.schritte)) return { ok: false, error: "Kein Bauplan da. Erst in der Werkstatt etwas bauen lassen." };
  const teile = plan.schritte.reduce((n, s) => n + (Array.isArray(s.teile) ? s.teile.length : 0), 0);
  if (!teile) return { ok: false, error: "Der Bauplan hat keine Bauteile." };
  if (teile > 1200) return { ok: false, error: `Zu viele Bauteile (${teile}). Die 3D-Engine rechnet höchstens 1200.` };
  const titel = String(name || plan.titel || "Konstruktion").slice(0, 100);
  const id = `${slug(titel)}-${Date.now().toString(36).slice(-5)}`;
  const dir = path.join(projekteDir(), id);
  fs.mkdirSync(dir, { recursive: true });
  for (const d of ["modell", "teile", "zeichnungen", "export", "simulation", "versionen"]) fs.mkdirSync(path.join(dir, d), { recursive: true });
  const sauber = { titel, kennzahlen: plan.kennzahlen || [], schritte: plan.schritte.map((s) => ({ status: s.status || s.sagen || "", teile: s.teile || [] })) };
  fs.writeFileSync(path.join(dir, "plan.json"), JSON.stringify(sauber));
  const art = erkenneArt(`${titel} ${beschreibung || ""}`);
  const pr = {
    id, name: titel, beschreibung: String(beschreibung || plan.steckbrief?.kurz || "").slice(0, 600), art: art.name, erstellt: jetzt(), geaendert: jetzt(),
    status: "ungeprüft", freigabe: false, teile, kennzahlen: (plan.kennzahlen || []).slice(0, 12),
    programme: [], dateien: [], stueckliste: null, pruefung: null, simulationen: [], versionen: [], protokoll: [], laufend: [],
  };
  protokoll(pr, { programm: "Friday", schritt: "Projekt angelegt", ok: true, meldung: `${teile} Bauteile aus der Werkstatt übernommen` });
  sichereVersion(pr, "Aus der Werkstatt übernommen");
  schreibe(pr);
  eintragen({ bereich: "werkstatt", titel: `3D-Projekt angelegt: ${titel}`, details: `${teile} Bauteile · ${art.name}`, quelle: "dashboard" });
  return { ok: true, projekt: pr };
}

const AUFGABEN = {
  bauen: { programm: "cadquery", titel: "CAD-Modell, Formate & Prüfung" },
  fem: { programm: "calculix", titel: "Festigkeit (FEM)" },
  netz: { programm: "meshlab", titel: "Netzprüfung & Reparatur" },
  openscad: { programm: "openscad", titel: "OpenSCAD-Gegenprobe" },
  slicen: { programm: "prusaslicer", titel: "3D-Druck (G-Code)" },
  blender: { programm: "blender", titel: "Blender-Export & Vorschau" },
  freecad: { programm: "freecad", titel: "FreeCAD-Dokument" },
};
export function aufgabenListe() { return Object.entries(AUFGABEN).map(([id, a]) => ({ id, ...a, name: NACH_ID.get(a.programm)?.name })); }

export async function starteAufgabe(id, aufgabe, opt = {}) {
  const pr = lies(id);
  if (!pr) return { ok: false, error: "Projekt nicht gefunden." };
  const a = AUFGABEN[aufgabe];
  if (!a) return { ok: false, error: "Unbekannte Aufgabe." };
  const prog = NACH_ID.get(a.programm);
  const st = programmStatus(prog);
  if (st.status !== "installiert") return { ok: false, error: `${prog.name} ist nicht installiert (${st.text}).` };
  if (!isAgentOnline()) return { ok: false, error: "Der Mac ist gerade nicht verbunden." };
  if ((pr.laufend || []).some((l) => l.aufgabe === aufgabe)) return { ok: false, error: `${a.titel} läuft schon.` };
  const braucht = { netz: "STL", openscad: null, blender: "GLB", freecad: "STEP" }[aufgabe];
  if (braucht && !(pr.dateien || []).some((d) => d.format === braucht)) return { ok: false, error: "Erst „CAD-Modell, Formate & Prüfung“ rechnen lassen." };
  const o = {};
  if (aufgabe === "fem") {
    o.teil = Math.round(Number(opt.teil) || 0);
    o.kraft_n = Number(opt.kraft_n) || 1000;
    if (!o.teil && pr.stueckliste?.length) {
      const kandidat = [...pr.stueckliste].filter((s) => !/gummi|glas|solar|ziegel/i.test(s.werkstoff)).sort((x, y) => y.masse_kg - x.masse_kg)[0];
      o.teil = kandidat?.nr || 1;
    }
    if (!o.teil) o.teil = 1;
  }
  if (aufgabe === "slicen") { o.max_mm = Math.min(300, Math.max(20, Number(opt.max_mm) || 180)); o.fuellung = Math.min(100, Math.max(0, Number(opt.fuellung) || 15)); }
  if (st.pfad && !String(st.pfad).startsWith("friday-cad")) o.programm = st.pfad;
  const r = await sendToAgent("engine3d_start", { value: JSON.stringify({ aufgabe, projekt: pr.id, opt: o }) }, 20000);
  if (!r?.ok) return { ok: false, error: r?.error || "Mac-Agent hat die Aufgabe nicht angenommen." };
  pr.laufend = [...(pr.laufend || []), { aufgabe, job: r.job, start: jetzt(), titel: a.titel, programm: prog.name }];
  protokoll(pr, { programm: prog.name, schritt: `${a.titel} gestartet`, ok: true, meldung: o.teil ? `Bauteil ${o.teil}, ${o.kraft_n} N` : "" });
  schreibe(pr);
  verfolge(r.job, (job) => aufgabeFertig(pr.id, aufgabe, prog, job));
  return { ok: true, job: r.job, titel: a.titel };
}

function relativ(pr, abs) {
  const basis = path.join(projekteDir(), pr.id);
  const rel = path.relative(basis, abs);
  return rel.startsWith("..") ? null : rel;
}
function merkeDateien(pr, liste, programm) {
  const neu = (liste || []).map((d) => ({ datei: d.datei || relativ(pr, d.pfad || "") || "", format: d.format, bytes: d.bytes || 0, programm: d.programm || programm, zeit: jetzt() })).filter((d) => d.datei);
  const alte = (pr.dateien || []).filter((d) => !neu.some((n) => n.datei === d.datei));
  pr.dateien = [...alte, ...neu];
}

function aufgabeFertig(id, aufgabe, prog, job) {
  const pr = lies(id);
  if (!pr) return;
  pr.laufend = (pr.laufend || []).filter((l) => l.job !== job.id);
  const e = job.ergebnis;
  if (!job.ok || !e?.ok) {
    const fehler = String(e?.error || job.error || "Unbekannter Fehler").slice(0, 400);
    protokoll(pr, { programm: prog.name, schritt: AUFGABEN[aufgabe].titel, ok: false, meldung: fehler, dauer_s: job.dauer_s });
    pr.letzterFehler = { zeit: jetzt(), aufgabe, fehler };
    schreibe(pr);
    eintragen({ bereich: "werkstatt", titel: `3D-Engine: ${AUFGABEN[aufgabe].titel} fehlgeschlagen`, details: `${pr.name}: ${fehler}`, quelle: "system", ok: false });
    return;
  }
  let meldung = "";
  if (aufgabe === "bauen") {
    merkeDateien(pr, e.dateien, "CadQuery");
    pr.abmessungen_mm = e.abmessungen_mm; pr.masse_kg = e.masse_kg; pr.stueckliste = e.stueckliste; pr.pruefung = e.pruefung;
    pr.cadFehler = e.fehler || [];
    const g = e.pruefung?.geometrie;
    pr.status = g && g.gueltig === g.von && !(e.fehler || []).length ? "rechnerisch geprüft" : "Prüfung mit Befunden";
    meldung = `${e.teile_gebaut}/${e.teile_geplant} Teile, ${e.dateien?.length || 0} Dateien, ${g?.gueltig}/${g?.von} gültig, ${e.pruefung?.ueberschneidungen?.treffer ?? "?"} Überschneidungen`;
  } else if (aufgabe === "fem") {
    pr.simulationen = [...(pr.simulationen || []), { zeit: jetzt(), ...e }].slice(-30);
    meldung = `Bauteil ${e.teil}: ${e.max_verschiebung_mm} mm Verformung, ${e.max_vergleichsspannung_mpa} MPa, Sicherheit ${e.sicherheit_gegen_fliessen ?? "–"} (Prüfrechnung ${e.pruefrechnung?.abweichung_prozent} %)`;
  } else if (aufgabe === "netz") {
    merkeDateien(pr, e.dateien, "MeshLab"); pr.netz = { zeit: jetzt(), vorher: e.vorher, nachher: e.nachher, schritte: e.schritte, programm: e.programm };
    meldung = `vorher ${e.vorher?.nicht_mannigfaltige_kanten} nicht-mannigfaltige / ${e.vorher?.offene_kanten} offene Kanten, nachher ${e.nachher?.nicht_mannigfaltige_kanten} / ${e.nachher?.offene_kanten}`;
  } else if (aufgabe === "openscad") {
    merkeDateien(pr, e.dateien, "OpenSCAD"); pr.gegenprobe = { zeit: jetzt(), ...e };
    meldung = `Maße OpenSCAD ${e.abmessungen_mm?.join(" × ")} mm, Abweichung ${e.abweichung_mm ?? "?"} mm`;
  } else if (aufgabe === "slicen") {
    merkeDateien(pr, e.dateien, "PrusaSlicer"); pr.druck = { zeit: jetzt(), ...e };
    meldung = `Druckzeit ${e.druckzeit || "?"}, ${e.filament_cm3 || "?"} cm³ Filament, Maßstab ${e.massstab}`;
  } else if (aufgabe === "blender" || aufgabe === "freecad") {
    merkeDateien(pr, e.dateien, prog.name);
    if (aufgabe === "freecad") pr.freecad = { zeit: jetzt(), volumen_cm3: e.volumen_cm3, abmessungen_mm: e.abmessungen_mm, koerper: e.koerper, gueltig: e.gueltig, programm: e.programm };
    if (aufgabe === "blender") pr.vorschau = (e.dateien || []).map((d) => relativ(pr, d.pfad)).find((d) => /\.png$/.test(d || "")) || pr.vorschau;
    meldung = `${(e.dateien || []).length} Dateien`;
  }
  if (!pr.programme.includes(prog.name)) pr.programme.push(prog.name);
  protokoll(pr, { programm: e.programm || prog.name, schritt: AUFGABEN[aufgabe].titel, ok: true, meldung, dauer_s: job.dauer_s });
  delete pr.letzterFehler;
  sichereVersion(pr, `${AUFGABEN[aufgabe].titel} gerechnet`);
  schreibe(pr);
  eintragen({ bereich: "werkstatt", titel: `3D-Engine: ${AUFGABEN[aufgabe].titel}`, details: `${pr.name}: ${meldung}`, quelle: "system" });
}

// ---------------------------------------------------------------- Überwachung laufender Prozesse
const verfolgt = new Map();
function verfolge(job, fertig) {
  if (!job) return;
  verfolgt.set(job, { fertig, start: Date.now() });
  tick();
}
let timer = null;
function tick() {
  if (timer || !verfolgt.size) return;
  timer = setTimeout(async () => {
    timer = null;
    for (const [job, v] of [...verfolgt]) {
      const r = await sendToAgent("engine3d_job", { value: JSON.stringify({ job }) }, 15000).catch(() => null);
      if (r?.ok && r.status && r.status !== "laeuft") {
        verfolgt.delete(job);
        try { await v.fertig({ id: job, ok: r.status === "fertig", ergebnis: r.ergebnis, error: r.error, ausgabe: r.ausgabe, dauer_s: r.dauer_s }); } catch (e) { console.error("engine3d:", e.message); }
      } else if (r && !r.ok && /unbekannt/i.test(r.error || "")) {
        verfolgt.delete(job); // Mac-Agent wurde neu gestartet – Job ist verloren
        try { await v.fertig({ id: job, ok: false, error: "Der Mac-Agent wurde während der Berechnung neu gestartet." }); } catch { /* egal */ }
      } else if (Date.now() - v.start > 45 * 60000) {
        verfolgt.delete(job);
        try { await v.fertig({ id: job, ok: false, error: "Zeitüberschreitung (45 Minuten)." }); } catch { /* egal */ }
      }
    }
    tick();
  }, 3000);
}
// Nach einem Server-Neustart hängende Aufgaben aufräumen.
try {
  for (const p of listeProjekte()) {
    const pr = lies(p.id);
    if (pr?.laufend?.length) {
      for (const l of pr.laufend) protokoll(pr, { programm: l.programm, schritt: l.titel, ok: false, meldung: "Abgebrochen: Friday wurde neu gestartet." });
      pr.laufend = [];
      schreibe(pr);
    }
  }
  for (const k of Object.keys(zustand.installs || {})) if (zustand.installs[k]?.status === "laeuft") zustand.installs[k] = { status: "unbekannt" };
} catch { /* erster Start */ }

export async function oeffne(id, programmId, datei) {
  const pr = lies(id);
  if (!pr) return { ok: false, error: "Projekt nicht gefunden." };
  const prog = programmId ? NACH_ID.get(programmId) : null;
  if (programmId && !prog) return { ok: false, error: "Unbekanntes Programm." };
  const st = prog ? programmStatus(prog) : null;
  if (prog && (st.status !== "installiert" || !st.pfad || st.pfad.startsWith("friday-cad"))) return { ok: false, error: `${prog.name} ist auf dem Mac nicht als App installiert.` };
  let rel = datei ? String(datei) : "";
  if (prog && !rel) {
    const wunsch = { blender: ["BLEND", "GLB"], freecad: ["FCStd (FreeCAD nativ)", "STEP"], prusaslicer: ["G-Code", "3MF"], cura: ["3MF", "STL"], openscad: ["SCAD (OpenSCAD nativ)"], librecad: ["DXF (Schnitt halbe Höhe)"], meshlab: ["PLY", "STL"] }[prog.id] || ["STEP", "STL"];
    rel = wunsch.map((w) => (pr.dateien || []).find((d) => d.format === w || d.format.startsWith(w))?.datei).find(Boolean) || "";
  }
  const r = await sendToAgent("engine3d_oeffnen", { value: JSON.stringify({ projekt: pr.id, datei: rel, app: st?.pfad || "" }) }, 20000);
  if (!r?.ok) return { ok: false, error: r?.error || "Öffnen fehlgeschlagen." };
  return { ok: true, geoeffnet: rel || "Projektordner", programm: prog?.name || "Finder" };
}

// Projektdatei ausliefern (nur Bilder/Zeichnungen/Text für die Vorschau, nur innerhalb des Projekts).
export function dateiPfad(id, rel) {
  const p = projektPfad(id);
  if (!p) return null;
  const abs = path.resolve(p, String(rel || ""));
  if (!abs.startsWith(p + path.sep)) return null;
  if (!/\.(png|svg|csv|json|scad|dxf|stl|step|glb|gcode|obj|ply|3mf|igs|iges|brep|fcstd|blend|fbx)$/i.test(abs)) return null;
  return fs.existsSync(abs) ? abs : null;
}

// ---------------------------------------------------------------- Sprache
const norm = (t) => String(t || "").toLowerCase().replace(/[.,!?]/g, " ").replace(/\s+/g, " ").trim();
export async function quickCommand(text, holeLetztenBau) {
  const t = norm(text);
  if (!t) return null;
  if (/(welche|was für|was fuer) (3d[- ]?)?(programme|software|cad[- ]programme)/.test(t) || /3d[- ]?engine status/.test(t)) {
    if (isAgentOnline()) await scanne().catch(() => {});
    const u = uebersicht();
    const inst = u.programme.filter((p) => p.status === "installiert").map((p) => p.name);
    return { answer: inst.length ? `Von den ${PROGRAMME.length} Programmen sind ${inst.length} einsatzbereit: ${inst.join(", ")}.` : `Auf dem Mac ist noch keines der ${PROGRAMME.length} Programme installiert.`, actions: ["engine3d"] };
  }
  if (/(speicher|übernimm|uebernimm|leg).*(als|in die|ein) (3d[- ]?)?(projekt|engine)/.test(t)) {
    const bau = holeLetztenBau?.();
    if (!bau?.plan?.schritte?.length) return { answer: "In der Werkstatt ist gerade nichts gebaut, Chef.", actions: [] };
    const r = erstelleProjekt({ name: bau.plan.titel || bau.wunsch, beschreibung: bau.wunsch, plan: bau.plan });
    if (!r.ok) return { answer: r.error, actions: [] };
    const s = programmStatus(NACH_ID.get("cadquery"));
    if (s.status === "installiert" && isAgentOnline()) await starteAufgabe(r.projekt.id, "bauen");
    return { answer: `Projekt „${r.projekt.name}“ ist angelegt. Ich rechne das CAD-Modell und prüfe die Geometrie.`, actions: ["engine3d"] };
  }
  const aufgaben = [
    [/(berechne|rechne|prüf|pruef).*(festigkeit|belastung|verformung)/, "fem", "Ich rechne die Festigkeit mit CalculiX."],
    [/(mach|erzeug|erstell).*(g-?code)|(slice|slicen)|(druck|drucke) (das|es) (aus|vor)/, "slicen", "Ich bereite den 3D-Druck mit PrusaSlicer vor."],
    [/(prüf|pruef|reparier).*(netz|mesh)/, "netz", "Ich prüfe das Netz mit MeshLab."],
  ];
  for (const [re, aufgabe, satz] of aufgaben) {
    if (!re.test(t)) continue;
    const letzt = listeProjekte()[0];
    if (!letzt) return { answer: "Es gibt noch kein 3D-Projekt. Sag zuerst: Speichere das als Projekt.", actions: [] };
    const r = await starteAufgabe(letzt.id, aufgabe, {});
    return { answer: r.ok ? `${satz} Projekt: ${letzt.name}.` : r.error, actions: ["engine3d"] };
  }
  const oeffnen = t.match(/öffne (das|es|das projekt|das modell) in (blender|freecad|prusaslicer|cura|openscad|meshlab|librecad|fusion|rhino)/);
  if (oeffnen) {
    const letzt = listeProjekte()[0];
    if (!letzt) return { answer: "Es gibt noch kein 3D-Projekt.", actions: [] };
    const id = { "fusion": "fusion", "rhino": "rhino" }[oeffnen[2]] || oeffnen[2];
    const r = await oeffne(letzt.id, id);
    return { answer: r.ok ? `Ich öffne ${letzt.name} in ${r.programm}.` : r.error, actions: [] };
  }
  return null;
}
