# Friday – generative CAD / engineering workshop (v1.206.2)

## Ziel

Die 3D-Werkstatt soll nicht Videoinhalte nachzeichnen. Friday soll selbst Konstruktionen aus einem Bauauftrag erzeugen: Architekturmodelle und Maschinenbau-Baugruppen mit nachvollziehbaren Einzelteilen und Abmessungen.

## In dieser Entwicklungsstufe

- Lokaler parametrischer Axialturbinen-Generator ohne Cloud-KI-Aufruf.
- Sieben Baugruppen: Fundament/Rahmen, Gehäuse/Strömungskanal, Welle/Lager, mehrstufiger Verdichter, Brennkammer/Einspritzung, Turbinenstufen/Abgas und Anbauteile/Sensorik.
- Einzelne Bauteile mit Positionen, Abmessungen und Namen; Durchmesser und Länge werden aus dem Bauauftrag gelesen und auf sichere Modellgrenzen beschränkt.
- Sprachbefehl und Werkstatt-Eingabe starten denselben Konstruktionsablauf.
- Export des sichtbaren 3D-Modells als STL (Dreiecksnetz) und des editierbaren Friday-Bauplans als JSON.
- Wohnkomplex-Generator: bis zu 40 oberirdische Etagen; Treppenstufen, Aufzugskabine, Führungsschienen, Schacht-/Kabinentüren und Rufknopf je Etage.
- Lokale parametrische Objektfamilien für Tragflächen (Spannweite/Flügeltiefe), Satteldächer (First, Sparren, Dachlatten, Befestigungen), Photovoltaikmodule (60 einzeln benannte Zellen, Rahmen, Befestigungen) und Akkuschrauber (Gehäuse, Motor-/Getriebegehäuse, Futter, Griff, Akku, Schrauben).
- Friday nutzt zusätzlich seine vorhandenen parametrischen Vorlagen und den generischen Bauplan-Modus für Fahrzeug-, Flugzeug-, Schiffs- und Maschinenmodelle. Die Abdeckung ist je Objektfamilie unterschiedlich und wird schrittweise durch echte lokale Vorlagen erweitert.

## Bedienung

Werkzeug-Menü → Werkstatt (3D), danach beispielsweise:
- „Baue eine Axialturbine mit 3 m Durchmesser und 8 m Länge.“
- „Baue einen Wohnkomplex mit 40 Etagen.“
- „Konstruiere eine Tragfläche mit 18 m Spannweite.“ (generischer Bauplan-Modus; Maße und Geometrie werden als Konzeptmodell ausgegeben.)

Nach dem Aufbau können STL und der Friday-Bauplan (JSON) aus der Werkstatt exportiert werden.

## Wichtige Abgrenzung

Die Turbine ist ein parametrisches Konzept-/Lehrmodell, kein fertiger Fertigungsdatensatz. Es fehlen insbesondere reale Strömungsberechnung, Thermodynamik, Werkstoffauswahl, Festigkeits-/Schwingungsnachweise, Toleranzen, Dichtungs- und Lagerberechnung sowie Fertigungszeichnungen. STL enthält nur ein Dreiecksnetz und ist nicht dasselbe wie ein natives CAD-/STEP-Modell. Der JSON-Plan bewahrt die Friday-Bauteilparameter.

Der bestehende Hausgenerator ist weiterhin ein schematischer Architekturentwurf. Die Ergänzungen bilden Aufzug und Treppenläufe sichtbar ab, ersetzen aber keine genehmigungsfähige Planung, Statik oder TGA-Fachplanung.

## Nächste Ausbaustufen

1. Objektfamilien systematisch ausbauen: komplexere PV-Anlagen, Motoren/Getriebe, Autos/Züge und Landmarken; jeweils mit wiederverwendbaren Baugruppen und Stücklisten.
2. Generischer parametrischer Bauteilbaukasten (Profile, Bohrungen, Flansche, Lager, Wellen, Schraubverbindungen, Wand-/Deckenöffnungen).
3. Native CAD-Kernintegration für boolesche Operationen, Verrundungen, Gewinde, Bemaßungen und STEP/FCStd-Export.
4. Vollständiger Architektur-Editor mit frei definierbaren Grundrissen, Treppenläufen, Aufzugsschächten, Türen/Fenstern und Geschossbeziehungen.
5. Konstruktionsprüfung und Plausibilitätsregeln mit Warnungen statt erfundener Maße.
