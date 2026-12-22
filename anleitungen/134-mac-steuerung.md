# Friday steuert den ganzen Mac (v9.5.0)

Friday bedient jetzt nicht nur Musik, Lautstärke und ein paar Apps, sondern deinen kompletten Mac:
jede installierte App, alle Browser, Fenster, Tasten, Tippen, Fotos, Notizen, Ordner und notfalls auch die Maus.

## Einmal erlauben (2 Minuten)

macOS fragt beim ersten Mal nach. Damit alles klappt:

1. **Systemeinstellungen → Datenschutz & Sicherheit → Bedienungshilfen** → „node“ einschalten
   (fehlt es, mit **+** hinzufügen: `/opt/homebrew/bin/node` bzw. `/usr/local/bin/node`). Das braucht Friday zum Tippen, für Tasten, Fenster und Klicks.
2. **Datenschutz & Sicherheit → Automation** → bei „node“ alles einschalten, was dort steht (System Events, Fotos, Notizen, Safari, Chrome …).
   Neue Einträge erscheinen, sobald Friday die App das erste Mal steuert. Dann einfach „OK“ tippen.
3. **Datenschutz & Sicherheit → Bildschirm- & Systemaudioaufnahme** → „node“ einschalten (für Bildschirmfotos und damit Friday auf den Bildschirm schauen kann).

Fehlt eine Erlaubnis, sagt Friday dir genau, welche.

## Was du sagen kannst (ohne Guthaben, sofort)

| Bereich | Beispiele |
|---|---|
| Apps | „Öffne Pixelmator“, „Starte Excel“, „Beende Word“, „Mach Spotify zu“, „Wechsel zu Notizen“, „Hol Safari nach vorne“, „Welche Apps laufen?“, „Versteck Mail“, „Räum den Bildschirm auf“ |
| Browser | „Öffne YouTube in Chrome“, „Geh auf spiegel.de mit Firefox“, „Such bei YouTube nach Katzenvideos“, „Such bei Amazon nach Kopfhörern in Safari“, „Google nach Pizza in der Nähe“ |
| Tabs | „Neuer Tab“, „Neuer Tab in Chrome“, „Tab schließen“, „Hol den Tab wieder“, „Nächster Tab“, „Seite neu laden“, „Geh zurück“, „Welche Seite ist offen?“ |
| Fenster | „Fenster nach links“ / „rechts“ / „oben“ / „unten“, „Mach das Fenster groß“, „Fenster in die Mitte“, „Fenster minimieren“, „Neues Fenster“, „Schieb das Safari-Fenster nach rechts“, „Safari im Vollbild“ |
| Tippen | „Tippe: Bin in zehn Minuten da“, „Schreib in Notizen: Milch kaufen“, „Tippe: Hallo zusammen und drück Enter“ |
| Tasten | „Kopiere das“, „Füg es ein“, „Ausschneiden“, „Markier alles“, „Speicher das“, „Drück Enter“, „Drück Escape“, „Pfeil runter“, „Mach die Seite größer“, „Scroll runter“ |
| Vorlesen | „Was ist in der Zwischenablage?“, „Lies mir den markierten Text vor“ |
| Fotos | „Zeig mir meine Fotos vom Strand“, „Such in Fotos nach Hund“, „Öffne das Album Urlaub“ |
| Notizen | „Öffne die Notiz Einkauf“, „Füg Milch zur Notiz Einkauf hinzu“ (neue Notizen wie bisher: „Neue Notiz: …“) |
| Ordner | „Öffne Downloads“, „Zeig mir den Schreibtisch“, „Öffne iCloud Drive“, „Öffne den Bilder-Ordner“ |
| Sonstiges | „Mach ein Bildschirmfoto“ (liegt im Archiv unter Bildschirmfotos), „Bildschirm heller“ / „dunkler“, „Was kannst du am Mac?“ |

**Wichtig:** Wenn du am Mac mit Friday sprichst, ist meist Fridays Dashboard vorne. Dann tippt und drückt Friday nicht
in sich selbst, sondern in die App direkt dahinter (oder in die App, die du nennst: „Schreib in TextEdit: …“).

## Mit Claude: alles andere

Fragt man etwas, das keine feste Aktion ist („Klick in Pages auf Teilen“, „Stell in den Einstellungen das WLAN-Menü ein“),
schaut Friday auf den Bildschirm, klickt selbst und schaut danach zur Kontrolle noch einmal hin. Schritt für Schritt.

## Grenzen

- Friday tippt keine Passwörter, kauft nichts und löscht nichts ohne dein ausdrückliches Okay.
- Der Browser, in dem Fridays Dashboard läuft, wird nicht beendet (sonst wäre Friday weg). Sag dann „Tab schließen“.
- Im Gäste-Modus liest und schreibt Friday nichts in privaten Apps (Fotos, Notizen, Zwischenablage, Tippen).
- Firefox lässt sich öffnen und mit Tasten bedienen, aber nicht auslesen („welche Seite ist offen“ geht mit Safari und Chrome-Browsern).

## Redefluss und Wortschatz (auch neu in v9.5.0)

- Friday spricht Abkürzungen und Zeichen jetzt so, wie man sie sagt: „z. B.“ → „zum Beispiel“, „20 km/h“ → „20 Kilometer pro Stunde“,
  „18 °C“ → „18 Grad“, „49 €“ → „49 Euro“, Klammern als Einschub, Links nur als Seitenname, keine Aufzählungszeichen und Emojis.
- Friday verbindet Sätze natürlicher, wiederholt Wörter seltener und sagt „Boss“ nicht mehr in jedem Satz.
- Bestätigungen klingen jedes Mal etwas anders, und es gibt mehr Smalltalk ohne Guthaben:
  „Tschüss“, „Ich bin wieder da“, „Bist du da?“, „Was machst du?“, „Guten Morgen“, „Entschuldigung“ …
