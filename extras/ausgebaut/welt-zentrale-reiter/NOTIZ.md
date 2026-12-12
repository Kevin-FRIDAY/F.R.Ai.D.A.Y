# Welt-Zentrale-Reiter (Überwachungs-Zentrale, Kontrollzentrum, Geo-Karte, Lagezentrale, Dossier-Reiter)

- **Was war das?** Die Leiste „WELT ZENTRALE“ oben über dem Globus mit eigenen Reitern: 🌍 Lagezentrum, ◎ Überwachung (Lagezentrale `/ueberwachung2/`), ◍ Kontrollzentrum (`/ueberwachung/`), ▧ Geo-Karte (`/geo/`), ⚠ Gebiets-Wache und ◈ Dossier (`/dossier/`). Die Reiter liefen als Unterseiten in einem Schwebefenster (Überwachungs-Zentrale `/ueberwachung-zentrale/`, Skript `ueberwachung-fenster.js`) über dem Globus. Dazu die „◆ Tiefen-Lage“-Leiste und der „▶ Welt-Runde“-Knopf in der Leiste.
- **Entfernt am / in Version:** 12.12.2026, v5.9.0
- **Warum?** Kevin: „Alles, was die Welt betrifft, fliegt raus außer dem Weltgeschehen.“ Keine eigenen Reiter mehr: Schiffe, Satelliten, Flugzeuge, Überwachung und offizielle Dokumente laufen jetzt per Sprache im EINEN Globus (`dashboard/globus-fokus.js`).
- **Dateien:** liegen in `dateien/` (gleiche Ordner wie in Friday):
  - `dashboard/weltzentrale.js` – die Reiter-Leiste (window.FridayWelt)
  - `dashboard/ueberwachung-fenster.js` – Schwebefenster (window.FridayUeberwachungFenster)
  - `dashboard/ueberwachung-zentrale/` – Zentrale mit Reitern
  - `dashboard/ueberwachung/` – Kontrollzentrum
  - `dashboard/ueberwachung2/` – Lagezentrale (öffentliche Lage, Ereignisse)
  - `dashboard/geo/` – Geo-Karte (Leaflet)
  - `dashboard/dossier/` – Oberfläche des Orts-Dossiers (der Server-Teil `server/src/dossier*.js` bleibt und arbeitet jetzt für die Überwachung im Globus)
  - `anleitungen/92-geo-karte.md`, `94-ueberwachung-beitraege.md`, `96-welt-zentrale.md`
- **Hing zusammen mit:** `dashboard/index.html` (zwei `<script>`-Zeilen), `dashboard/sw.js` (Liste SHELL), `dashboard/lage-immersiv.js` (schloss das Schwebefenster), `dashboard/style.css` (#wz im Vollbild), `dashboard/einstellungen-sync.js` (Merker friday_weltzentrale_reiter, friday_dossier_letztes), `dashboard/modi-daten.js` (Einträge fn:FridayWelt.zeige), `server/src/index.js` (X-Frame-Options SAMEORIGIN für die Unterseiten), Sprachbefehle in `server/src/modi.js` („öffne das Kontrollzentrum“, „zeig mir die Geo-Karte“, „analysiere diesen Flughafen“, Aktionen `welt_reiter:*`, `ueberwachung_zentrale`, `ueberwachung_ort`, `ueberwachung_suche`) und `server/src/dossier.js` (Aktionen `welt_reiter:dossier`, `dossier_job:*`).

## Zurückholen

1. Alles aus `dateien/` an dieselbe Stelle in Friday kopieren.
2. `git apply -R extras/ausgebaut/welt-zentrale-reiter/rueckbau.patch` (Zeilen in index.html, sw.js, style.css, lage-immersiv.js, modi-daten.js, einstellungen-sync.js). In `server/src/index.js` die X-Frame-Zeile wieder auf `/^\/(geo|ueberwachung2?|ueberwachung-zentrale|dossier)(\/|$)/ … "SAMEORIGIN"` stellen.
3. Die alten Sprachbefehle stehen im Code-Stand unten (`server/src/modi.js`, `server/src/dossier.js`).
4. Neue Version, testen, PR.

Code-Stand vor dem Entfernen: [ansehen](https://github.com/kevin-friday/f.r.ai.d.a.y/tree/52cc99f)
