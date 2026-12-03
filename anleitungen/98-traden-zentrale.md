# Traden-Zentrale (ab v3.9.0)

Im Fenster **Traden / Markt-Radar** gibt es fünf neue Reiter. Idee und Kernlogik kommen aus Beitrag #14 im Beitrags-Bereich; Friday hat ihn geprüft und an Markt-Radar und Ollama angeschlossen.

**Alles hier ist Spielgeld.** Es gibt keine echten Orders und keine Verbindung zu Revolut X.

## Die Reiter
- **Paper-Depot**: virtuell kaufen und verkaufen (Start 10.000 €), mit Gebühren, Einstandspreis und Gewinn/Verlust. „Live-Kurs holen“ trägt den aktuellen Kurs aus dem Markt-Radar ein. Vor jedem Kauf prüft der Risikomanager die Limits.
- **Strategie-Labor**: SMA-Crossover-Test. „Kurse laden“ holt ein Jahr echte Tageskurse (z. B. `BTC-USD`, `^GDAXI`, `AAPL`). Ein Test der Vergangenheit ist keine Vorhersage.
- **Risiko**: prüft, ob ein geplanter Einsatz in deine Limits passt (Positionsgröße, Gesamteinsatz, Tagesverlust, Anzahl Positionen).
- **Preis-Alarme**: Regeln wie „BTC-USD über 60.000“. Lässt du den Kurs leer, holt Friday den Live-Kurs. Die automatische Markt-Wache bleibt wie bisher in der Übersicht.
- **KI-Analyse**: vergleicht bis zu vier Ollama-Modelle. Friday nutzt dafür deine Ollama-Einstellung (lokal oder Cloud). Ergebnis ist kein Handelssignal.

## Gespeichert
`server/data/trading-suite.json` (wird bei Updates nicht überschrieben). Zurücksetzen nur mit Bestätigung.
