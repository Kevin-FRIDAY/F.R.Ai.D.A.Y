# Wikipedia-Funde zeigen (v10.9.0)

Wenn Friday etwas bei Wikipedia nachschlägt, siehst du jetzt, was sie geholt hat.

## So sieht es aus
- Es geht ein Fenster auf: Titel, Bild, die Zusammenfassung, wonach Friday gesucht hat und ein Knopf **Ganzen Artikel öffnen**.
- **Mehrere Funde auf einmal:** Das erste Fenster geht sofort auf. Jedes weitere legt sich leicht versetzt darüber, und zwar genau dann, wenn Friday in ihrer Ansage bei diesem Thema ankommt.
- Ein hinteres Fenster antippen holt es nach vorne. ✕ schließt ein Fenster, **Alle schließen** alle.
- **🔊 Vorlesen** liest den Fund noch einmal vor.

## Per Sprache
- „Friday, zeig mir, was du aus Wikipedia geholt hast“
- „Was hast du bei Wikipedia gefunden?“
- „Zeig mir den Wikipedia-Artikel“
- „Zeig mir alle Wikipedia-Funde“ (Liste der früheren Funde)

Hat Friday kurz hintereinander mehrere Sachen nachgeschlagen, zeigt sie alle wieder als Fenster-Stapel und erzählt dazu.

## Gut zu wissen
- Gemerkt werden die letzten 50 Funde in `server/data/wiki-funde.json`. Updates überschreiben sie nicht.
- Kostet nichts (Wikipedia ist frei). Der Befehl zum Zeigen braucht kein Claude.
- Ist die Stimme aus, blättern die Fenster nacheinander auf.
