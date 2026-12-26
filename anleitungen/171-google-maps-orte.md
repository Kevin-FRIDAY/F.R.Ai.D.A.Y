# 171 – Deine Orte aus Google Maps in Friday (v15.5.0)

Friday kann die Orte übernehmen, die du in Google Maps **gespeichert** (Favoriten, „Möchte ich hin“, eigene Listen) oder **markiert** hast (z. B. „Oma“, „Fitnessstudio“).

## Warum über eine Datei?
Google gibt diese Orte über keine offene Schnittstelle heraus, auch nicht mit deinem Google-Maps-Schlüssel. Der offizielle Weg ist **Google Takeout**.

## So geht's (einmal, ca. 5 Minuten)
1. Öffne **takeout.google.com** und melde dich an.
2. Tippe auf **„Alle abwählen“**.
3. Hake nur **„Maps (Meine Orte)“** und **„Gespeichert“** an.
4. Unten **„Nächster Schritt“** → **„Export erstellen“**. Google schickt dir eine Mail mit der ZIP-Datei (meist nach ein paar Minuten).
5. In Friday: **Routen & Verbindungen** → unten **„⚙ Meine Orte & Standort“** → **„⬆ Google-Datei laden“** → ZIP auswählen.

Friday nimmt auch einzelne Dateien daraus: `Gespeicherte Orte.json` / `Saved Places.json`, `Markierte Orte.json` / `Labeled places.json`, die Listen als `.csv` und KML-Dateien aus Google My Maps. Doppelte Orte fasst Friday zusammen, du kannst also später einfach eine neue Datei laden.

## Was du dann hast
- Die Orte stehen als Liste im Routen-Fenster, mit Knopf **„Route“**.
- Auf der Karte erscheinen sie als kleine gelbe Punkte. Ein Tipp darauf berechnet die Route dorthin.
- Per Sprache reicht der Name: „Friday, wie lange brauche ich zu Omas Garten?“ oder „Mit dem Fahrrad zum Angelplatz“.
- Orte aus Listen ohne Koordinaten sucht Friday beim ersten Mal über den Namen und merkt sich dann die Stelle.

## Datenschutz
Die Orte bleiben auf deinem Mac in `server/data/google-orte.json`. Entfernen: ✕ neben dem Ort oder „Alle Google-Orte entfernen“.
