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
