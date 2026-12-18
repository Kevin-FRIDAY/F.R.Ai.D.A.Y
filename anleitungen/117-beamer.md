# 117 · Beamer-Modus: Friday wirft Bilder an die Wand (ab v6.9.0)

Hast du einen Beamer, kann Friday ihn als **große Wand-Anzeige** benutzen. Du sagst zum Beispiel
„Friday, zeig mir Berlin an der Wand“, und auf der Wand erscheint ein großes Bild von Berlin mit den
wichtigsten Angaben. Genauso gehen Fridays Kopf, der Globus, dein letztes Werkstatt-Modell, eine große Uhr
oder ein Testbild.

Es klappt mit **jedem Beamer**, der am Mac als zweiter Bildschirm hängt. Du musst Marke und Modell nicht kennen.

## 1. Beamer anschließen

**Mit Kabel**
- Beamer per HDMI an den Mac stecken.
- Hat dein Mac nur USB-C-Anschlüsse (z. B. MacBook Air), brauchst du einen Adapter **USB-C → HDMI**.

**Ohne Kabel (AirPlay)**
- Geht nur, wenn dein Beamer AirPlay kann oder ein Apple TV dranhängt.
- Am Mac oben rechts das **Kontrollzentrum** öffnen → **Bildschirmsynchronisierung** → deinen Beamer oder dein Apple TV wählen → **„Als separaten Bildschirm verwenden“**.

**Wichtig:** In **Systemeinstellungen → Bildschirme** soll der Beamer ein **eigener Bildschirm** sein,
also **nicht** „Synchronisieren“. Sonst zeigt die Wand nur dasselbe wie dein Mac.

## 2. Beamer-Seite öffnen

1. In Friday das Werkzeug-Menü öffnen → **Zuhause → Beamer** (oder sag „Friday, öffne den Beamer“).
2. Auf **„📽 Beamer-Seite öffnen“** tippen.
   - In Chrome fragt der Browser einmal, ob Friday deine Bildschirme sehen darf. Sagst du ja, geht die Seite direkt auf dem Beamer auf.
   - In Safari geht ein neues Fenster auf dem Mac auf. **Zieh es auf den Beamer** und drück **F** (oder klick hinein) für Vollbild.
3. Oben im Fenster steht dann grün **„Beamer-Seite verbunden“**.

Die Seite heißt `/beamer.html`. Du kannst sie auch von Hand öffnen. Du musst in diesem Browser bei Friday angemeldet sein.

## 3. Per Sprache

| Du sagst | Was an der Wand passiert |
|---|---|
| „Friday, zeig mir Berlin an der Wand“ | Großes Bild von Berlin mit Steckbrief |
| „Wirf Japan auf den Beamer“ / „Projiziere Paris“ | genauso für Länder und Orte |
| „Zeig den Globus an der Wand“ | Drehende Erde |
| „Zeig das Modell an der Wand“ | Dein letztes Werkstatt-Modell als Hologramm |
| „Zeig dich an der Wand“ | Fridays Kopf, der beim Sprechen mitredet |
| „Kern an die Wand“ / „Uhr an die Wand“ | Leuchtender Kern / große Uhr |
| „Beamer Testbild“ | Testbild zum Ausrichten |
| „Beamer aus“ / „Wand schwarz“ | Bild wird schwarz |
| „Beamer kalibrieren“ | Ecken-Editor geht an |
| „Beamer drehen“ / „Beamer spiegeln“ | Bild um 180° drehen / spiegeln |
| „Öffne den Beamer“ | Beamer-Fenster in Friday |

Wichtig: Es muss **Wand, Leinwand, Beamer, Projektor** oder **projizieren** im Satz vorkommen.
„Zeig mir Berlin“ allein öffnet weiter das normale Länder- bzw. Steckbrief-Fenster.

Alles geht auch mit den Knöpfen im Beamer-Fenster, inklusive Eingabefeld „Ort an die Wand“.

## 4. Bild anpassen

Steht der Beamer schräg, ist das Bild oft verzerrt (oben breiter als unten). Das kannst du in Friday ausgleichen:

- **Ecken anpassen:** Auf der Wand erscheinen vier Griffe. Zieh sie mit der Maus genau auf die Ecken deiner Wand
  oder Leinwand. Feiner geht's mit den Tasten **1–4** (Ecke wählen) und den **Pfeiltasten** (Umschalt = größere Schritte).
  **Enter** speichert, **R** setzt zurück, **Esc** beendet. Auf der Beamer-Seite schaltet **K** den Editor an und aus.
- **Drehen 180°:** für Beamer, die kopfüber an der Decke hängen.
- **Spiegeln:** für Leinwände, die von hinten beleuchtet werden (Rückprojektion).
- **Helligkeit** (30–150 %) und **Größe** (50–100 %) per Regler.
- **Zurücksetzen** stellt alles auf Anfang.

Die Einstellungen merkt sich Friday dauerhaft (`server/data/beamer.json`), auch nach Neustart und Update.

## Grenzen

- Friday kann den Beamer **nicht ein- oder ausschalten** und nicht den Eingang wechseln. Das machst du am Gerät
  oder mit seiner Fernbedienung. „Beamer aus“ macht nur das Bild schwarz.
- Ein normaler Beamer macht **kein echtes Hologramm**. Er wirft ein Bild auf eine Fläche.
  Ein LED-Hologramm-Lüfter oder ein Spiegel-Aufbau (Pepper's Ghost) könnte später als eigener Ausgang dazukommen,
  sobald ein konkretes Gerät da ist.
- Orte und Länder brauchen Internet (Wikipedia, Länderdaten). Ohne Internet zeigt die Wand einen Hinweis statt Bild.
- Die Ecken-Anpassung gleicht Schrägstand aus, aber kein echtes Projection Mapping auf Möbel oder Hausfassaden.

## Herkunft

Die Idee stammt aus dem Beitrag **immersive-projection** im Beiträge-Repo (friday-beitraege,
Zweig `feature/immersive-projection-webgl`, MIT-Lizenz), vor allem aus `PROJEKTOR-HOLOGRAMM-HARDWARE.md`.
Für Friday wurde der Beamer-Teil neu gebaut und an Fridays Sprache, Werkstatt und Kopf angeschlossen.
