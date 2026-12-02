# 3D-Engine mit 70 Programmen (v2.9.0)

Die 3D-Engine (Werkstatt → **⚙ 3D-Engine**) kennt jetzt **70 statt 30 Programme** in 12 Bereichen. Die neuen 40 stammen aus einem geprüften Beitrag im öffentlichen Bereich [friday-beitraege](https://github.com/Kevin-FRIDAY/friday-beitraege) (Lizenz MIT).

Was neu ist:
- 6 neue Bereiche: Fahrzeug- & Verkehrssimulation, Luftfahrt & Aerodynamik, Robotik & Automatisierung, 3D-Scanning & Rekonstruktion, Werkstoffe & Materialdaten, Architektur, BIM & Gebäudetechnik.
- Friday erkennt die neuen Programme auf dem Mac (Knopf **Programme erkennen**). ParaView und CloudCompare lassen sich kostenlos per Knopf installieren.
- Neue Projektarten: Schiffe/Boote, 3D-Scans, Werkstoffe. Flugzeuge, Tragflächen, Roboter und Gebäude bekommen passende Spezialprogramme vorgeschlagen (z. B. OpenVSP, Webots, EnergyPlus).

**Ehrlich:** Von den 40 neuen Programmen rechnet Friday nur mit Gmsh selbst (steckt schon in der Festigkeitsrechnung). Alle anderen werden erkannt und geöffnet oder stehen mit ihrem echten Stand in der Liste (Konto nötig, nur über Umwege, läuft nicht auf dem Mac).

Sprache: „Welche 3D-Programme habe ich?“

## Die neuen Programme 31–70

| Nr | Programm | Bereich | Mac | Kosten | Stand |
|---|---|---|---|---|---|
| 31 | OpenModelica | Maschinenbau & Simulation | eingeschraenkt | kostenlos | Noch nicht eingebaut: Systemsimulation (Modelica). Die offizielle macOS-Unterstützung ist eingeschränkt; Erkennung des Compilers, sobald er da ist. |
| 32 | Elmer FEM | Maschinenbau & Simulation | ja | kostenlos | Noch nicht eingebaut: Multiphysik-FEM. Erkennung von ElmerSolver/ElmerGrid, sobald sie installiert sind (Herstellerseite/Conda). |
| 33 | MOOSE Framework | Maschinenbau & Simulation | ja | kostenlos | Noch nicht eingebaut: Multiphysik. Muss selbst mit CMake/Xcode gebaut werden. |
| 34 | Gmsh | Maschinenbau & Simulation | ja | kostenlos | Vernetzt Bauteile als Teil der Festigkeitsrechnung (FEM); eigenständiges Programm wird zusätzlich erkannt. |
| 35 | ParaView | Maschinenbau & Simulation | ja | kostenlos | Erkennt ParaView und öffnet Simulationsdaten (VTK) darin. |
| 36 | Code_Aster | Maschinenbau & Simulation | eingeschraenkt | kostenlos | Noch nicht eingebaut: mechanische FEM. Offiziell nur für Linux; auf dem Mac nur über Docker. |
| 37 | SALOME Platform | Maschinenbau & Simulation | eingeschraenkt | kostenlos | Noch nicht eingebaut. Offiziell nur für Linux/Windows; auf dem Mac nur über Docker. |
| 38 | OpenSees | Maschinenbau & Simulation | ja | kostenlos | Noch nicht eingebaut: Tragwerks-FEM. Grundsätzlich über das Python-Paket openseespy machbar. |
| 39 | CARLA Simulator | Fahrzeug- & Verkehrssimulation | nein | kostenlos | Läuft nicht auf macOS (offiziell nur Windows/Linux). |
| 40 | Project Chrono | Fahrzeug- & Verkehrssimulation | ja | kostenlos | Noch nicht eingebaut. Muss selbst mit CMake gebaut werden. |
| 41 | TORCS | Fahrzeug- & Verkehrssimulation | eingeschraenkt | kostenlos | Noch nicht eingebaut. Auf dem Mac nur selbst gebaut mit X11/Umwegen. |
| 42 | OpenVSP | Luftfahrt & Aerodynamik | ja | kostenlos | Erkennt OpenVSP und öffnet Flugzeuggeometrien darin. |
| 43 | SU2 | Luftfahrt & Aerodynamik | ja | kostenlos | Noch nicht eingebaut: CFD. Erkennung von SU2_CFD, sobald es installiert ist (Selbstbau/Conda). |
| 44 | XFLR5 | Luftfahrt & Aerodynamik | eingeschraenkt | kostenlos | Noch nicht eingebaut. XFLR5 ist ein Windows-Programm; auf dem Mac nur über Wine/Umwege. |
| 45 | FlightGear | Luftfahrt & Aerodynamik | ja | kostenlos | Erkennt FlightGear und startet es. Mitlaufende Rechnungen ließen sich über das Netzwerkprotokoll steuern. |
| 46 | JSBSim | Luftfahrt & Aerodynamik | ja | kostenlos | Noch nicht eingebaut. Grundsätzlich über das Python-Paket jsbsim machbar. |
| 47 | ROS 2 | Robotik & Automatisierung | eingeschraenkt | kostenlos | Noch nicht eingebaut. macOS wird nur eingeschränkt unterstützt; offizieller Weg ist Linux/Docker. |
| 48 | MoveIt 2 | Robotik & Automatisierung | eingeschraenkt | kostenlos | Noch nicht eingebaut. Setzt ROS 2 voraus (Linux/Docker). |
| 49 | NVIDIA Isaac Sim | Robotik & Automatisierung | nein | kostenlos (Einzelplatz), braucht RTX-GPU/Cloud | Läuft nicht auf dem Mac: braucht NVIDIA-RTX-Hardware; nur über Cloud/Umwege. |
| 50 | Webots | Robotik & Automatisierung | ja | kostenlos | Erkennt Webots und öffnet es. Roboter- und Sensor-Simulationen laufen im eigenen Fenster. |
| 51 | MuJoCo | Robotik & Automatisierung | ja | kostenlos | Noch nicht eingebaut. Grundsätzlich über das Python-Paket mujoco machbar. |
| 52 | FreeCAD Path Workbench | 3D-Druck & Fertigung | ja | kostenlos | Noch nicht eingebaut. Friday erkennt die Path-Workbench zusammen mit FreeCAD; Werkzeugwege muss FreeCAD selbst rechnen. |
| 53 | LinuxCNC | 3D-Druck & Fertigung | nein | kostenlos | Läuft nicht auf macOS: braucht Linux mit Echtzeiterweiterung. |
| 54 | Kiri:Moto | 3D-Druck & Fertigung | ja | kostenlos | Erkennt die Kiri:Moto-Desktop-App und öffnet Druckmodelle darin; Fräsen, Laser und G-Code macht Kiri:Moto lokal im eigenen Fenster. |
| 55 | Meshroom | 3D-Scanning & Rekonstruktion | eingeschraenkt | kostenlos | Noch nicht eingebaut. Die Tiefenberechnung braucht CUDA (NVIDIA); auf Apple-Silicon eingeschränkt. |
| 56 | 3DF Zephyr | 3D-Scanning & Rekonstruktion | ja | Kauflizenz; kostenlose Testversion | Erkennt 3DF Zephyr und öffnet es. |
| 57 | CloudCompare | 3D-Scanning & Rekonstruktion | ja | kostenlos | Erkennt CloudCompare und öffnet Punktwolken/Scans darin; Mesh-Reparatur macht MeshLab. |
| 58 | Open3D | 3D-Scanning & Rekonstruktion | ja | kostenlos | Noch nicht eingebaut. Grundsätzlich über das Python-Paket open3d machbar. |
| 59 | COLMAP | 3D-Scanning & Rekonstruktion | ja | kostenlos | Noch nicht eingebaut. Erkennung der Kommandozeile, sobald COLMAP installiert ist (Homebrew). |
| 60 | OpenDroneMap | 3D-Scanning & Rekonstruktion | eingeschraenkt | kostenlos | Noch nicht eingebaut. Läuft auf dem Mac nur in Docker. |
| 61 | Materials Project | Werkstoffe & Materialdaten | browser | kostenlos mit Konto (API-Schlüssel) | Nicht eingebaut: Werkstoffdaten liegen in der Cloud. Abfragen nur mit Freigabe und eigenem API-Schlüssel. |
| 62 | NIST Materials Data | Werkstoffe & Materialdaten | browser | kostenlos | Frei zugängliche Referenzdaten im Web – Friday öffnet die Seiten; maschinelle Abfragen je Dienst unterschiedlich. |
| 63 | CoolProp | Werkstoffe & Materialdaten | ja | kostenlos | Noch nicht eingebaut. Grundsätzlich über das Python-Paket CoolProp machbar. |
| 64 | Bonsai BIM | Architektur, BIM & Gebäudetechnik | ja | kostenlos | Noch nicht eingebaut. Bonsai läuft als Blender-Add-on; IFC-Bauwerke öffnet Friday über Blender, sobald Bonsai erkannt wird. |
| 65 | IfcOpenShell | Architektur, BIM & Gebäudetechnik | ja | kostenlos | Noch nicht eingebaut. Grundsätzlich über das Python-Paket ifcopenshell machbar. |
| 66 | Speckle | Architektur, BIM & Gebäudetechnik | browser | kostenlos (eigener Server möglich), Cloud-Konto | Nicht eingebaut: Austausch über Cloud oder eigenen Server – nur mit Freigabe. |
| 67 | EnergyPlus | Architektur, BIM & Gebäudetechnik | ja | kostenlos | Noch nicht eingebaut. Erkennung der Kommandozeile (energyplus), sobald EnergyPlus installiert ist. |
| 68 | OpenStudio | Architektur, BIM & Gebäudetechnik | ja | kostenlos | Erkennt OpenStudio und öffnet es. |
| 69 | Ladybug Tools | Architektur, BIM & Gebäudetechnik | ja | kostenlos | Noch nicht eingebaut. Grundsätzlich über die Python-Pakete (ladybug-core) machbar. |
| 70 | Rhino 3D / Grasshopper – Automatisierungsmodule | Spezialwerkzeuge | ja | in der Rhino-Lizenz enthalten | Noch nicht eingebaut: parametrische Abläufe und Optimierung laufen in Rhino/Grasshopper. Friday erkennt Rhino und öffnet Dateien darin. |
