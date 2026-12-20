# Bauvideo: zusehen, wie Friday baut (v7.10.0)

Nach jedem Bau in der 3D-Werkstatt macht **Blender** auf dem Mac jetzt nicht nur das fertige Bild,
sondern auch ein **Video vom Bauen**:

- Die Teile kommen **nacheinander**, Bauabschnitt für Bauabschnitt (bei der Hängebrücke: Fluss und Ufer, Pylone, Tragseile, Fahrbahn).
- Ein **Turmdrehkran** dreht sich zu den großen Teilen, der Haken bringt sie an ihren Platz.
- Bei Stahl und Metall sprühen **Schweißfunken**, bei Beton, Erde und Stein steigt **Staub** auf.
- Unten im Bild steht, **welcher Schritt** gerade dran ist und **welche Werkzeuge** Friday benutzt
  (Kran, Bagger, Betonpumpe, Schweißgerät, Akkuschrauber).
- Die Kamera fährt dabei langsam um die Baustelle. Am Ende: „Fertig, Chef!“

## So siehst du es

1. Baue etwas in der Werkstatt, z. B. „Friday, baue eine Hängebrücke“.
2. Nach ein paar Sekunden öffnet sich der **Blender-Bauraum** mit der Blaupause (siehe Anleitung 126).
3. Darüber steht **🎥 Video entsteht …**. Das dauert ein paar Minuten (Hängebrücke: gut 4 Minuten).
4. Sobald dort **🎥 Bauvideo** steht: antippen, dann läuft das Video.

Das Video liegt auch im Archiv: `~/Friday-Archiv/Blender/<Datum>-<Name>/<name>-bau.mp4`.
Die `.blend`-Datei daneben enthält jetzt die ganze Animation: in Blender öffnen und die **Leertaste** drücken.

## Ausschalten

Wer kein Video will: in `server/data/einstellungen.json` `"bauvideo": false` eintragen. Das Bild kommt trotzdem.
