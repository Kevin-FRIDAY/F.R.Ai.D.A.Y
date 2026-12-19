# Werkzeug-Kacheln einzeln (95 Kacheln → 29)

- **Was war das?** Im Werkzeug-Menü hatte jede Funktion ihre eigene Kachel, z. B. unter ÜBERWACHUNG gleich vier für die Kamera (Kamera-Zentrale, Kamera-Wache, Friday Vision, Kamera). Insgesamt 95 Kacheln.
- **Entfernt am / in Version:** 19.12.2026, v7.1.0
- **Warum?** Kevin: „Alles was zusammengehört zusammenpacken, alles was mit Kamera zu tun hat in 1 packen und nicht 10 verschiedene, und das für alles.“
- **Was jetzt?** Pro Thema EINE Kachel. Keine Funktion ist weg:
  - **Kamera** öffnet die Kamera-Zentrale (Reiter Kamera, Vision, Wache, Fotos).
  - **Werkstatt-Zentrale** öffnet die Werkstatt mit allen Reitern.
  - Alle anderen Themen sind **Sammel-Fächer**: Tippen öffnet ein kleines Fenster mit den Funktionen darin (wie ein Ordner auf dem iPhone). Die kleine Zahl an der Kachel sagt, wie viele drinstecken.
  - Die Suche oben im Menü findet weiter jede einzelne Funktion (tippe z. B. „Vision“ → Kachel Kamera).
  - Sprachbefehle sind unverändert.
- **Dateien:** Keine Datei gelöscht. Geändert: `dashboard/modi-daten.js` (Einteilung), `dashboard/menue-plus.js` (alte Kacheln in eine unsichtbare Ablage `#menu-ablage`), `dashboard/modi.js` (Sammel-Fenster `#sammel`). Die alte Einteilung liegt in `dateien/dashboard/modi-daten-vorher.js`.

## Zurückholen

1. Im Friday-Ordner: `git apply -R extras/ausgebaut/werkzeug-kacheln/rueckbau.patch` (klappt, solange modi-daten.js sich nicht stark geändert hat; sonst die Listen `f: [...]` aus `dateien/dashboard/modi-daten-vorher.js` von Hand übernehmen).
2. Sammel-Fenster und Ablage dürfen bleiben, sie stören ohne Sammel-Kacheln nicht.
3. Neue Version, testen, PR.

Code-Stand vor dem Entfernen: [ansehen](https://github.com/kevin-friday/f.r.ai.d.a.y/tree/d1e4ad3)
