# 116 · Alles auf der Welt antippen: Steckbrief für Seen, Berge, Flüsse, Städte, Firmen (ab v6.8.0)

Im **Weltgeschehen** kannst du jetzt fast alles antippen. Friday schaut nach, was an der Stelle liegt,
und zeigt rechts (iPhone: unten) einen **Steckbrief** mit Foto, den wichtigsten Zahlen, einem kurzen Text
und „In der Nähe“. Das Wichtigste liest Friday kurz vor.

## So geht's

1. Weltgeschehen öffnen und ein Land antippen (z. B. Deutschland). Die Detailkarte erscheint.
2. Auf der Karte irgendwo hintippen: auf einen See, einen Berg, eine Stadt, ein Firmengelände.
3. Der Steckbrief kommt. Die Punkte „In der Nähe“ (auf der Karte und als Knöpfe) kannst du auch antippen.
4. Schließen: ✕, Esc-Taste oder auf dem iPhone nach unten wischen.

Auf dem Globus selbst gilt: erstes Tippen auf ein Land wählt das Land wie bisher. Tippst du danach
**ins gewählte Land** oder **aufs Meer**, kommt der Steckbrief der Stelle (z. B. „Atlantischer Ozean“).

## Was drinsteht

| Art | Zahlen (wenn die Quelle sie hat) |
|---|---|
| See | Fläche, größte Tiefe, Wassermenge, Länge, Breite, Höhe, **Alter**, Zu- und Abfluss |
| Berg / Vulkan | Höhe, Schartenhöhe, Gebirge, **Alter**, Erstbesteigung, Gestein |
| Fluss | Länge, Einzugsgebiet, Abfluss, Quelle, Mündung, Nebenflüsse |
| Firma | Mitarbeiter, Umsatz, Gewinn, Börsenwert, Branche, Produkte, gegründet, Hauptsitz, was sie macht |
| Stadt | Einwohner, Fläche, Höhe, gegründet |
| Insel, Gletscher, Meer, Bauwerk … | Fläche, Höhe, Länge, Baujahr usw. |

**Alter:** Steht das Alter nicht als Zahl in Wikidata, sucht Friday im Wikipedia-Text einen Satz dazu
(z. B. „vor etwa 15.000 Jahren“) und zeigt ihn **wörtlich** in Anführungszeichen. Gibt es keinen,
steht „keine gesicherte Angabe in den Quellen“. Friday schätzt nichts.

## Per Sprache

| Du sagst | Was passiert |
|---|---|
| „Friday, was ist das für ein See?“ (nach dem Antippen) | Nächster See an der Stelle |
| „Was ist das für ein Berg / Fluss / eine Stadt / Firma?“ | genauso für Berge, Flüsse, Städte, Firmen … |
| „Was ist das hier?“ | Steckbrief der zuletzt angetippten Stelle |
| „Wie tief ist der Bodensee?“ | Antwort + Steckbrief, Friday fliegt hin |
| „Wie hoch ist die Zugspitze?“ / „Wie lang ist der Rhein?“ | genauso |
| „Was macht die Firma Siemens?“ / „Wie viele Mitarbeiter hat BMW?“ | Firmen-Steckbrief |
| „Steckbrief Mount Everest“ | Steckbrief zu jedem Namen |

Länder („Steckbrief Japan“) öffnen weiter das Länder-Fenster.

## Quellen und Grenzen

- **OpenStreetMap / Nominatim** (was liegt an der Stelle), **Wikidata** (Zahlen, In der Nähe), **Wikipedia** (Text, Foto).
  Alles kostenlos und ohne Schlüssel, ohne Claude-Guthaben.
- Unter jedem Steckbrief stehen die Quellen mit Link und Stand.
- Keine Personen: Personen-Einträge werden abgelehnt, Gründer oder Chefs werden nie angezeigt.
- Zwischenspeicher auf dem Mac (`server/data/dossiers/cache`), damit die Dienste geschont werden.
- Kleine Orte ohne Lexikon-Eintrag zeigen nur, was in der offenen Karte steht.
