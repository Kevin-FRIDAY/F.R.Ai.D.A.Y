# F.R.Ai.D.A.Y

Deine persönliche KI im Iron-Man-Stil. Läuft auf deinem Mac, du benutzt sie auf Mac, iPhone, Apple Watch, mit AirPods, im Auto und per Telegram.

## In 3 Schritten startklar

1. **Node.js installieren:** Auf [nodejs.org](https://nodejs.org/de/download) die LTS-Version laden und installieren.
2. **Claude-API-Schlüssel holen:** Auf [console.anthropic.com](https://console.anthropic.com) unter "API Keys" einen Schlüssel erstellen. Den gibst du gleich nur im Installer ein, nirgendwo sonst.
3. **Doppelklick auf `Friday installieren.command`.** Beim ersten Mal: Rechtsklick, dann "Öffnen" (macOS fragt einmal nach). Der Installer fragt nach Schlüssel, Namen, Stadt und Passwort, richtet den Autostart ein und öffnet das Dashboard.

Danach startet Friday jedes Mal automatisch, wenn du dich am Mac anmeldest.

## Was Friday kann

| Bereich | Was | Anleitung |
|---|---|---|
| Reden | Sprechen über den Arc-Reactor, "Friday" als Weckwort, Vorlesen | [Mac und iPhone](anleitungen/3-iphone-und-mac-app.md) |
| Gedächtnis | Merkt sich, was du ihr erzählst ("Merk dir ...") | eingebaut |
| Wissen | Websuche, Nachrichten, Wetter | eingebaut |
| Erinnerungen | "Erinner mich in 20 Minuten an ..." mit Push aufs Handy | [Push & Briefing](anleitungen/6-telegram-push-briefing.md) |
| Mac steuern | Den ganzen Mac: jede App, alle Browser (Chrome, Firefox …), Tabs, Fenster, Tippen, Tasten, Fotos, Notizen, Ordner, Bildschirmfoto, notfalls Mausklicks ("Friday, öffne YouTube in Chrome", "Fenster nach links") | [Mac-Steuerung](anleitungen/135-mac-steuerung.md) |
| Friday sieht | Fotos erkennen, auf deinen Mac-Bildschirm schauen | eingebaut |
| Protokolle | "Starte Protokoll Feierabend" | [Protokolle & Smart Home](anleitungen/8-protokolle-smart-home.md) |
| Übersetzer | Live-Übersetzen per Schalter im Dashboard | eingebaut |
| Siri, Watch, AirPods, CarPlay | "Hey Siri, Friday" | [Siri & Co.](anleitungen/4-siri-watch-airpods-carplay.md) |
| Gesundheit | Schlaf und Schritte im Morgenbriefing | [Gesundheit](anleitungen/5-gesundheit.md) |
| Telegram | Friday per Nachricht oder Foto | [Telegram](anleitungen/6-telegram-push-briefing.md) |
| Stimme | Echte Friday-Stimme über ElevenLabs | [Stimme](anleitungen/7-stimme.md) |
| Smart Home | Licht und Geräte über Home Assistant | [Smart Home](anleitungen/8-protokolle-smart-home.md) |
| Alexa | Alexa-Routinen starten und Ansagen auf dem Echo ("Friday, Alexa Licht an") | [Alexa](anleitungen/13-alexa.md) |
| Archiv | Fotos, Videos, Webseiten und Dokumente nach Jahr und Monat ("Friday, öffne das Archiv") | [Archiv](anleitungen/17-archiv.md) |
| Modul-Zentrale | Autonomie-Regler, Freigaben, Notfall-Stopp, Missionen, Automationen, Denk-Labor, Rechnen, Ziele, Entscheidungen, Wissensgraph, Geräte, Sicherheit, eigene Module ("Friday, öffne die Modul-Zentrale", "Friday, Notfall!") | [Modul-Zentrale](anleitungen/21-modul-zentrale.md) |
| Logbuch | Alles, was Friday tut, mit Uhrzeit: Befehle, Anrufe, Häuser, Aufgaben, Updates … ("Friday, öffne das Logbuch", "Was hast du heute gemacht?") | [Logbuch](anleitungen/20-logbuch.md) |
| Offline-Befehle | Uhrzeit, Wetter, Timer, Listen, Kurse, Nachrichten – ohne Guthaben | [Offline-Befehle](anleitungen/14-offline-befehle.md) |
| Verbindungen | Apple Kalender & Erinnerungen, ElevenLabs-Stimme, Spotify, Home Assistant, Philips Hue, Todoist, Notion | [Verbindungen](anleitungen/15-verbindungen.md) |
| Haus-Werkstatt | "Friday, bau mir ein Mehrfamilienhaus": Wohnungen, Grundrisse, Möbel, Leitungen für Wasser, Heizung, Strom – ohne Guthaben | [Haus-Werkstatt](anleitungen/16-haus-werkstatt.md) |
| Auf der Karte bauen | In der 3D-Karte: "Friday, bau mir hier eine Brücke" oder "reiß das IKEA weg und bau hier ein Hochhaus mit 30 Etagen" – mit echten Geodaten, Traglast, Gewicht, Durchfahrtshöhe, Skizze | [Auf der Karte bauen](anleitungen/138-auf-der-karte-bauen.md) |
| Auto-Studio | "Friday, zeig mir den Porsche 911 GT3": echte Fotos, 13 Marken, Werkzeuge zum Bearbeiten in der Werkstatt, "schließ die Werkstatt" | [Auto-Studio](anleitungen/137-auto-studio-echte-fotos-und-werkzeuge.md) |
| Fernseher | Samsung-TV: an/aus, Lautstärke, Sender, Netflix & Co. ("Friday, mach Netflix an") | [Fernseher](anleitungen/12-fernseher.md) |
| Updates | Roter Knopf = neue Version, grüner Knopf = aktuell | [Updates](anleitungen/10-updates.md) |
| Friday-Integration | Integrationsstatus, Sicherheitsgrenzen und Ausbauplan (`/api/friday/status`) | [Friday-Integration](anleitungen/80-mark-xiii-gesamtintegration.md) |
| Sicherung | Tägliches Backup + vor jedem Update, Zurückholen per Klick | [Sicherung](anleitungen/11-sicherung.md) |

## Ordner

```
Friday/
├── Friday installieren.command   ← hier starten
├── Friday starten.command        ← Neustart nach Änderungen
├── Friday stoppen.command
├── Friday aktualisieren.command  ← neue Version holen (wie der Update-Knopf)
├── Friday sichern.command        ← sofort ein Backup machen
├── Friday wiederherstellen.command ← ein Backup zurückholen
├── Friday deinstallieren.command
├── server/       Fridays Gehirn (Einstellungen in server/.env, eigene Protokolle in server/eigene-protokolle.json)
├── dashboard/    Die App für Mac und iPhone
├── mac-agent/    Fridays Hände auf dem Mac
└── anleitungen/  Schritt-für-Schritt-Hilfen
```

## Wichtig

- Die Datei `server/.env` enthält deine Schlüssel. Nie in einen Chat, eine Mail oder auf GitHub.
- Friday ist nur erreichbar, wenn dein Mac an ist und nicht schläft. Siehe [Installation](anleitungen/1-installation.md#mac-wach-halten).
- Kosten: Jede Frage an Friday kostet ein paar Bruchteile eines Cents bis wenige Cent an Claude-API-Gebühren. Im Anthropic-Konto kannst du ein monatliches Limit setzen.
- Probleme? [Hilfe & Sicherheit](anleitungen/9-hilfe-und-sicherheit.md)
