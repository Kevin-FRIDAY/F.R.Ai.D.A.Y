# Friday – generative CAD / engineering workshop (v1.206.3)

## Ziel

Die 3D-Werkstatt soll nicht Videoinhalte nachzeichnen. Friday soll selbst Konstruktionen aus einem Bauauftrag erzeugen: Architekturmodelle und Maschinenbau-Baugruppen mit nachvollziehbaren Einzelteilen und Abmessungen.

## In dieser Entwicklungsstufe

- Lokaler parametrischer Axialturbinen-Generator ohne Cloud-KI-Aufruf.
- Sieben Baugruppen: Fundament/Rahmen, Gehäuse/Strömungskanal, Welle/Lager, mehrstufiger Verdichter, Brennkammer/Einspritzung, Turbinenstufen/Abgas und Anbauteile/Sensorik.
- Einzelne Bauteile mit Positionen, Abmessungen und Namen; Durchmesser und Länge werden aus dem Bauauftrag gelesen und auf sichere Modellgrenzen beschränkt.
- Sprachbefehl und Werkstatt-Eingabe starten denselben Konstruktionsablauf.
- Lokaler nativer CAD-Kern auf dem Mac: Der Mac-Agent übergibt den validierten Bauplan an CadQuery/OpenCascade und erstellt echte STEP- (B-Rep) und STL-Dateien. Die Quelldaten verlassen den Mac-Agenten nicht; exportiert wird nach `~/Friday/Konstruktionen`. Export nur bis 1.200 Bauteile und nur bei verbundenem Mac; größere Modelle (z. B. Wohnhäuser) bleiben Hologramm.
- Der native Export läuft automatisch nach einem fertigen Bauplan, wenn der Mac-Agent verbunden und CadQuery eingerichtet ist. Ohne Verbindung bleibt das interaktive Friday-Hologramm verfügbar und der Job meldet den fehlenden CAD-Export.
- Wohnkomplex-Generator: bis zu 12 oberirdische Etagen (iPhone-flüssig); Treppenstufen, Aufzugskabine, Führungsschienen, Schacht-/Kabinentüren und Rufknopf je Etage.
- Lokale parametrische Objektfamilien für Tragflächen (Spannweite/Flügeltiefe), Satteldächer (First, Sparren, Dachlatten, Befestigungen), Photovoltaikmodule (60 einzeln benannte Zellen, Rahmen, Befestigungen) und Akkuschrauber (Gehäuse, Motor-/Getriebegehäuse, Futter, Griff, Akku, Schrauben).
- Friday nutzt zusätzlich seine vorhandenen parametrischen Vorlagen und den generischen Bauplan-Modus für Fahrzeug-, Flugzeug-, Schiffs- und Maschinenmodelle. Die Abdeckung ist je Objektfamilie unterschiedlich und wird schrittweise durch echte lokale Vorlagen erweitert.

## Bedienung

Werkzeug-Menü → Werkstatt (3D), danach beispielsweise:
- „Baue eine Axialturbine mit 3 m Durchmesser und 8 m Länge.“
- „Baue einen Wohnkomplex mit 12 Etagen.“ (höchstens 12 Etagen, damit das Hologramm auf dem iPhone flüssig bleibt)
- „Konstruiere eine Tragfläche mit 18 m Spannweite.“ (generischer Bauplan-Modus; Maße und Geometrie werden als Konzeptmodell ausgegeben.)

Nach dem Aufbau erzeugt der verbundene Mac-Agent zusätzlich `*.step` und `*.stl` unter `~/Friday/Konstruktionen`. Einmalige Einrichtung auf dem Mac: im Friday-Projektordner `bash mac-agent/cad/install.command` ausführen und danach Friday/Mac-Agent neu starten. Der Installer richtet eine getrennte Python-3.12-Umgebung mit CadQuery ein; Fridays vorhandenes Python bleibt unverändert.

## Wichtige Abgrenzung

Die Turbine ist ein parametrisches Konzept-/Lehrmodell, kein fertiger Fertigungsdatensatz. Es fehlen insbesondere reale Strömungsberechnung, Thermodynamik, Werkstoffauswahl, Festigkeits-/Schwingungsnachweise, Toleranzen, Dichtungs- und Lagerberechnung sowie Fertigungszeichnungen. STL enthält nur ein Dreiecksnetz; STEP speichert die erzeugten CAD-Körper als B-Rep. Der Export übernimmt die Friday-Bauteilgeometrie, ist aber keine Fertigungsfreigabe. Gewinde, Passungen, Verrundungen, Bohrungslogik, Material- und Festigkeitsnachweise sowie automatische Kollisionsprüfung sind noch nicht vollständig umgesetzt.

Der bestehende Hausgenerator ist weiterhin ein schematischer Architekturentwurf. Die Ergänzungen bilden Aufzug und Treppenläufe sichtbar ab, ersetzen aber keine genehmigungsfähige Planung, Statik oder TGA-Fachplanung.

## Nächste Ausbaustufen

1. Objektfamilien systematisch ausbauen: komplexere PV-Anlagen, Motoren/Getriebe, Autos/Züge und Landmarken; jeweils mit wiederverwendbaren Baugruppen und Stücklisten.
2. Generischer parametrischer Bauteilbaukasten (Profile, Bohrungen, Flansche, Lager, Wellen, Schraubverbindungen, Wand-/Deckenöffnungen).
3. Native CAD-Kern vertiefen: boolesche Operationen, Verrundungen, Gewinde, Bemaßungen, FCStd-Export und Konstruktionsprüfungen.
4. Vollständiger Architektur-Editor mit frei definierbaren Grundrissen, Treppenläufen, Aufzugsschächten, Türen/Fenstern und Geschossbeziehungen.
5. Konstruktionsprüfung und Plausibilitätsregeln mit Warnungen statt erfundener Maße.

## Neu in 1.207.0: mehr Details, schönere Optik

- **Turbine:** 368 Teile, Schaufeln mit Anstellwinkel, mehr Schaufeln je Stufe, Gehäuse durchsichtig – du siehst Verdichter, Brennkammer und Turbinenstufen von außen.
- **Tragfläche:** echtes NACA-2412-Profil, Holme, Rippen, Landeklappen, Querruder, Winglets, Tanks, Positionslichter. Die rechte Seite ist durchsichtig.
- **Solarmodul:** 60 Zellen mit je 3 Busbars, Solarglas, Alu-Rahmen, Anschlussdose, Kabel mit MC4-Steckern, Montageschienen.
- **Satteldach:** Sparren, Pfetten, Kehlbalken, Lattung, Ziegelreihen, Firstziegel, Dachrinnen, Dachfenster und Schornstein – jetzt richtig herum (vorher stand das Dach wie ein „V“).
- **Akkuschrauber:** echte Gehäusekontur mit Softgrip, Drehmomentring mit Rastrippen, Schnellspannfutter mit Backen, Bit, Akku mit Ladeanzeige.
- **Optik „Massiv“:** Werkstoffe Aluminium, Titan, Kupfer, Gummi, Solarzelle, Ziegel und Holz; gefaste Kanten; weicheres Fülllicht; kleine Objekte werden nah gezeigt.
- Der STEP/STL-Export übernimmt jetzt auch gedrehte Teile (Schaufeln, Dachsparren, Winglets).

 
## Neu in 1.208.0: Engineering Hub / Datenquellen

Die 3D-Werkstatt erhält eine integrierte Bibliothek mit kuratierten Quellen für 3D-Modelle, CAD-Bauteile, BIM, Werkstoffe, Fahrzeugdaten, Gelände und Forschung.

- **Live-Suche ohne zusätzlichen Schlüssel:** Sketchfab (herunterladbare Modelle suchen; für den Download in Fridays lokale Modellbibliothek bleibt der Sketchfab-Token erforderlich), NASA NTRS, NHTSA vPIC, PubChem und OpenStreetMap/Nominatim.
- **Weitere Quellen im Katalog:** Khronos glTF Sample Assets, TraceParts, 3D ContentCentral, buildingSMART bSDD, FreeCAD, Open CASCADE, CadQuery, Materials Project, OpenTopography, Copernicus Data Space und OpenRailwayMap.
- **Klare Kennzeichnung:** API, lokaler CAD-Kern, Portal, Konto-/Schlüsselpflicht und Nutzungsbedingungen werden getrennt angezeigt. Nicht jede Quelle bietet eine offene Such-API oder frei weiterverwendbare CAD-Dateien.
- **Bauauftrag übernehmen:** Ein Suchtreffer kann als natürlicher Bauauftrag in die vorhandene Friday-Werkstatt übernommen werden. Das erzeugt ein Friday-Konzeptmodell; die externe Datei wird dadurch nicht automatisch importiert.
- **Sicherheit:** Server nutzt feste Provider-Allowlist, begrenzte Suchtexte, Zeitlimits und keine frei wählbaren Ziel-URLs. Externe Originalquellen bleiben verlinkt; Urheber- und Lizenzangaben sind zu prüfen.
- **iPhone:** Quellenfenster passt sich an schmale Displays an; der bestehende 3D-Viewer bleibt unverändert nutzbar.

Direkte Live-Suchen sind in dieser Stufe für Sketchfab, NASA NTRS, NHTSA vPIC, PubChem und OpenStreetMap/Nominatim implementiert. Andere Einträge sind geprüfte Katalog-/Dokumentationsverweise; API-Key- oder Konto-gebundene Dienste werden nicht als bereits verbunden ausgegeben.
