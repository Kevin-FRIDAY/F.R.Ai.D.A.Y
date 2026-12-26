# Auf der Karte bauen: Brücke, Hochhaus, Abriss (v10.5.0)

Friday baut jetzt **direkt in der 3D-Karte**, genau an der Stelle, die du dir anschaust.
Sie schaut sich die Stelle mit **echten Geodaten** an, rechnet alles aus, setzt das 3D-Modell an den Ort
und erklärt dir laut, was sie gebaut hat.

## So geht's

1. Karte öffnen: „Friday, öffne den Bauplaner“ (oder „zeig mir Berlin in 3D“).
2. Zur Stelle fliegen: oben ins Feld **Ort suchen** tippen (z. B. „Oberbaumbrücke“) oder ziehen und zoomen.
3. Das **orange Fadenkreuz** in der Mitte ist „hier“.
4. Sagen, was gebaut werden soll.

## Stelle aus Google Maps übernehmen (neu in 10.5.0)

Du musst die 3D-Karte nicht öffnen. Markier die Stelle einfach in Google Maps (Safari oder Chrome am Mac) und sag:

- „Friday, bau mir auf dem Punkt eine Brücke.“
- „Friday, bau mir da eine Brücke.“

Friday schaut in deine offenen Browser-Tabs, findet den Google-Maps-Tab mit dem Pin und baut genau dort. Das klappt auch, wenn du einen Google-Maps-Link kopiert hast (auch die kurzen maps.app.goo.gl-Links) oder wenn du Koordinaten sagst, zum Beispiel „bau mir eine Brücke bei 52.554284, 13.629089“. Oder sag einfach den Ort: „bau mir eine Brücke über den Retsee in Hönow“.

Beim ersten Mal fragt der Mac, ob Friday Safari bzw. Chrome steuern darf. Tipp dann auf **OK**.

## Echte Fotos statt Spielzeug-Look

Wenn Friday auf der Karte baut, schaltet sie die echte Foto-3D-Ansicht ein (fotorealistische Google-Städte über deinen Cesium-Schlüssel). Die Brücke steht dann mitten in den echten Luftbildern, mit Bäumen, Ufer und Häusern drumherum, und sitzt genau auf der echten Wasserfläche. Gibt dein Cesium-Schlüssel die Foto-3D-Ansicht nicht her, nimmt Friday die normale Karte mit Satellitenbild.

Beton, Asphalt, Stein und Stahl bekommen echte Oberflächen-Fotos. Die holt Friday einmal kostenlos von Poly Haven (polyhaven.com, frei nutzbar) und speichert sie in `server/data/texturen`. Ohne Internet bleiben die gezeichneten Oberflächen.

## Aus dem Weltgeschehen (Globus) bauen

1. Öffne das Weltgeschehen und tipp auf den Fluss, den See oder das Tal, zum Beispiel auf die Theiß.
2. Sag: „Friday, bau mir hier eine Brücke.“

Friday nimmt genau die Stelle, die du angetippt hast (5 Minuten lang), öffnet die echte 3D-Karte dort und baut.

Näher ranzoomen: Der Globus geht nur bis zu einer bestimmten Nähe. Dreh dann einfach weiter am Mausrad (dreimal) oder sag „zoom rein“. Friday wechselt in die 3D-Welt mit echtem Satellitenbild, bis auf die Straße. Je näher du bist, desto mehr blendet der Globus die Wolken aus.

## Welche Brücke passt am besten? (neu in 10.6.0)

Friday baut nicht einfach irgendeine Brücke. Sie vergleicht 6 Brückenarten (Balken aus Stahlverbund, Holz-Fußgängerbrücke, Fachwerk, Stabbogen, Schrägseil, Hänge) mit den echten Daten der Stelle: Spannweite, Schifffahrt, Hochwasser vom Pegel und ob eine Straße in der Nähe ist. Jede Art bekommt Punkte. Am meisten zählt die Sicherheit, danach Wartung, Kosten, wie gut sie in die Umgebung passt und die Bauzeit. Die beste wird gebaut, und Friday sagt dir, warum. Den ganzen Vergleich siehst du rechts im Fenster ganz oben unter „Vergleich der Brückenarten“.

- Führt keine Straße hin (zum Beispiel ein Bach in den Bergen), wird es eine schmale Fuß- und Radbrücke, ohne Autos und ohne Laternen.
- Bei einem kleinen Bach ohne Boote liegt die Brücke auf Uferhöhe, so werden die Rampen kurz.
- Willst du eine bestimmte Art, sag sie einfach: „bau hier eine Holzbrücke“ oder „bau hier eine Bogenbrücke“.

Vor dem Bau fliegt die Kamera jetzt nah an die Stelle, damit du das Raster und jeden Bauschritt gut siehst.

Seit 10.7.1 baut Friday Schritt für Schritt wie auf einer echten Baustelle: erst das Widerlager am einen Ufer, dann am anderen, dann die Träger und die Fahrbahn. Die Kamera fährt bei jedem Schritt nah an das Teil, das gerade entsteht. Schon während Friday rechnet, fliegt sie zu deiner Stelle.

Hast du in Google Maps einen Marker gesetzt, sag einfach: „Ich habe Google offen und einen Marker gesetzt, bau mir hier eine Brücke.“ Sobald du Google, Maps, Marker oder Pin sagst, nimmt Friday den Marker aus Google Maps, auch wenn die 3D-Karte gerade woanders hinschaut.

## Neu in 11.8.0

- **Kein Fels mehr in der Brücke:** Vor dem Bau misst Friday im echten Foto-3D, wie hoch das Ufer wirklich ist. Ist es höher als gedacht, setzt sie die Brücke höher und lässt eine Rampe weg, die sonst im Hang stecken würde.
- **Mehr verschiedene Brücken:** Kurze Strecken bis etwa 35 m werden jetzt meist eine Rahmenbrücke aus Stahlbeton. Bei der sind Platte und Wände ein Stück, ohne Lager und Fugen. Mittlere Strecken werden eine Balkenbrücke, ab etwa 50 m eine Bogenbrücke, sehr weite eine Schrägseil- oder Hängebrücke. Du kannst auch sagen: „bau hier eine Rahmenbrücke / Holzbrücke / Bogenbrücke“.
- **Kein Fadenkreuz mehr** in der 3D-Karte.
- **Google Maps:** Sagst du „bau da eine Brücke“, während Google Maps vorne ist, nimmt Friday den Marker und holt sich danach selbst wieder nach vorne. Du musst den Tab nicht mehr wechseln.

## Google Maps: so klappt es (11.9.1)

1. Klick in Google Maps auf die Stelle, damit dort ein roter Marker sitzt.
2. Sag zum Beispiel: „Friday, ich habe einen Punkt gesetzt, bau mir dort eine Brücke.“ Wörter wie Google, Maps, Marker, Pin, Punkt gesetzt, dort oder da sagen Friday, dass du Google Maps meinst. Mit „hier“ meinst du die Mitte der 3D-Karte.
3. Friday holt sich danach selbst wieder nach vorne.

Fragt dein Mac, ob Friday Safari oder Chrome steuern darf, tipp auf „Erlauben“. Hast du das früher abgelehnt, schalte es ein unter Systemeinstellungen → Datenschutz & Sicherheit → Automation. Findet Friday keinen Marker, sagt sie dir das jetzt, statt nur „Wo genau?“ zu fragen.

## Brücke über ein Tal

Steht dein Punkt nicht am Wasser, sondern in einem Tal, misst Friday das Gelände in 8 Richtungen aus (Copernicus-Höhenmodell) und sucht die kürzeste Querung. Dann baut sie eine Talbrücke aus Spannbeton mit Doppelpfeilern, die auf dem echten Hang stehen, und sagt dir, wie tief das Tal ist, wie hoch der höchste Pfeiler wird und wie viel die Brücke trägt.

## Die Vorführung am Ende

Wenn die Brücke steht, fliegt die Kamera nah ran, einmal langsam um die Brücke herum und zum Schluss seitlich davor, damit du siehst, wie sie im Tal oder über dem Wasser steht. Tipp auf die Karte, dann hört die Vorführung sofort auf.

## Brücke über einen See

Bei einem See sucht Friday die schmalste Stelle in der Nähe deines Pins und baut quer drüber. Auf kleinen Seen fahren nur Ruder-, Tret- und Paddelboote, darum reichen 2,5 m Durchfahrt. Führt keine Hauptstraße zum See, plant Friday eine Fußgänger- und Radbrücke. Willst du Autos drüber, sag „Straßenbrücke“.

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

- Oberflächen-Fotos: Poly Haven (polyhaven.com), CC0

- **OpenStreetMap** (Overpass): Flüsse, Uferlinien, Wasserstraßenklassen, Gebäude, Parkplätze, Straßen, Brücken
- **Copernicus-Höhenmodell** (über Open-Meteo): Gelände- und Uferhöhen
- **PEGELONLINE** (Wasserstraßen- und Schifffahrtsverwaltung des Bundes): Wasserstände und Kennwerte

Für die 3D-Karte selbst braucht es deinen **Cesium-Schlüssel** (Fenster Verbindungen, siehe Anleitung 121).
Mit „Gebäude fotorealistisch“ siehst du die Stadt in Google-3D – abgerissene Gebäude werden dann herausgeschnitten.

## Neu in 11.9.3: echter Pin in Google Maps

- Ein einfacher Klick in die Satellitenansicht setzt bei Google Maps oft keinen Pin. Dann sieht Friday nur den Kartenausschnitt und baut in der Mitte des Bildes. Sie sagt dir das jetzt auch.
- So zeigst du Friday die genaue Stelle: Rechtsklick auf die Stelle, dann oben auf die Koordinaten klicken. Google kopiert sie, Friday liest sie und baut genau dort.
- Hast du mehrere Google-Maps-Tabs offen, nimmt Friday zuerst den Tab mit einem echten Pin, auch wenn ein älterer Tab weiter vorne liegt.

## Neu in 11.9.4: Mehrfamilienhaus, Abriss, Läden finden

- „Zeig mir IKEA Berlin Lichtenberg“ klappt jetzt gleich beim ersten Mal. Das gilt auch für andere bekannte Märkte und Ketten wie Aldi, Lidl, Bauhaus oder Media Markt, jeweils mit Ort dahinter.
- Danach „Zeig mir das in 3D“: Friday sucht in der Nähe deines Zuhauses. So landest du beim IKEA in Berlin und nicht bei einem IKEA in Holland.
- „Reiß das IKEA da weg“ findet das Gebäude jetzt auch mit „reißt es“ und „da“ im Satz.
- „Bau mir da ein Mehrfamilienhaus mit zehn Etagen“: Friday baut in der offenen 3D-Welt direkt an der Stelle und öffnet nicht mehr die Werkstatt. Zahlen als Wort („zehn“) gehen auch. Ohne Zahl baut sie 5 Etagen. Bis 7 Etagen heißt es Mehrfamilienhaus, ab 8 Etagen Hochhaus.
- Ohne offene 3D-Welt und ohne „hier“ oder „da“ öffnet „bau mir ein Mehrfamilienhaus“ weiter die Haus-Werkstatt mit Grundrissen.

## Neu in 11.9.5: kein schwarzes Bild mehr beim Start

- Wenn Friday mit dem Bau anfängt, schaltet sie die echte Foto-3D-Ansicht ein. Deren Bilder brauchen ein paar Sekunden. Bisher war es so lange schwarz und man sah nur die orangen Linien.
- Jetzt bleibt so lange die normale Erde mit Satellitenbild sichtbar. Sobald die Foto-Kacheln da sind, wechselt Friday auf die Foto-Ansicht. Beim Weiterfliegen zu einer neuen Stelle passiert das genauso.

## Neu in 14.7.0: Bauen direkt im Lagezentrum

Du brauchst Google Maps zum Bauen nicht mehr. Alles passiert im Lagezentrum in der echten 3D-Welt.

1. Sag „Friday, öffne das Lagezentrum“.
2. Sag zum Beispiel „Zeig mir in den USA den Canyon“. Friday fliegt in 3D hin, mit echten Bergen und Häusern. Du kannst nah ranzoomen, bis du einzelne Laternen und Bäume siehst.
3. Tippe auf zwei Stellen, zum Beispiel zwei Berge. Friday setzt dort die orangen Punkte A und B und zeigt dir den Abstand und den Höhenunterschied. Ein dritter Tipp fängt neu an. „✕ Punkte“ oben oder „lösch die Punkte“ räumt sie weg.
4. Sag „Spann hier eine Brücke drüber“ oder „Bau eine Gondel dazwischen“.

Was Friday dann baut:

- Kleines Tal: eine Talbrücke mit Pfeilern.
- Tiefe, breite Schlucht wie der Grand Canyon: eine Hängebrücke mit hohen Türmen und Tragseilen.
- Wasser zwischen den Punkten: eine normale Brücke über das Wasser.
- Seilbahn oder Gondel: Talstation unten, Bergstation oben, Stützen, Seil und Kabinen. Dazu Fahrzeit, wie viele Leute pro Stunde, Kosten, Bauzeit und eine grobe Seil-Prüfung.
- Sind die Punkte zu weit auseinander für eine Brücke, sagt Friday das. Mit „… oder eine Gondel“ im Satz baut sie dann gleich die Seilbahn.

Friday baut die Brücke so, dass beide Enden genau auf dem echten Boden an deinen Punkten sitzen. Die Zahlen sind ein grober Entwurf, kein echter Bauplan.

## Neu in 15.3.0: Punkte auch in der Lagezentrum-Karte, schärferes Bild

- In der Detailkarte des Lagezentrums (Knopf „⛰ 3D“) kannst du jetzt auch zwei Stellen antippen. Dort erscheinen die orangen Punkte A und B mit dem Abstand. Dann sag „Friday, spann hier eine Brücke drüber“ oder „bau eine Gondel dazwischen“. Friday wechselt von selbst in die echte 3D-Welt und baut dort.
- Neuer Knopf „🏗 Echt 3D“ oben in der Karte: Er öffnet an derselben Stelle die gestochen scharfe Foto-3D-Welt (Google-3D). Schon gesetzte Punkte nimmt er mit. Das geht auch am iPhone.
- Die „⛰ 3D“-Karte selbst ist schärfer: doppelt so feine Satellitenbilder, feinere Höhen und weniger verzerrte Berge.
