# Friday schneller und sparsamer (v5.4.0)

Alles läuft von selbst. Du musst nichts einstellen und es gibt keine neuen Knöpfe.

## Was sich geändert hat

- **Eve ist weg.** Eve (die Testversion) lief immer als zweite, komplette Friday mit. Das kostete viel
  Arbeitsspeicher, und alles im Hintergrund lief doppelt. Auf deinen Wunsch ist Eve jetzt ganz entfernt:
  kein Umschalter oben mehr, keine Schlösser, keine gesperrten Testfunktionen. Alles, was vorher nur in
  Eve offen war, ist jetzt in Friday frei. Eves Kopie deiner Daten (server/data/eve-daten) löscht Friday
  beim ersten Start von selbst. Was du in ~/Friday-Eve gebaut hast (Spiele, Webseiten, Videos), bleibt liegen.
- **Der Kopf spart, wenn keiner hinschaut.** Rührst du 90 Sekunden lang weder Maus noch Tastatur und
  Friday spricht nicht, zeichnet der Kopf etwas langsamer und die Deko-Animationen laufen sparsamer.
  Gemessen: rund ein Drittel weniger Rechenlast. Sobald du dich bewegst oder „Friday“ sagst, ist alles
  sofort wieder voll flüssig.
- **Kein Hänger mehr beim Start und nachts.** Die Kraftwerks- und Flughafen-Listen für das Weltgeschehen
  brauchen beim Einlesen jetzt wenige Megabyte statt über 400. Der nächtliche Code-Selbsttest läuft im
  Hintergrund, Friday antwortet währenddessen weiter.
- **Sicherungen belegen nur noch den Platz der Änderungen.** Was sich seit der letzten Sicherung nicht
  geändert hat, wird nicht noch einmal kopiert, sondern verknüpft. Jede Sicherung bleibt vollständig und
  lässt sich wie gewohnt zurückholen. Ältere Sicherungen legt Friday nachts (04:40) genauso zusammen.

## Per Sprache

| Du sagst | Friday macht |
|---|---|
| „Friday, wie viel Speicher brauchst du?“ | sagt, wie viel Arbeitsspeicher und Festplatte sie belegt und was am meisten Platz braucht |
| „Friday, räum auf“ / „Friday, mach Platz“ / „Friday, mach dich schneller“ | legt doppelte Dateien in den Sicherungen zusammen, kürzt übergroße Protokolle, entfernt liegengebliebene Zwischendateien und leert Fotos, die seit über 30 Tagen im Archiv-Papierkorb liegen |

Friday löscht dabei nichts von dir: keine Fotos außerhalb des Papierkorbs, keine Videos, keine Webseiten,
kein Gedächtnis.
