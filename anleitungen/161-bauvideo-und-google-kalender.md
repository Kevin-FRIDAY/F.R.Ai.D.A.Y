# Bauvideo per Sprache und Google-Kalender (v13.4.0)

## Das Bauvideo vom fertigen Bau

Wenn die Werkstatt etwas fertig gebaut hat, rendert Blender am Mac ein kurzes Video (etwa 22 Sekunden), in dem der Bau
Schritt für Schritt entsteht. Neu:

- **„Zeig mir das Bauvideo“**, **„Spiel das Blender-Video ab“** oder **„Zeig mir das Video vom Bau“** öffnet die Werkstatt
  und spielt das Video ab.
- Rendert Blender noch, sagt Friday das. Gibt es noch keins, sagt sie das auch ehrlich.
- Ist das Video fertig, bekommst du eine Nachricht, und es landet zusätzlich in **~/Friday-Video/Fertig**
  (Name: „Bauvideo &lt;Bau&gt; &lt;Datum&gt;.mp4“). Du findest es also auch im Schnitt-Studio unter „Alle Videos“.
- Bei einem Bau auf der Karte (Brücke an deinem Google-Maps-Punkt) macht **„Mach ein Zeitraffer-Video vom Bau“** wie bisher
  den Zeitraffer aus der 3D-Karte.

## Google-Kalender einschalten (machst du selbst)

Friday liest deinen Kalender über den Mac. Damit auch deine Google-Termine dabei sind, brauchst du **keinen Schlüssel**,
nur das Google-Konto in macOS:

1. Öffne am Mac die **Systemeinstellungen**.
2. Klicke links auf **Internetaccounts**.
3. Klicke auf **Account hinzufügen** und dann auf **Google**.
4. Melde dich im Fenster mit deinem Google-Konto an und erlaube den Zugriff.
5. Schalte bei dem Konto **Kalender** an (Mail und Kontakte kannst du aus lassen).
6. Öffne die **Kalender-App** einmal, damit die Google-Termine laden.
7. Tippe in Friday unter **Verbindungen → Kalender** auf **„Zugriff testen“** oder **„🟢 Google-Kalender“**.

Danach kannst du fragen: **„Ist mein Google-Kalender verbunden?“** Friday nennt dann die Google-Kalender, die sie sieht.
Bei „Was habe ich heute für Termine?“ sind die Google-Termine automatisch dabei.

Sagt Friday „ich kann nicht erkennen, welches Konto dahinter steckt“: In **Systemeinstellungen → Datenschutz & Sicherheit →
Kalender** bei Friday (bzw. node/Terminal) **vollen Zugriff** erlauben.
