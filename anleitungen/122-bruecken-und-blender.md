# Brücken, Metallpresse und Blender (v7.3.0)

Friday baut Brücken und eine Metallpresse jetzt **direkt in der 3D-Werkstatt**, in echten Materialien:
mit Fluss, Ufern, Wiese, Bäumen, Fahrbahn, Markierungen, Geländer, Laternen, Seilen, Pylonen und Autos für den Maßstab.
Danach baut **Blender** auf dem Mac dasselbe Modell nach und macht daraus ein fotorealistisches Bild.

## So geht's

Einfach sagen:

- „Friday, baue eine Hängebrücke“ (wie die Golden Gate Bridge)
- „Friday, baue eine Schrägseilbrücke“
- „Friday, bau mir eine Bogenbrücke über den Main“
- „Friday, baue eine Fachwerkbrücke“ (Eisenbahnbrücke mit Gleis)
- „Friday, baue eine Talbrücke 300 m lang“ (Autobahnbrücke über ein Tal)
- „Friday, konstruiere eine hydraulische Metallpresse mit 2500 kN“

Maße kannst du dazusagen: „mit 400 m Spannweite“, „30 m breit“, „500 Tonnen“.
Oder in der Werkstatt unten auf **📦 Vorlagen** tippen: dort stehen alle Brücken und die Presse.

## Nur noch ein Fenster

Die Reiter-Leiste oben in der Werkstatt ist weg. Es gibt nur noch **ein Werkstatt-Fenster für alles**.
Haus, Auto-Studio, Zerlegen, Spiele, Webseiten und Video erreichst du weiter per Sprache
(„öffne das Auto-Studio“, „zerleg das“, „öffne die Spiele-Werkstatt“) oder über das Werkzeug-Menü.

## Friday baut mit Blender

Nach jedem Bau in der Werkstatt schickt Friday den Bauplan an den Mac. Blender baut ihn mit Materialien, Sonne, Himmel und Kamera nach.

- Unten rechts erscheint **🎬 Blender baut …**, danach **🎬 Blender-Bild**. Antippen = Bild groß.
- Gespeichert wird alles in `~/Friday-Archiv/Blender/<Datum>-<Name>/`:
  das Bild (`.jpg`), das 3D-Modell (`.glb`) und die Blender-Datei (`.blend`) zum Weiterbearbeiten.
- Das dauert je nach Größe 10 Sekunden bis wenige Minuten. Mehrere Baus warten nacheinander.

Voraussetzung: Blender ist auf dem Mac installiert (`/Applications/Blender.app`, z. B. über Werkstatt → 3D-Engine → Blender installieren)
und der Mac-Agent ist verbunden. Ohne Blender baut die Werkstatt ganz normal, nur ohne Blender-Bild.
Ausschalten: in `server/data/einstellungen.json` `"blender": false` eintragen.

## Wichtig

Das sind **Entwürfe zum Anschauen**. Friday rechnet **keine Statik** und gibt **keine Bau- oder Fertigungsfreigabe**.

## Herkunft

Die Idee kam aus Beitrag Nr. 22 im Beiträge-Repo (Lizenz MIT). Dessen eigene Seite ist nicht mehr eingebaut
(liegt unter `extras/ausgebaut/ingenieur/`), weil die Brücken dort zu einfach aussahen.
Der native C++-CAD-Kern aus dem Beitrag liegt weiter unter `mac-agent/native-cad/` (noch nicht verbunden).
