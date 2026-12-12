# Osiris Live-Karte

- **Was war das?** Ein Knopf „◎ Osiris Live“ im Weltgeschehen und ein Eintrag im Welt-Modus. Er öffnete die fremde Lagekarte osirisai.live in einem eigenen Tab (am Mac auch eine lokale Kopie auf Port 3100, eingebettet über dem Globus). Dazu: Sprachbefehl „öffne Osiris / Lagekarte“, Prüfung im System-Check, Einstellung „Direkt mit Osiris-Karte öffnen“.
- **Entfernt am / in Version:** 12.12.2026, v5.9.0
- **Warum?** Kevin: „Osiris raus, die Funktionen sind ja schon in der Welt.“ Alles Weltgeschehen läuft jetzt in dem EINEN Globus.
- **Dateien:** `dateien/server/src/osiris.js` (gleiche Ordner wie in Friday)
- **Hing zusammen mit:** `dashboard/app.js` (openOsiris, showOsirisEmbed, Menü-Klick data-osiris, Einstellung friday_osiris_default), `dashboard/index.html` (Knopf #osiris-btn, Kasten #lage-osiris, Schalter #set-osiris-default), `dashboard/style.css` (.lage-osiris), `dashboard/modi-daten.js` + `modi.js` (Eintrag „Osiris Live“), `dashboard/oekosystem.js`, `server/src/index.js` (GET /api/osiris), `server/src/tools.js` (open_app „osiris“, „lagekarte“, „weltkarte“, „lagezentrum“), `server/src/offline.js` (WEB_ZIELE), `server/src/syscheck.js` (Prüfung „Osiris“).

## Zurückholen

1. `dateien/server/src/osiris.js` nach `server/src/osiris.js` kopieren.
2. Die übrigen Zeilen stehen in `rueckbau.patch` (alles, was in den anderen Dateien entfernt wurde). Im Friday-Ordner: `git apply -R extras/ausgebaut/osiris/rueckbau.patch` (klappt, solange die Dateien sich nicht stark geändert haben; sonst die Zeilen von Hand übernehmen).
3. Neue Version, testen, PR.

Code-Stand vor dem Entfernen: [ansehen](https://github.com/kevin-friday/f.r.ai.d.a.y/tree/52cc99f)
