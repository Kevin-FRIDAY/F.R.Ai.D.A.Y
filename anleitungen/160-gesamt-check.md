# Gesamt-Check nach Weihnachten (v13.3.0)

Ich habe alles Neue der letzten Tage durchgespielt (Windpark, Windrad, Solar-, Lade- und Speicher-Planer, Statik,
Bogen-Talbrücke, Higgsfield, Relief-Globus, Sprach-Herz, Mail, PDFs) und dazu deine echten Sätze vom 19. bis 25.12.
noch einmal durch Friday geschickt. Diese Fehler sind jetzt weg:

| Was du gesagt hast | Was passierte | Jetzt |
|---|---|---|
| „Ich habe in Google Maps einen Marker gesetzt, bau mir da eine Brücke“ | Friday baute jedes Mal am **Loch an Daimh in Schottland** – aus einem alten Google-Maps-Tab in Safari | Liegt vorne ein Browser, in den Friday nicht schauen kann (z. B. **Firefox**) und zeigt er Google Maps, sagt Friday das ehrlich, statt einen alten Tab zu nehmen. Tabs im vordersten Browser gewinnen. Liegt der Marker über 300 km von zu Hause weg, sagt Friday „Achtung, der Marker liegt rund 1.250 Kilometer von dir weg, bei Vereinigtes Königreich“. |
| „Google Maps Marker gesetzt, mach da bitte eine Brücke“ | Der Satz wurde zerteilt, die Brücke landete ohne Ort in der Werkstatt | Bleibt ein Auftrag für die Karte |
| „Was habe ich heute für Termine?“ | „Du hast keine offenen Erinnerungen“ | Friday fragt den Kalender. Ist der Mac nicht da, sagt sie das dazu. |
| „Okay danke, Werkstatt schließen“ / „Die Werkstatt ist noch offen, schließt die Werkstatt“ | Claude sagte, das geht nicht | Werkstatt geht zu |
| „Zeig mir alle nach und nach“ / „Öffne alle 30 Kameras“ (nach den Live-Kameras in Los Angeles) | Claude sagte, das geht nicht | Friday zeigt die Kameras von eben nacheinander („nächste Kamera“, „Live-Kameras aus“) |
| „Zeig mir den Globus mit Relief“ | ging an Claude | Relief und Meerestiefen gehen an |
| „Zeige mir den Trading Markt“ | ging an Claude | Traden geht auf |

Außerdem im Hintergrund:

- **Funktionsprüfung meldete jede Nacht 1 Fehler** („eve-prozess.js: IST_EVE fehlt“). Das waren alte Eve-Dateien, die das
  Update nie gelöscht hat. Ab jetzt räumt das Update Programm-Dateien weg, die es in der neuen Version nicht mehr gibt
  (nur in `server/src`, deine Daten bleiben; die Notfall-Kopie hat sie noch).
- **Friday-Doktor: „15× Fehler: Wissens-Wachstum“**: Das war nur fehlendes Internet (Mac im Ruhezustand). Hintergrund-Aufgaben
  ohne Internet werden jetzt übersprungen statt als Fehler gezählt. Am Mac lief das Lernen heute normal (106 von 101 Einträgen).
- Der Revolut-X-Bot hatte im alten Log über 1.000 Mal „Insufficient balance“. Das ist schon seit v10.8.0 behoben, im aktuellen Log taucht es nicht mehr auf.
