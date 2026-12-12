# Orts-Dossier (ab v4.10.0)

> **Stand v5.9.0:** Die Reiter und Zentralen auf dieser Seite gibt es nicht mehr. Siehe [108 · Ein Globus, alles per Sprache](108-ein-globus-sprache.md).

Sag **„Friday, zeig mir den Flughafen BER“** (oder „Dossier über den Hamburger Hafen“, „analysiere die Köhlbrandbrücke“). Friday erkennt, was das ist, sammelt öffentliche Daten, rechnet nach, vergleicht Satellitenbilder und liest dir eine Kurzfassung vor. Das Dossier öffnet sich in der **Welt-Zentrale → Reiter „◈ Dossier“**. Du kannst dort auch oben einen Namen eintippen und auf **Dossier erstellen** drücken.

## Was Friday erkennt
Flughafen, Bahnhof, Hafen, Stadt/Ort, Brücke, Straße, Gebäude, Energie- und Industrieanlage, Landschaft (See, Gebirge, Insel …). Für jeden Typ holt Friday andere passende Quellen. Ein neuer Typ ist nur ein Eintrag in `server/src/dossier/typen.js`, kein neues Modul.

## Die Reiter
- **Übersicht**: Datenqualität (0–100), Kurztext aus Wikipedia, Kennzahlen, gezählte Merkmale (z. B. Terminals, Bahnsteige), Wetter und Erdbeben in der Nähe, Änderungen seit dem letzten Abruf.
- **Technik**: Tabellen (z. B. jede Start-/Landebahn mit Länge, Breite, Belag, Richtung) und alle Angaben mit Quelle und Zeitstempel. Was fehlt, steht dort ausdrücklich als „nicht gefunden“.
- **Bilder**: Satellitenbilder 1985 bis heute (Landsat, Sentinel-2-Jahresbilder, NASA-Tagesaufnahmen), sortierbar nach Datum, Quelle oder Auflösung. Jedes Bild zeigt Aufnahmezeit, Auflösung und Lizenz.
- **Bildvergleich**: Wischen, Nebeneinander oder **Veränderungen** (rot markiert). „Nur neu bebaut“ blendet Felder und Jahreszeiten weitgehend aus. Das ist ein Sichthinweis, keine Messung.
- **Bericht**: automatisch geschrieben, jeder Satz mit Quellennummer.
- **Quellen**: alle Quellen mit Abrufzeit, Datenstand und Lizenz, dazu der Abgleich, wo Quellen übereinstimmen oder abweichen.

Auf der Karte: Satellit, Straßenkarte, Gelände, **⇆ Wischen** (zwei Jahre vergleichen), **📏 Messen** (Strecke oder Fläche antippen) und **⛰ 3D** mit Geländehöhen.

## Automatisch
- **⟳ Aktualisieren** fragt alle Quellen neu ab und merkt sich, was sich geändert hat.
- **Auto** (6 Std., täglich, wöchentlich): Friday macht das selbst.
- **⤓ Export**: Bericht als HTML (im Browser als PDF drucken), Markdown, GeoJSON (Karte) oder JSON (alle Daten).
- **▧ Geo-Karte** übergibt den Ort an die Geo-Karte.

## Quellen (alle kostenlos, ohne Schlüssel)
OpenStreetMap (Nominatim, Overpass), Wikidata, Wikipedia, Wikimedia Commons, OurAirports, EOX Sentinel-2 cloudless, NASA GIBS (Landsat, MODIS, HLS), USGS, Open-Meteo. Friday rechnet Flächen, Längen und Dichte selbst auf dem Mac nach. Abrufe werden in `server/data/dossiers/cache` zwischengespeichert, damit die Dienste geschont werden. Esri-Satellitenbilder gibt es nur als Kartenansicht, nicht im Bildarchiv (Nutzungsbedingungen).

## Grenzen
- Nur öffentliche Daten auf Lexikon- und Kartenniveau.
- Keine Personen: Personen-Einträge werden abgelehnt, Personen-Eigenschaften gar nicht erst gelesen.
- Keine Sicherheits- oder Schwachstellen-Auswertung: Zäune, Zugänge, Kameras, Wachen und Ähnliches werden aus den Kartendaten entfernt. Militärische Anlagen und Gefängnisse bekommen nur Lexikon-Grundangaben und keine Bilder.
- Nichts wird geschätzt oder erfunden. Fehlt etwas, steht es als „nicht gefunden“ da.
- Sentinel-2 ab 2017 ist CC BY-NC-SA 4.0, also nur privat und nicht kommerziell nutzen.

## Gespeichert
`server/data/dossiers/` (wird bei Updates nicht überschrieben). Löschen mit 🗑 (zweimal tippen).
