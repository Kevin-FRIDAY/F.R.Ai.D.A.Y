# Auf der Karte bauen: Brücke, Hochhaus, Abriss (v10.3.0)

Friday baut jetzt **direkt in der 3D-Karte**, genau an der Stelle, die du dir anschaust.
Sie schaut sich die Stelle mit **echten Geodaten** an, rechnet alles aus, setzt das 3D-Modell an den Ort
und erklärt dir laut, was sie gebaut hat.

## So geht's

1. Karte öffnen: „Friday, öffne den Bauplaner“ (oder „zeig mir Berlin in 3D“).
2. Zur Stelle fliegen: oben ins Feld **Ort suchen** tippen (z. B. „Oberbaumbrücke“) oder ziehen und zoomen.
3. Das **orange Fadenkreuz** in der Mitte ist „hier“.
4. Sagen, was gebaut werden soll.

## Beispiele

- „Friday, **bau mir hier eine Brücke**“
- „Bau hier eine **Fußgängerbrücke**“ / „…eine **Eisenbahnbrücke**“ / „…eine **vierspurige** Brücke“
- „Bau hier eine **Hängebrücke**“ (auch Schrägseil-, Bogen-, Fachwerk-, Balkenbrücke)
- „Bau mir eine Brücke **über die Spree in Berlin**“ (geht auch ohne offene Karte)
- „**Reiß das IKEA weg und bau mir hier ein Hochhaus mit 30 Etagen**“
- „Bau hier ein **Bürohochhaus, 150 Meter hoch**“
- „**Reiß das weg**“ (nur abreißen)
- „Entferne die Brücke“ / „Zeig mir die Brücke in der Werkstatt“

## Was Friday bei einer Brücke herausfindet

- **Gewässer**: Name, Breite (an der echten Uferlinie gemessen), Richtung
- **Schifffahrt**: Wasserstraßenklasse (z. B. Klasse IV = Europaschiffe bis 85 m) → nötige **Durchfahrtshöhe**
- **Pegel** (Bundeswasserstraßen): aktueller Wasserstand und **Höchster Schifffahrtswasserstand** – die Durchfahrt gilt auch bei Hochwasser
- **Uferhöhen** aus dem Höhenmodell → wie lang die **Rampen** werden
- **Nächste Brücken** in der Nähe

Dann wählt sie die passende Brückenart (kurz = Balkenbrücke, mittel = Stabbogen, lang = Schrägseil, sehr lang = Hängebrücke),
immer **ohne Pfeiler im Wasser**, und rechnet: Spannweite, Breite, Gewicht, Stahl, Beton, **Traglast nach Eurocode**
(„so viel wie 14 Lkw à 40 t“), Rampen, Kosten, Bauzeit.

## So echt sieht die Brücke aus

- **Echter Querschnitt** wie beim Straßenbauamt: Gehweg, roter Radweg, Bordstein, Fahrstreifen à 3,50 m, Kappen und Gesims
- **Markierungen** (Randlinien, Leitlinien 3 m / 6 m), **Geländer 1,30 m** mit Füllstäben, LED-Lichtmasten, Straßenabläufe
- **Fahrbahnübergänge** (Dehnfugen) an beiden Enden, **Kalottenlager**, **Flügelwände** und **Bohrpfähle** (Pfähle nur in den Bauschritten sichtbar)
- **Verkehr zum Vergleich**: Autos und ein 40-t-Sattelzug
- **Oberflächen**: Beton mit Schalungsfugen, Asphalt-Körnung, Stahl; Tageslicht mit weichen Schatten (am iPhone ohne Schatten, damit es flüssig bleibt)
- Am Ende fliegt die Kamera **nah an die Brücke**

Im Fenster stehen unter den Kacheln drei Listen:

- **Maße**: Gesamtlänge mit Rampen, Stützweite, Querschnitt, Bauhöhe, lichte Durchfahrt, Bogenstich, Hänger, Pylone
- **Gewicht**: Stahlbau, Betonplatte, Ausbau, Widerlager, gesamt, Eigengewicht je Meter
- **Belastung (Eurocode)**: Lastmodell 1 mit Doppelachsen, Flächenlasten, größtes Biegemoment, Auflagerkraft je Lager,
  Wind, Temperatur (Längenänderung an den Dehnfugen), **Schiffsanprall** nach Wasserstraßenklasse

Die Skizze zeigt zusätzlich den **Regelquerschnitt mit Maßkette** und die wichtigsten Lasten.

## Was Friday bei einem Hochhaus herausfindet

- **Grundstück**: Gebäude, Parkplatz oder Fläche unter dem Fadenkreuz, Größe in m²
- **Abriss**: das genannte Gebäude (z. B. „IKEA“) oder das Gebäude in der Mitte verschwindet aus der 3D-Karte (rot umrandet)
- Höhe, Etagen, Fläche, Wohnungen/Arbeitsplätze, Aufzüge, Treppenhäuser, Gewicht, Bohrpfähle, Windlast,
  **Schatten im Winter und Sommer**, Stellplätze, Bauschutt vom Abriss, Kosten, Bauzeit

## Rechts im Fenster

- Alle Kennzahlen als Kacheln
- **Skizze** (Ansicht mit Maßen + Lageplan) – antippen = groß
- **🛠 Bauschritte**: das gleiche Bauwerk in der Werkstatt, Schritt für Schritt (mit Blender am Mac auch Blaupause und Bauvideo)
- **🔄 Nochmal ansehen** (Rundflug), **✕ Entfernen**

## Woher die Daten kommen (alles kostenlos, ohne Schlüssel)

- **OpenStreetMap** (Overpass): Flüsse, Uferlinien, Wasserstraßenklassen, Gebäude, Parkplätze, Straßen, Brücken
- **Copernicus-Höhenmodell** (über Open-Meteo): Gelände- und Uferhöhen
- **PEGELONLINE** (Wasserstraßen- und Schifffahrtsverwaltung des Bundes): Wasserstände und Kennwerte

Für die 3D-Karte selbst braucht es deinen **Cesium-Schlüssel** (Fenster Verbindungen, siehe Anleitung 121).
Mit „Gebäude fotorealistisch“ siehst du die Stadt in Google-3D – abgerissene Gebäude werden dann herausgeschnitten.
