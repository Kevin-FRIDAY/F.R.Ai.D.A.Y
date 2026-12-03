# Überwachung 2 und Kontrollzentrum (v3.1.0)

Zwei neue Seiten aus dem Beitrags-Repo (friday-beitraege), beide im **Überwachungs-Modus** als Kachel:

| Kachel | Adresse | Was sie kann |
|---|---|---|
| **Überwachung 2** | `/ueberwachung2/` | Lagezentrale mit Nachrichten (GDELT), Erdbeben (USGS), Katastrophen (GDACS), Naturereignissen (NASA EONET), Satellitenkarte, 3D-Globus, Bildvergleich, GeoJSON-Analyse, Ereignis-Cluster und Gebietsalarm (nur solange die Seite offen ist). |
| **Kontrollzentrum** | `/ueberwachung/` | Eigener Globus, Wetter (Open-Meteo), Infrastruktur im 50-km-Umkreis (OpenStreetMap), Erdbeben, Beobachtungslisten, Berichte und Export (Markdown, CSV, GeoJSON, PDF). |

Außerdem merkt sich die **Geo-Karte** jetzt deine Markierungen (nur in diesem Browser) und ein Tipp auf eine
Markierung in der Liste fliegt dorthin. „Friday, wechsle in den Architektur-Modus“ wird jetzt auch verstanden.

## Gut zu wissen
- Alles nutzt nur **öffentliche Daten**. Keine fremden Kameras, keine Personenerkennung, keine Schlüssel.
- Gespeichertes (Markierungen, Listen, Berichte) bleibt nur im Browser des jeweiligen Geräts.
- **Lokale KI (optional):** Überwachung 2 kann eine Meldung oder ein eigenes Bild von **Ollama auf deinem Mac**
  auswerten lassen (`http://127.0.0.1:11434`). Nichts geht in eine Cloud. Ohne Ollama ist der Knopf einfach ohne Wirkung.
- Bibliotheken (Karte, Globus) werden in fester, geprüfter Version geladen.
- Zurück zu Friday: Pfeil oben rechts (Überwachung 2) bzw. oben links (Kontrollzentrum).
