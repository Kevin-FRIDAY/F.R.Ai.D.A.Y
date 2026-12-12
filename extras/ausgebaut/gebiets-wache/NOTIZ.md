# Gebiets-Wache

- **Was war das?** Eigene Gebiete auf einer Karte anlegen („Gebietswache für Japan“, „beobachte die Gegend um Kiel“). Friday prüfte alle 10 Minuten öffentliche Ereignisse (Erdbeben USGS, NASA EONET, GDACS, Flugzeug-Notfälle) in diesen Gebieten, führte eine Zeitleiste und meldete auf Wunsch (Glocke) per Telegram/Push. Kam als Beitrag #13 aus friday-beitraege (v3.8.0).
- **Entfernt am / in Version:** 12.12.2026, v5.9.0
- **Warum?** Kevin: „Geo-Überwachung, Geo, Satelliten, alles raus“ – nur das Weltgeschehen mit dem einen Globus bleibt. Die Gebiets-Wache war ein eigener Reiter der Welt-Zentrale.
- **Dateien:** liegen in `dateien/`:
  - `server/src/gebietswache.js`, `gebietswache-geo.js`, `gebietswache-kern.js` + die drei `*.test.js`
  - `dashboard/gebietswache/` (Seite mit Karte und Zeitleiste)
  - `anleitungen/97-gebiets-wache.md`
- **Hing zusammen mit:** `server/src/index.js` (Import, `gebietswacheRouten`, `starteGebietswache` mit `notifyAll`), `server/src/brain.js` (Sprachbefehl vor den Modi, brauchte `finde` aus routen.js), `dashboard/sw.js` (Kacheln nicht speichern). Daten am Mac: `server/data/gebietswache.json` (bleibt liegen, wird nicht mehr gelesen).

## Zurückholen

1. Alles aus `dateien/` an dieselbe Stelle kopieren.
2. `git apply -R extras/ausgebaut/gebiets-wache/rueckbau.patch` (brain.js, index.js, sw.js).
3. Die Seite lief als Reiter der Welt-Zentrale – dafür auch `extras/ausgebaut/welt-zentrale-reiter` zurückholen, oder die Seite `/gebietswache/` direkt öffnen.
4. Neue Version, testen, PR.

Code-Stand vor dem Entfernen: [ansehen](https://github.com/kevin-friday/f.r.ai.d.a.y/tree/52cc99f)
