# Komplett-Check (v3.0.0)

Friday wurde einmal komplett durchgeprüft: alle 13 Modi, jedes Fenster, jede Einstellung, rund 200 Sprachbefehle, am Mac und am iPhone.

## Was repariert wurde

- **Katastrophen melden / Welt-Alarm:** Friday sagte "komme nicht an die Daten". Grund: Wenn es weltweit gerade keine große Katastrophe gibt, antwortet GDACS mit einer leeren Antwort, und Friday hielt das für einen Fehler. Jetzt sagt Friday "Gute Nachricht, gerade keine große Katastrophe" und zeigt die stärksten laufenden Ereignisse (z. B. Flut, Waldbrand). Ländernamen jetzt auf Deutsch.
- **Kalender:** Abfragen blockierten Friday teils über eine Minute und lieferten falsche große Zahlen. Jetzt mit Zwischenspeicher, Laden im Hintergrund und einem schnellen Weg, wenn der Kalender vollen Zugriff hat.
- **Apple Musik:** "Was läuft gerade?" brach mit Fehler ab. Behoben.
- **ISS:** Ein zweiter Versuch, wenn die Daten kurz nicht kommen.
- **Sprachbefehle, die falsch ankamen oder Claude brauchten:** "Mach eine Sicherung", "Gibt es ein Update?", "Zeig mir das Agenten-Team", "Zeig mir den Heimweg", "Wann fährt die nächste Bahn?", "Was ist im Kühlschrank?", "Lern mit mir", "Brauche ich einen Schirm?", "Wie ist die Luft?", "Tschüss" und "Das war's", "Was steht heute an?" (ohne Mac), "Nächster Raketenstart" (wurde als Hausführung erkannt).
- **Lexikon:** Gab vorher bei unpassenden Sätzen zufällige Fakten aus. Jetzt nur noch, wenn ein echtes Stichwort passt.

## Was nur du erledigen kannst

- Claude-Guthaben aufladen (console.anthropic.com → Billing). Ohne Guthaben antwortet Friday nur mit den eingebauten Befehlen.
- Optional: Kalender in Systemeinstellungen → Datenschutz → Kalender auf "Vollzugriff" für Friday/Terminal stellen. Dann sind Termine sofort da.
