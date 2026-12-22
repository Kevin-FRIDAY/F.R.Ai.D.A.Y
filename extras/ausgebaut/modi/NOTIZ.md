# Modi (Modus-Fenster, Modus-Knopf, Modus-Kacheln)

- **Was war das?** Seit v2.8.0 gab es „Modi“ als oberste Ebene: ein eigenes Fenster mit 13 Modus-Kacheln (Architekt, Überwachung, Planung, Bau, Welt, Handel, Kreativ, Zuhause, Unterwegs, Wissen, Kommando, System, Gesundheit), den Knopf „Modus wählen“ oben in der Kopfleiste, den Eintrag „Modi“ in der Seitenleiste und auf der iPhone-Leiste, die Modus-Kacheln oben im Werkzeug-Menü und kleine „Modus ›“-Knöpfe an jedem Menü-Bereich. Ein aktiver Modus wurde in `friday_modus` gemerkt.
- **Entfernt am / in Version:** 22.12.2026, v9.7.0
- **Warum?** Kevin: „Die Modi kannst du raus nehmen, aber die Anordnung der einzelnen Sachen kannst du so lassen.“
- **Was bleibt:** Das Werkzeug-Menü ist weiter genau so geordnet (gleiche Bereiche, gleiche Kacheln, gleiche Sammel-Fächer). Die Einteilung steht weiter in `dashboard/modi-daten.js`, die Sammel-Fächer zeigt weiter `dashboard/modi.js`. Sprachbefehle wie „Friday, Architekt-Modus“ antworten weiter (server/src/modi.js), öffnen aber kein Modus-Fenster mehr.
- **Dateien:** `dateien/dashboard/modi.js` = alte Fassung mit Modus-Fenster, Kopfleisten-Knopf und Menü-Kacheln.
- **Hing zusammen mit:** Seitenleisten-Eintrag `<button class="nav-item" data-nav="modi">` in `dashboard/index.html`, iPhone-Leiste (CSS in `style.css` „v2.8.0 Modi“), `command.js` (Seitenleiste fügt Lagezentrum/Überwachung/Markt/Werkstatt vor „Modi“ ein), Anleitung 90-modi.md.

## Zurückholen

1. `dateien/dashboard/modi.js` nach `dashboard/modi.js` kopieren (ersetzt die schlanke Fassung).
2. In `dashboard/index.html` den Seitenleisten-Eintrag `data-nav="modi"` wieder hinter „Home“ einfügen.
3. Neue Version, testen, PR.
