# 192 · Gesundheitsdaten vom iPhone automatisch an Friday (ab v18.10.0)

Apple lässt nur Apps auf dem iPhone direkt an die Health-Daten. Darum schickt ein Kurzbefehl deine Werte an Friday – automatisch, mehrmals am Tag. Die Daten gehen nur an deinen eigenen Mac (über Tailscale), nirgendwo anders hin.

**Neu in v18.10.0:** Du musst nichts mehr ausrechnen. Der Kurzbefehl schickt einfach alle Proben des Tages, Friday zählt selbst zusammen (Schritte, Kalorien …) oder bildet den Schnitt (Puls). Die Schritte „Statistik berechnen“ fallen weg.

## Am schnellsten

Sag am Mac oder iPhone: **„Friday, verbinde meine Gesundheitsdaten“**. Dann öffnet sich Apple-Apps → ❤️ Gesundheit mit der Karte **📲 iPhone automatisch verbinden**. Dort stehen deine Adresse und dein Schlüssel zum Kopieren, und ein Feld zeigt live, ob schon Daten angekommen sind (wird grün).

Tipp: Öffne die Karte am iPhone. Dann steht dort gleich die richtige Tailscale-Adresse.

## Kurzbefehl „Friday Gesundheit“ bauen

1. **Kurzbefehle-App** → **+** → oben Name **Friday Gesundheit**.
2. Aktion **Health-Proben suchen** (engl. „Find Health Samples“):
   - Typ **Schritte**, Filter **Startdatum ist heute**.
   - Wiederhole das für jeden Wert, den Friday kennen soll (siehe Tabelle). Schon Schritte allein reichen zum Start.
   - Für den Schlaf: Typ **Schlafanalyse**, **Startdatum ist in den letzten 1 Tagen**, Filter **Wert ist Schlafend**.
3. Aktion **Inhalte von URL abrufen**:
   - URL: aus der Karte kopieren, z. B. `https://macbook-air-von-kevin.tailb0e1a5.ts.net/api/health`
   - Auf den Pfeil tippen → Methode **POST**
   - **Header** hinzufügen: Schlüssel `Authorization`, Wert aus der Karte kopieren (`Bearer …`)
   - **Hauptteil anfordern: JSON**, dann für jeden Wert ein **Text**-Feld hinzufügen:
     - links der Feldname aus der Tabelle (z. B. `steps`)
     - rechts die passende Variable **Health-Proben** einsetzen, darauf tippen und **Wert** wählen (beim Schlaf **Dauer**)
4. Oben ▶ tippen. Das iPhone fragt einmal nach Zugriff auf Health → **Erlauben**.
5. In der Karte am Mac/iPhone wird es grün: „✅ Verbunden · letzte Daten gerade eben“.

| Feldname | Health-Typ | Friday rechnet |
|---|---|---|
| `steps` | Schritte | Summe |
| `sleepHours` | Schlafanalyse (Dauer) | Summe in Stunden |
| `restingHeartRate` | Ruhepuls | Schnitt |
| `heartRate` | Herzfrequenz | Schnitt |
| `activeEnergy` | Aktive Energie | Summe (kcal) |
| `exerciseMinutes` | Trainingsminuten | Summe |
| `standHours` | Stehstunden | Summe |
| `distance` | Gehen + Laufen Distanz | Summe (km) |
| `flights` | Stockwerke | Summe |
| `hrv` | Herzfrequenzvariabilität | Schnitt (ms) |
| `oxygen` | Blutsauerstoff | Schnitt (%) |
| `weight` | Gewicht | letzter Wert |

Die Namen der Aktionen heißen je nach iOS-Version leicht anders. Wichtig sind nur die Feldnamen links.

## Automatisch mehrmals am Tag

Kurzbefehle → **Automation** → **+** → **Tageszeit** → z. B. **12:00**, täglich → **Sofort ausführen** → **Friday Gesundheit**. Das Gleiche noch für **18:00** und **22:00**. Jeder Lauf überschreibt die Werte von heute mit dem neuesten Stand.

## Fragen an Friday

- „Wie viele Schritte habe ich heute gemacht?“
- „Wie habe ich geschlafen?“
- „Wie ist mein Puls?“ · „Wie ist meine HRV?“ · „Wie weit bin ich heute gelaufen?“
- Auch an der Apple Watch: „Wie war mein Tag?“

## Ohne Bauen: App „Health Auto Export“

Wer die App **Health Auto Export** (App Store, Bezahlfunktion) hat: Automation **REST API**, URL und Header `Authorization` wie oben, Format **JSON**. Friday versteht dieses Format auch und trägt gleich mehrere Tage ein.

## Wenn es nicht klappt

- **Rot/keine Antwort im Kurzbefehl:** Tailscale am iPhone an? Adresse ohne `-1`?
- **„keine Gesundheitswerte gefunden“:** Feldname falsch geschrieben (Groß/klein egal, aber `steps`, nicht `Schritte `mit Leerzeichen).
- **Komische Zahlen:** Bei der Variable nicht **Wert** bzw. **Dauer** gewählt → nochmal auf die Variable tippen.
- Einmal alles nachholen: Health-App → Profilbild → **Alle Gesundheitsdaten exportieren** → Export.zip in Apple-Apps → Gesundheit hochladen.
