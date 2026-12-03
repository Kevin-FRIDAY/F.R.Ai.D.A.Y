# Überwachung: Lagezentrale, Kontrollzentrum und Geo-Karte (v3.2.0)

**Neu in v3.2.0:** Alle drei Überwachungs-Ansichten sind zu **einer** Kachel „Überwachung“ zusammengefasst
(Adresse `/ueberwachung-zentrale/`). Oben wechselst du per Reiter zwischen **Lagezentrale**, **Kontrollzentrum**
und **Geo-Karte**. Das Suchfeld oben gilt für alle drei: Suchst du z. B. „Hamburg“, springen alle Ansichten dorthin.
Beim Wechsel des Reiters kommt dein zuletzt gewählter Ort mit, und Friday merkt sich den zuletzt offenen Reiter.
Es geht keine Funktion verloren. Die einzelnen Seiten gibt es weiterhin unter ihren alten Adressen.

## Die drei Ansichten (seit v3.1.0)

Aus dem Beitrags-Repo (friday-beitraege):

| Kachel | Adresse | Was sie kann |
|---|---|---|
| **Lagezentrale** (Überwachung 2) | `/ueberwachung2/` | Lagezentrale mit Nachrichten (GDELT), Erdbeben (USGS), Katastrophen (GDACS), Naturereignissen (NASA EONET), Satellitenkarte, 3D-Globus, Bildvergleich, GeoJSON-Analyse, Ereignis-Cluster und Gebietsalarm (nur solange die Seite offen ist). |
| **Kontrollzentrum** | `/ueberwachung/` | Eigener Globus, Wetter (Open-Meteo), Infrastruktur im 50-km-Umkreis (OpenStreetMap), Erdbeben, Beobachtungslisten, Berichte und Export (Markdown, CSV, GeoJSON, PDF). |

Außerdem merkt sich die **Geo-Karte** jetzt deine Markierungen (nur in diesem Browser) und ein Tipp auf eine
Markierung in der Liste fliegt dorthin. „Friday, wechsle in den Architektur-Modus“ wird jetzt auch verstanden.

## Gut zu wissen
- Alles nutzt nur **öffentliche Daten**. Keine fremden Kameras, keine Personenerkennung, keine Schlüssel.
- Gespeichertes (Markierungen, Listen, Berichte) bleibt nur im Browser des jeweiligen Geräts.
- **Lokale KI (optional):** Überwachung 2 kann eine Meldung oder ein eigenes Bild von **Ollama auf deinem Mac**
  auswerten lassen (`http://127.0.0.1:11434`). Nichts geht in eine Cloud. Ohne Ollama ist der Knopf einfach ohne Wirkung.
- Bibliotheken (Karte, Globus) werden in fester, geprüfter Version geladen.
- Zurück zu Friday: Pfeil oben links in der Zentrale.

## Friday Analyse im Kontrollzentrum (v3.2.1)
Tipp einfach ein Land oder einen Ort ein, z. B. **USA**, **Japan**, **Hamburg** oder „Was ist los in Taiwan?“.
Friday springt dorthin, schaltet die Satellitenebene ein und fasst zusammen: Position, Wetter jetzt, Erdbeben in
der Region, Hinweis auf Infrastruktur. Unter „Quellen & Medien“ erscheinen Links zu Wikipedia, Nachrichten,
öffentlichen Webcams, NASA Worldview und OpenStreetMap. Versteht Friday eine Frage nicht und du bist in Friday
angemeldet, fragt das Kontrollzentrum die Friday-KI (Claude) über deinen eigenen Server.
