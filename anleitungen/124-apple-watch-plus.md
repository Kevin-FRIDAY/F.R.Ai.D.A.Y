# 124 · Apple Watch Plus: Gespräch, Standort, Leise-Modus, Gesundheit (ab v7.5.0)

Baut auf [Anleitung 119](119-apple-watch.md) auf. Der Kurzbefehl **Friday** kann jetzt:

1. **Gespräch:** Stellt Friday eine Frage („Welches Land?“), hört die Uhr gleich weiter zu.
   „Danke“, „Stopp“, „Das war's“ oder einfach nichts sagen beendet das Gespräch.
2. **Standort:** Friday weiß, wo du bist („Wie wird das Wetter hier?“, „Wie komme ich nach Hause?“).
3. **Leise-Modus:** Im Termin (Kalender) oder im Schlafmodus antwortet Friday nur als Mitteilung und vibriert.
   Selbst einschalten: „**leise**, wie spät ist es?“ oder „… **aber leise**“. „**laut**, …“ erzwingt Sprechen.
4. **Gesundheit:** „Wie viele Schritte habe ich?“, „Wie habe ich geschlafen?“, „Wie war mein Tag?“
   antwortet Friday sofort, auch ohne Claude. Dafür braucht es den zweiten Kurzbefehl unten.

## Kurzbefehl „Friday“ umbauen (am iPhone)

So sieht er am Ende aus, von oben nach unten:

```
Aktuellen Standort abrufen
Wiederholen 10-mal
    Text diktieren
    Inhalte von URL abrufen          (wie bisher + lat/lon)
    Wenn  Inhalte der URL  beginnt mit  🔕
        Mitteilung anzeigen  Inhalte der URL
        Kurzbefehl stoppen
    Sonst
        Inhalte der URL sprechen
    Ende Wenn
    Wenn  Inhalte der URL  enthält nicht  ?
        Kurzbefehl stoppen
    Ende Wenn
Ende Wiederholen
```

Schritte:

1. Kurzbefehl **Friday** öffnen.
2. Ganz oben neue Aktion **Aktuellen Standort abrufen** einfügen (gedrückt halten und ganz nach oben ziehen).
3. Neue Aktion **Wiederholen** hinzufügen, Anzahl **10**. Die drei alten Aktionen
   (Text diktieren, Inhalte von URL abrufen, Text sprechen) per Ziehen **zwischen Wiederholen und Ende** schieben.
4. Bei **Inhalte von URL abrufen** → Pfeil ▸ → JSON zwei neue Felder (Typ **Text**):
   - `lat` = Variable **Aktueller Standort** → darauf tippen → **Breitengrad**
   - `lon` = Variable **Aktueller Standort** → darauf tippen → **Längengrad**
5. Unter „Inhalte von URL abrufen“ die Aktion **Wenn** einfügen:
   Eingabe **Inhalte der URL**, Bedingung **beginnt mit**, Text `🔕` (Emoji „Glocke durchgestrichen“).
   - Zwischen *Wenn* und *Sonst*: **Mitteilung anzeigen** (Text = Inhalte der URL) und **Kurzbefehl stoppen**.
   - Die Aktion **Text sprechen** zwischen *Sonst* und *Ende Wenn* schieben.
6. Darunter (noch innerhalb von Wiederholen) noch ein **Wenn**:
   **Inhalte der URL** – **enthält nicht** – `?` → darin **Kurzbefehl stoppen**.

Fertig. Beim ersten Start fragt die Uhr einmal, ob Friday den Standort benutzen darf → **Erlauben**.

## Zweiter Kurzbefehl „Friday Gesundheit“ (automatisch jeden Abend)

Neue, einfachere Version: [Anleitung 192](192-gesundheit-vom-iphone.md). Alte Kurzform:

1. Kurzbefehle → **+** → Name **Friday Gesundheit**.
2. **Health-Proben suchen**: Schritte, heute → **Statistik berechnen**: Summe.
3. **Health-Proben suchen**: Schlafanalyse, letzte 1 Tage → **Statistik berechnen**: Summe in Stunden.
4. **Health-Proben suchen**: Ruhepuls, Neueste, Limit 1.
5. **Inhalte von URL abrufen**: `https://DEINE-ADRESSE/api/health`, POST, gleicher Header wie bei Friday,
   JSON: `steps`, `sleepHours`, `restingHeartRate` (Werte aus 2–4). Optional `activeEnergy` (aktive Energie).
6. **Automation** → **+** → **Tageszeit** 21:00 täglich → **Sofort ausführen** → Friday Gesundheit.
   Gern eine zweite Automation morgens um 7:00 für den Schlaf.

Zahlen mit Komma („7,5“) versteht Friday jetzt auch.

## Hinweise

- Der Standort geht nur an deinen eigenen Mac. Ausschalten: in Friday unter Routen → Standort aus.
- „Leise“ automatisch braucht den Kalender in Friday (Verbindungen) bzw. den Schlafmodus.
- Die Uhr spricht mit ihrer eigenen Stimme (Aktion „Text sprechen“ → Stimme wählbar).
