# Traden: Reiter „Preis-Alarme“ und „KI-Analyse“

- **Was war das?** Zwei Reiter im Traden-Fenster.
  - Preis-Alarme: eigene Preisgrenzen anlegen (z. B. „BTC über 60.000“) und gegen den Live-Kurs prüfen.
  - KI-Analyse: mehrere Ollama-Modelle eine Kursreihe einschätzen lassen und deren Übereinstimmung zeigen (kein Handelssignal).
- **Entfernt am / in Version:** 2026-12-13, v6.6.0
- **Warum?** Kevin wollte die beiden Reiter nicht mehr („nimm die zwei Reiter rechts raus“).
- **Dateien:**
  - `dateien/dashboard/trading-suite-ui.js`: alte Fassung mit Alarm- und KI-Teil.
  - `dateien/dashboard/index-reiter-ausschnitt.html`: Reiter-Knöpfe und Reiter-Inhalt.
- **Hing zusammen mit:** Die Server-Schnittstellen bleiben erhalten und sind weiter erreichbar. Gespeicherte Regeln bleiben in server/data:
  - /api/trading-suite/rules
  - /api/trading-suite/rules/check
  - /api/trading-suite/ki/models
  - /api/trading-suite/ki/analyze
- Die automatische Markt-Wache in der Übersicht ist davon nicht betroffen.

## Zurückholen

1. Die Knöpfe und den Inhalt aus `index-reiter-ausschnitt.html` wieder in `dashboard/index.html` einsetzen:
   - die Knöpfe in `.mx-tabs` nach „Strategie-Labor“,
   - den Inhalt nach `data-markt-pane="strategie"`.
2. Die Datei `dashboard/trading-suite-ui.js` durch die alte Fassung ersetzen, oder `git apply rueckbau.patch` ausführen.
3. Den SW-Cache in `dashboard/sw.js` hochzählen, eine neue Version anlegen, testen und einen PR machen.
