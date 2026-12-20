# Blender-Bauraum: Friday baut alles mit Blender – mit Blaupause und jedem Schritt (v7.10.0)

Alles, was Friday in der Werkstatt baut, baut **Blender** auf dem Mac nach – und du siehst dabei zu:

1. **Blaupause** – ein technisches Blatt wie vom Ingenieur:
   Seitenansicht, Vorderansicht, Draufsicht und Schrägbild mit weißen Kanten auf Blau,
   **Maße** (Länge, Breite, Höhe), **Stückliste** (Bauabschnitte, Teile, Material),
   **technische Daten** und ein **Schriftfeld** (Titel, Maßstab, Datum, „Gezeichnet: Friday“).
2. **Jeder Bauschritt** – ein Bild pro Bauabschnitt. Was neu dazukommt, ist **orange umrandet**.
3. **Fertiges Bild** – fotorealistisch.
4. **Bauvideo** – beginnt jetzt mit der Blaupause, dann Kran, Funken, Untertitel (Anleitung 125).

## So siehst du es

- Bau etwas, z. B. „Friday, bau mir eine Hängebrücke“, „bau mir einen BMW M4“ oder „bau mir ein Einfamilienhaus“.
- Sobald die Blaupause fertig ist, öffnet sich der **Blender-Bauraum** von selbst. Friday sagt: „Die Blaupause steht, Chef.“
- Unten ist eine **Leiste**: 📐 Blaupause, 🔧 1, 🔧 2 … ✅ Fertig, später 🎥 Bauvideo. Antippen = groß.
  Solange du nichts antippst, springt die Ansicht immer zum neuesten Bild.
- ✕ schließt den Bauraum. Der Knopf **🎬 Blender** unten rechts öffnet ihn wieder.

## Was jetzt alles mit Blender gebaut wird

- Alles mit Bauteilen: Claude-Entwürfe, Vorlagen (Flugzeuge, Züge, Autos …), Brücken, Turbinen, Häuser und Wohnungen.
- **Echte 3D-Modelle** aus deiner Bibliothek (`~/Friday-Modelle`) und von Sketchfab: Blender lädt das Modell,
  bringt es auf die echte Länge und baut es von unten nach oben in 6 Schritten auf.
- **Auto-Studio**: mit echtem Modell, sonst Fridays Auto-Vorlage in den echten Maßen des Autos.
  (Die Modellreihe mit mehreren Autos nebeneinander baut Blender nicht.)

## Wo liegt alles?

`~/Friday-Archiv/Blender/<Datum>-<Name>/`:
`<name>-blaupause.jpg`, `schritte/schritt-01.jpg …`, `<name>.jpg`, `<name>.glb`, `<name>.blend`
(die Blaupause ist darin eine zweite Szene „Blaupause“) und später `<name>-bau.mp4`.

## Dauer

Am Mac mit Eevee: Blaupause und jeder Schritt ein paar Sekunden. Bei sehr großen Bauten (bis 3000 Teile)
fasst Friday höchstens 16 Schritte zusammen. Ausschalten wie bisher mit `"blender": false` in `server/data/einstellungen.json`.
