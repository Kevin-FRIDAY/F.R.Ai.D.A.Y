# Welt-Kacheln (Welt-Runde, Satelliten & ISS, Schiffe, Flugzeuge)

- **Was war das?** Vier Kacheln im Werkzeug-Menü unter WELT: „Welt-Runde“ (Friday fliegt die Brennpunkte ab und liest vor), „Satelliten & ISS“, „Schiffe“ und „Flugzeuge“ (jeweils nur diese Ebene im Globus).
- **Entfernt am / in Version:** 13.12.2026, v6.1.0
- **Warum?** Kevin: „Das was rot markiert ist rausnehmen, aber die Funktionen ins Weltgeschehen einbetten.“ Die Funktionen gibt es weiter, nur per Sprache im Weltgeschehen:
  - „Friday, zeig mir was in der Welt passiert“ → Welt-Runde: nur Brennpunkte und Nachrichten, alle Ebenen aus.
  - „Zeig mir die ISS“ → nur die ISS mit Steckbrief und alle übrigen Satelliten.
  - „Zeig mir die Schiffe / Flugzeuge / Erdbeben / Vulkane / Brände / Unwetter“ → nur diese Ebene.
- **Dateien:** Es wurde keine Datei gelöscht, nur vier Zeilen in `dashboard/modi-daten.js`. Die Zeilen liegen in `dateien/dashboard/modi-daten-welt-kacheln.js`.
- **Hing zusammen mit:** `FridayWelttour.start` (dashboard/welttour.js), `FridayFokus.ebene` (dashboard/globus-fokus.js). Beides ist noch da.

## Zurückholen

1. Im Friday-Ordner: `git apply -R extras/ausgebaut/welt-kacheln/rueckbau.patch` (klappt, solange modi-daten.js sich nicht stark geändert hat; sonst die vier Zeilen aus `dateien/dashboard/modi-daten-welt-kacheln.js` von Hand unter „Weltgeschehen“ einsetzen).
2. Neue Version, testen, PR.

Code-Stand vor dem Entfernen: [ansehen](https://github.com/kevin-friday/f.r.ai.d.a.y/tree/f512713)
