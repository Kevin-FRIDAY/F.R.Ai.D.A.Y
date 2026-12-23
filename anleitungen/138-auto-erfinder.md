# Auto-Erfinder: Friday erfindet ein brandneues Auto (v10.2.0)

Sag einfach:
- „Friday, erfind mir ein Auto“
- „Erfinde einen Elektro-SUV in Blau“
- „Denk dir einen Supersportwagen aus und nenn es Blitz“
- „Erfinde ein Hypercar“ / „… einen Geländewagen mit V8“ / „… einen Kombi für die Familie“

Friday denkt sich ein Auto aus, das es noch nicht gibt: eigene Marke, Modellname, Klasse, Antrieb
(Elektro, Wasserstoff, Hybrid, V8 oder V12), Leistung, 0–100, Spitze, Reichweite, Gewicht, Sitze, Preis,
Lackfarbe und vier Design-Ideen. Die Werte rechnet Friday selbst aus Leistung, Gewicht und Luftwiderstand,
damit sie zusammenpassen. Das klappt auch ohne Claude-Guthaben.

Das Auto erscheint im **Auto-Studio** als 3D-Modell (drehen, Lack ändern, zerlegen wie gewohnt).
Ist der Mac verbunden, baut Blender es zusätzlich mit Blaupause und Bauschritten nach.

## Spiel dazu
- Knopf **🎮 Spiel dazu** in der Datenkarte, oder sag „bau ein Spiel dazu“
- Auch in einem Satz: „Erfind mir ein Auto und bau ein Spiel dazu“
- Friday programmiert ein Auto-Spiel, in dem du genau dieses Auto fährst. Ohne Guthaben startet Neon-Drift.

## Kurzfilm dazu
- Knopf **🎬 Kurzfilm drehen**, oder sag „dreh einen Kurzfilm dazu“
- Friday fotografiert das Auto aus 8 Blickwinkeln und schneidet daraus einen 32-Sekunden-Film (16:9)
  mit selbst komponierter Musik, Titeln und Sprecher (Mac-Stimme). Der Fortschritt läuft im Schnitt-Team.
- Der fertige Film liegt in `~/Friday-Video/Fertig`.
- Aus Telegram oder Siri gibt es den Film mit Neon-Grafik statt Fotos.

## Wiederfinden
- „Zeig mir mein erfundenes Auto“ öffnet die letzte Erfindung wieder.
- Friday merkt sich die letzten 40 Erfindungen (`server/data/erfindungen.json`).

## Echter Look (v10.2.0)

Das erfundene Auto sieht jetzt aus wie ein echtes Auto und nicht mehr wie ein Spielzeug:

- Die Karosserie ist unten eingezogen und oben zur Scheibe hin eingerollt. Die Kotflügel sind über den Rädern ausgestellt, es gibt eine scharfe Schulterlinie und schwarze Seitenschweller.
- Die Räder füllen die Radläufe und sitzen bündig mit dem Kotflügel. Die Felgen haben 10 schlanke Speichen.
- Scheinwerfer und Rückleuchten sind schmale Lichtbänder, die der Form folgen. Hinten leuchtet ein durchgehendes rotes Band.
- Die Außenspiegel sitzen auf einem Arm. Hat das Auto „Kameras statt Außenspiegel“, sind es kleine Kameras.
- Der Heckflügel sitzt knapp über dem Heck, Sportwagen liegen tiefer.
- Elektroautos haben keine Auspuffrohre und vorne keinen offenen Grill.
- Für den Kurzfilm wartet Friday auf das echte Studio-Licht, und das Gitter ist nur noch angedeutet.
- Farbwünsche wie „in Weiß“ werden jetzt auch am Satzende erkannt.

## Neues Auto in der Werkstatt (v10.3.1)

„Bau mir einen Sportwagen“ oder „bau mir ein futuristisches Sportcoupé“ ohne echte Marke baut die Werkstatt nicht mehr aus Kästen. Friday erfindet das Auto jetzt mit dem echten Karosserie-Modell aus dem Auto-Studio. Nennst du eine echte Marke („bau mir einen Ferrari“), zeigt sie wie bisher das echte Auto.

## Fotos aus Blender (v10.4.0)

Erfindet Friday ein Auto und dein Mac ist verbunden, schickt das Dashboard Fridays echtes 3D-Modell des Autos an Blender. Blender stellt es in ein Fotostudio mit Softboxen, Lichtstreifen und glänzendem Boden und rendert es mit Cycles. Dabei entstehen eine Blaupause, das Heldenbild schräg von vorne und Fotos von der Seite, schräg hinten, von vorne und von oben. Die Fotos erscheinen in der Datenkarte unter „📸 Fotos aus Blender“. Tippst du eins an, wird es groß. Alle Dateien liegen auch im Archiv-Ordner von Blender. Ist das Dashboard nicht offen, nimmt Blender nach 40 Sekunden wie bisher die Fahrzeug-Vorlage.
