# 120 · Werkzeug-Menü aufgeräumt: pro Thema eine Kachel (ab v7.1.0)

Vorher standen im Werkzeug-Menü 95 einzelne Kacheln, allein vier für die Kamera.
Jetzt gibt es pro Thema **eine** Kachel, zusammen 29. Keine Funktion ist weg,
und alle Sprachbefehle funktionieren wie vorher.

## So funktioniert es

- **Kamera** (Überwachung) öffnet sofort die Kamera-Zentrale. Oben wechselst du
  zwischen Kamera, Friday Vision, Kamera-Wache und Fotos.
- **Werkstatt-Zentrale** (Bau) öffnet die Werkstatt mit allen Reitern.
- **Weltgeschehen** und **Routen & Verbindungen** öffnen direkt.
- Alle anderen Kacheln sind **Sammel-Fächer**. Die kleine Zahl rechts sagt, wie viele
  Funktionen drinstecken. Tippen öffnet ein kleines Fenster, dort tippst du die Funktion an.
- Die **Suche** oben im Menü findet weiter jede einzelne Funktion. Tippe z. B. „Vision“,
  dann bleibt die Kachel Kamera stehen.

## Wo ist was?

| Modus | Kachel | Darin |
|---|---|---|
| Architekt | Entwerfen | Einfamilienhaus, Mehrfamilienhaus, Wohnung, 3D-Engine (CAD), Bibliothek |
| Überwachung | Kamera | Kamera, Friday Vision, Kamera-Wache, Fotos |
| Überwachung | Wächter & Warnungen | Dauer-Wächter, Unwetter-Warnungen, Welt-Alarm |
| Überwachung | Orte & Dokumente | Überwachung im Globus, Offizielle Dokumente |
| Planung | Mein Tag | Mein Tag, Briefing, Tagesbericht, Abend-Rückblick |
| Planung | Aufgaben & Termine | Aufgaben & Einkauf, Kalender & Erinnerungen, Geburtstage |
| Planung | Projekte & Ziele | Projekte, Missionen, Advocatus Diaboli |
| Bau | Werkstatt-Zentrale | 3D-Werkstatt, Auto-Studio, Zerlegen, 3D-Engine |
| Welt | Weltgeschehen | Globus (Welt-Runde, ISS, Schiffe, Flugzeuge per Sprache) |
| Welt | Daten, Sport & Nachrichten | Öffentliche Daten, Live-Sport, Nachrichtenquellen |
| Handel | Traden | Traden, Markt-Radar Plus, Handelsbudget |
| Handel | Konten & Firma | Meine Konten, Firma |
| Kreativ | Erschaffen | Webseiten, Schnitt-Team, Spiele, Großauftrag |
| Kreativ | Ideen, Klang & Filme | Ideen-Schmiede, Stimmungs-Sound, Mediathek |
| Zuhause | Geräte steuern | Zuhause-Steuerung, Alexa, Fernseher, Beamer, Fritz!Box |
| Zuhause | Küche & Familie | Kühlschrank, Kaufberater, Familien-Pinnwand, Pakete |
| Zuhause | Apps & Mails | App-Zentrale, Mails |
| Unterwegs | Routen & Verbindungen | – |
| Wissen | Fridays Wissen | Datenbank, Lexikon, Dokumenten-Wissen, Forschung, Wissensnetz, Wissens-Wachstum |
| Wissen | Archiv & Lernen | Archiv, Carlas Lernecke |
| Kommando | Fridays Gehirn | Gehirn-Cockpit, Fridays Gehirn, Kontrollraum, Tool-Ökosystem |
| Kommando | Agenten & Module | Agenten-Team, Agenten-Vorschläge, Modul-Zentrale, Erweiterungszentrum, Freigabe-Glocke |
| Kommando | Du & Friday | Mein Profil, Kennenlernen, Meine Wunschliste, Friday anrufen, Neues Gespräch |
| System | System & Sicherheit | System-Zentrale, System-Check, Systemarzt, Mac-Zwilling, Sicherheit |
| System | Einstellungen | Einstellungen, Verbindungen, Energie |
| System | Sicherungen & Logbuch | Sicherungen, Logbuch |
| System | Bildschirm & Zweitgerät | Bildschirm, Kern (Zweitgerät) |

Doppelte Kacheln sind weg: „System-Check“ stand vorher in Überwachung **und** System,
„Überwachung im Globus“ in Überwachung **und** Welt, „Werkstatt (3D)“ in Architekt **und** Bau.

## Neue Funktion einsortieren

In `dashboard/modi-daten.js` beim passenden Modus in die Liste `Teile` einer Kachel eintragen
(`[Name, Hinweis, Öffner]`). Eine neue Kachel nur, wenn es ein ganz neues Thema ist.

Die alten Einzelkacheln liegen in `extras/ausgebaut/werkzeug-kacheln/`.
