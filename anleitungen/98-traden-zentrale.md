# Traden-Zentrale (ab v3.9.0)

Im Fenster **Traden** gibt es neben Übersicht, Kurse und Verlauf drei weitere Reiter. Idee und Kernlogik kommen aus Beitrag #14 im Beitrags-Bereich.

Seit v5.8.0 gibt es **kein Spielgeld-Depot (Paper-Depot) und keinen virtuellen Risikomanager mehr**. Gehandelt wird nur noch echt über den Revolut-X-Bot – innerhalb von Budget und Verlustgrenze. Die Strategie des Bots steht in `98b-handelsstrategie.md`.

## Die Reiter
- **Strategie-Labor**: oben „Fridays Handelsstrategie“ mit allen Regeln des Bots und dem Knopf **Strategie mit echten Kursen testen** (neue gegen alte Regeln, letzte 3 Tage). Darunter der SMA-Crossover-Test. „Kurse laden“ holt ein Jahr echte Tageskurse (z. B. `BTC-USD`, `^GDAXI`, `AAPL`). Ein Test der Vergangenheit ist keine Vorhersage.
- *(seit v6.6.0 ausgebaut, siehe extras/ausgebaut/traden-preisalarme-ki)* **Preis-Alarme**: Regeln wie „BTC-USD über 60.000“. Lässt du den Kurs leer, holt Friday den Live-Kurs. Die automatische Markt-Wache bleibt wie bisher in der Übersicht.
- *(seit v6.6.0 ausgebaut)* **KI-Analyse**: vergleicht bis zu vier Ollama-Modelle. Friday nutzt dafür deine Ollama-Einstellung (lokal oder Cloud). Ergebnis ist kein Handelssignal.

## Gespeichert
`server/data/trading-suite.json` (Preis-Alarme, wird bei Updates nicht überschrieben). Alte Paper-Trades darin werden nicht mehr benutzt.
