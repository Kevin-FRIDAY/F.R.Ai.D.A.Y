# Einheits-Stil – alles aus einem Guss (v11.5.0)

Vorher sah Friday aus, als wäre sie aus vielen Designs zusammengebaut:
jeder Bereich hatte seine eigene Farbe (Welt türkis, Erschaffen violett,
Alltag blau, System gelb …), und jedes Fenster hatte eigene Knöpfe,
Reiter, Felder und einen anderen ✕-Knopf.

Jetzt gilt überall dasselbe:

- **Eine Farbe:** Fenster, Werkzeug-Menü und Einstellungen leuchten in der
  Akzentfarbe des gewählten Designs (Neon-Orange, Royal Purple, Platinum,
  Crimson …). Rot bleibt für Fehler und Gefahr, Grün für „alles gut“.
- **Gleicher Rahmen:** alle Fenster haben dieselben Ecken, denselben Rand
  und denselben runden ✕-Knopf oben rechts.
- **Drei Sorten Knöpfe:** normal (Glas mit Leuchtkante), Haupt-Knopf
  (leuchtend gefüllt, z. B. „Bauen“, „Video erstellen“) und leise (nur Kante).
- **Gleiche Reiter:** alle Reiter-Leisten (Einstellungen, Friday-System,
  Lernecke, Konten, Markt, Zentralen …) sehen gleich aus. Der aktive Reiter
  leuchtet.
- **Gleiche Felder und Schrift:** Eingabefelder, Auswahllisten und Knöpfe
  benutzen die Schrift des Designs, keine Schreibmaschinen-Schrift mehr.
- **Symbole einfarbig:** in den Fenster-Köpfen und in der Einstellungs-Liste
  sind die Symbole jetzt einfarbig statt bunt.
- **iPhone:** Knöpfe und Reiter sind etwas größer zum Tippen, Eingabefelder
  haben 16 px Schrift (sonst zoomt Safari beim Antippen).

Crimson bleibt kantig, das ist sein Stil – aber auch dort jetzt überall gleich.

## Für später (Technik)

- Alles steht in `dashboard/einheit.css`, die als letzte Stil-Datei lädt.
- Neue Fenster: einfach `.sheet` mit `.sheet-box` und `.sheet-top` bauen und
  die Knöpfe `hf-btn` (`haupt` / `leise`) und Reiter `hf-tabs` / `hf-tab`
  (aktiv: `an`) benutzen – dann passen sie automatisch.
- Zum Vergleichen lässt sich der Einheits-Stil abschalten: in der
  Browser-Konsole `localStorage.setItem("friday_einheit", "aus")` und neu laden
  (zurück mit `localStorage.removeItem("friday_einheit")`).
