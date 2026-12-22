# Modi – Friday nach Bereichen (v2.8.0)

> Ab v9.7.0 sind die Modi entfernt (siehe 136-friday-system-und-einstellungen.md). Die Anordnung im Werkzeug-Menü bleibt.

Friday ist jetzt in **Modi** eingeteilt. Jeder Modus sammelt alles, was Friday für diesen Bereich kann.
Es wurde nichts gelöscht: Jede Funktion öffnet sich genau wie vorher.

## So öffnest du die Modi

- **Mac:** links in der Seitenleiste auf **Modi** klicken – oder oben auf den Chip **Modus**.
- **iPhone:** unten in der Leiste auf **Modi** tippen.
- **Werkzeug-Menü:** ganz oben stehen jetzt die Modus-Kacheln, darunter alle Werkzeuge nach Modus geordnet.
  Neben jedem Bereich führt **Modus ›** direkt in den Modus.
- **Sprache:** „Friday, Architekt-Modus“, „wechsel in den Überwachungsmodus“, „zeig mir die Modi“, „Modus aus“.
  Das geht ohne Claude-Guthaben.

## Modi per Sprache starten (v3.3.0)

Jeder Modus begrüßt dich mit einer eigenen Ansage – mal sachlich, mal frech, mal mit einem Lacher.
Stellt Friday dabei eine Frage, hört sie danach einmal ohne „Friday“ zu.

| Du sagst | Friday sagt / macht |
|---|---|
| „Friday, starte Architektur-Modus“ | „Okay Boss, was soll ich bauen?“ – dann z. B. „ein Einfamilienhaus“ → wird gebaut |
| „Friday, starte die Überwachung“ / „Überwachungsmodus“ | „Von mir versteckt sich niemand. Was soll ich dir zeigen?“ – Überwachung läuft auf dem einen Globus (ab v5.9.0) |
| danach „Area 51“, „Pentagon“ oder ein Land | Globus fliegt hin, Satellitenbild mit Aufnahmedatum + Akte, Friday liest vor (siehe Anleitung 108) |
| „Friday, Bau-Modus“ | „Was bauen wir? Auto, Flugzeug oder Rakete?“ – dann z. B. „einen Sportwagen“ |
| „Friday, Welt-Modus“ | „Wohin fliegen wir?“ – dann ein Land → Lage-Briefing |
| „nein danke“ / „das war's“ | Friday hört auf zu fragen |

**Tiefen-Lage** heißt: nicht die Schlagzeilen, die jeder liest, sondern öffentliche Quellen, die kaum einer liest –
der Abschnitt „Aktuelles“ aus den Reise- und Sicherheitshinweisen des Auswärtigen Amts, Krisen-Meldungen aus der
Lokalpresse des Landes (GDELT, große Medien ausgeblendet), Erdbeben der letzten 48 Stunden (USGS) und laufende
Katastrophen (GDACS). Alles öffentlich – keine fremden Personen, keine fremden Kameras.

## Weltgeschehen: Ebenen erst bei Bedarf (v3.3.0)

Im Weltgeschehen sind jetzt alle Ebenen (Flugzeuge, Schiffe, Satelliten, Erdbeben …) beim Start **aus** – das macht
vor allem das iPhone flüssiger. Fragst du nach etwas („zeig mir die ISS“, „zeig mir die Schiffe“, „Welt-Alarm“),
blendet Friday die passende Ebene sofort selbst ein. Schaltest du unter **⚙ Ebenen** etwas von Hand an, merkt Friday
sich das. Auf dem Handy steht der Globus außerdem fast still, während Friday spricht oder zuhört.

## Die Modi

| Modus | Was drin ist |
|---|---|
| 📐 Architekt | Einfamilienhaus, Mehrfamilienhaus, Wohnung entwerfen, Werkstatt (3D), 3D-Engine, Bibliothek |
| 🛡 Überwachung | Kamera-Wache, Friday Vision, Kamera, Dauer-Wächter, Unwetter, Welt-Alarm, Sicherheit, System-Check |
| 🗓 Planung | Mein Tag, Briefing, Aufgaben & Einkauf, Kalender, Projekte, Missionen, Advocatus Diaboli, Geburtstage … |
| 🛠 Bau | Werkstatt, Auto-Studio, Sportwagen, Flugzeug, Zerlege-Labor, 3D-Engine |
| 🌍 Welt | Weltgeschehen, Welt-Runde, Satelliten, Schiffe, Flugzeuge, Öffentliche Daten, Live-Sport |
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
- **Handel**: Kurse, Konten (nur lesen) und der Revolut-X-Bot mit echtem Geld – nur im eingestellten Budget mit Verlustgrenze. Kein Spielgeld-Depot mehr (seit v5.8.0).

## Für später (Technik)

Die Einteilung steht in `dashboard/modi-daten.js`. Eine neue Funktion einfach dort in den passenden Modus schreiben –
dann erscheint sie im Modus-Fenster und im Werkzeug-Menü. Sprachbefehle: `server/src/modi.js`.
