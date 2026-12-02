# Modi – Friday nach Bereichen (v2.8.0)

Friday ist jetzt in **Modi** eingeteilt. Jeder Modus sammelt alles, was Friday für diesen Bereich kann.
Es wurde nichts gelöscht: Jede Funktion öffnet sich genau wie vorher.

## So öffnest du die Modi

- **Mac:** links in der Seitenleiste auf **Modi** klicken – oder oben auf den Chip **Modus**.
- **iPhone:** unten in der Leiste auf **Modi** tippen.
- **Werkzeug-Menü:** ganz oben stehen jetzt die Modus-Kacheln, darunter alle Werkzeuge nach Modus geordnet.
  Neben jedem Bereich führt **Modus ›** direkt in den Modus.
- **Sprache:** „Friday, Architekt-Modus“, „wechsel in den Überwachungsmodus“, „zeig mir die Modi“, „Modus aus“.
  Das geht ohne Claude-Guthaben.

## Die Modi

| Modus | Was drin ist |
|---|---|
| 📐 Architekt | Einfamilienhaus, Mehrfamilienhaus, Wohnung entwerfen, Werkstatt (3D), 3D-Engine, Bibliothek |
| 🛡 Überwachung | Kamera-Wache, Friday Vision, Kamera, Dauer-Wächter, Unwetter, Welt-Alarm, Sicherheit, System-Check |
| 🗓 Planung | Mein Tag, Briefing, Aufgaben & Einkauf, Kalender, Projekte, Missionen, Advocatus Diaboli, Geburtstage … |
| 🛠 Bau | Werkstatt, Auto-Studio, Sportwagen, Flugzeug, Zerlege-Labor, 3D-Engine |
| 🌍 Welt | Weltgeschehen, Welt-Runde, Satelliten, Schiffe, Flugzeuge, Osiris, Öffentliche Daten, Live-Sport |
| 📈 Handel | Traden, Handelsbudget, Markt-Radar Plus, Meine Konten, Firma |
| ✨ Kreativ | Webseiten, Schnitt-Team, Spiele, Ideen-Schmiede, Großauftrag, Stimmungs-Sound, Mediathek |
| 🏠 Zuhause | Zuhause-Steuerung, Alexa, Fernseher, Kühlschrank, Kaufberater, Pinnwand, Pakete, Fritz!Box, Apps, Mails |
| 🚗 Unterwegs | Routen & Verbindungen |
| 📚 Wissen | Datenbank, Lexikon, Dokumenten-Wissen, Archiv, Lernecke, Forschung, Wissensnetz |
| ◎ Kommando | Gehirn-Cockpit, Modul-Zentrale, Ökosystem, Agenten-Team, Kontrollraum, Freigaben, Profil … |
| ⚙ System | System-Zentrale, System-Check, Systemarzt, Einstellungen, Verbindungen, Sicherungen, Logbuch, Energie |
| ❤️ Gesundheit | noch leer – kommt bald |

Im Modus-Fenster siehst du je Modus: die Funktionen (antippen öffnet sie), was du sagen kannst und was noch kommt.
**Modus aktivieren** merkt sich den Modus (Chip oben zeigt ihn an, auf Mac und iPhone gleich).

## Grenzen

- **Überwachung** heißt nur: deine eigenen Kameras, öffentliche Warnungen und Fridays eigener Zustand.
  Keine fremden Personen, keine fremden Kameras.
- **Handel**: Friday handelt nur mit Spielgeld und liest Konten nur. Echtes Geld bewegt Friday nie.

## Für später (Technik)

Die Einteilung steht in `dashboard/modi-daten.js`. Eine neue Funktion einfach dort in den passenden Modus schreiben –
dann erscheint sie im Modus-Fenster und im Werkzeug-Menü. Sprachbefehle: `server/src/modi.js`.
