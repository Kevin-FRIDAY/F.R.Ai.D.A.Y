# Webseiten öffnen, lesen und vergleichen (v8.2.0)

Friday holt öffentliche Webseiten jetzt selbst ab, liest sie und vergleicht sie. Früher sagte sie bei so einem
Auftrag „das kann ich nicht“.

## So sagst du es
- „Friday, öffne sushiforyou.de und Lieferando Sushiforyou und vergleiche die Preise.“
- „Vergleiche die Preise von sushiforyou.de mit der Lieferando-Seite von Sushi for you. Gibt es Unstimmigkeiten?“
- „Lies mir sushiforyou.de vor.“ · „Was kostet die Miso-Suppe auf sushiforyou.de?“
- Du kannst eine Adresse sagen (sushiforyou.de) oder eine Plattform mit Namen (Lieferando Sushiforyou, Wolt …).
  Die Adresse sucht Friday selbst: zuerst auf der Webseite des Restaurants (die verlinkt oft auf Lieferando),
  sonst über eine Websuche.

## Was du bekommst
- Friday sagt das Wichtigste: wie viele Gerichte es auf beiden Seiten gibt, wo die Preise abweichen und um wie
  viel Prozent, die größten Unterschiede und was auffällt (andere Telefonnummer, anderer Mindestbestellwert …).
- Es öffnet sich das Fenster **Webseiten-Vergleich**:
  - jede Seite als Karte mit Link, Lieferkosten, Mindestbestellwert, Telefon, Adresse, Öffnungszeiten
  - Kacheln: auf beiden, Preis weicht ab, Durchschnitt, nur auf einer Seite
  - „Auffällig“: alle Widersprüche auf einen Blick
  - Tabelle mit allen Gerichten nebeneinander, Filter „Preis weicht ab“ und „Nur auf …“. Rot = teurer, grün = günstiger.
  - Oben kannst du selbst zwei Seiten eintragen und auf „Vergleichen“ tippen.
- Sagst du „öffne“, gehen die Seiten am Mac zusätzlich im Browser auf (wenn der Mac verbunden ist).

## Das geht auch ohne Claude-Guthaben
Der Vergleich mit Ansage läuft komplett auf deinem Mac. Claude braucht Friday nur, wenn du frei formulierst
(„schau mal, ob die Speisekarte bei Lieferando zur Webseite passt“) – dann nimmt Claude dasselbe Werkzeug.

## Ehrlich: Grenzen
- Nur öffentliche Seiten. Friday meldet sich nirgends an, füllt keine Formulare aus und bestellt nichts.
- Manche Seiten bauen ihre Speisekarte erst im Browser auf oder blocken automatische Abrufe. Dann sagt Friday das
  („konnte ich nicht lesen“ bzw. „lädt ihre Speisekarte erst im Browser“), statt etwas zu erfinden.
- Gleiche Gerichte erkennt Friday auch bei leicht anderer Schreibweise („Lachs Maki 8 Stk.“ = „Lachs Maki (8 Stück)“).
  Heißen sie ganz anders, landen sie unter „nur auf einer Seite“.
- Heimnetz-Adressen (Router, Mac, Tailscale) ruft Friday hier aus Sicherheitsgründen nicht ab.
