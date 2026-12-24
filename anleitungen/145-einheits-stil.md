# Einheits-Stil – alles aus einem Guss (v11.5.0)

Vorher sah Friday aus, als wäre sie aus vielen Designs zusammengebaut:
jeder Bereich hatte seine eigene Farbe (Welt türkis, Erschaffen violett,
Alltag blau, System gelb …), und jedes Fenster hatte eigene Knöpfe,
Reiter, Felder und einen anderen ✕-Knopf.

Jetzt gilt überall dasselbe (Kevins Wahl: „Bunte Bereichsfarben überall“):

- **Bereichsfarben wie im Werkzeug-Menü:** jedes Fenster trägt die Farbe und
  den Namen seines Menü-Bereichs – Architekt violett, Überwachung pink,
  Planung blau, Bau bernstein, Welt türkis, Handel grün, Kreativ lila,
  Zuhause himmelblau, Unterwegs gelb, Wissen gold, Kommando orange,
  System silber. „Aufgaben & Termine“ ist also im Menü UND im Fenster blau,
  „Meine Konten“ grün, die Lernecke gold. Rand, Ring, Reiter, Knöpfe und
  Felder im Fenster leuchten in dieser Farbe. Rot bleibt für Fehler und
  Gefahr, Grün für „alles gut“.
- **Kachel-Look wie im Menü:** Symbole in Fenstern und Einstellungen stehen in
  kleinen leuchtenden Glas-Kästchen in der Bereichsfarbe.
- **Gleicher Rahmen:** alle Fenster haben dieselben Ecken, denselben Rand
  und denselben runden ✕-Knopf oben rechts.
- **Drei Sorten Knöpfe:** normal (Glas mit Leuchtkante), Haupt-Knopf
  (leuchtend gefüllt, z. B. „Bauen“, „Video erstellen“) und leise (nur Kante).
- **Gleiche Reiter:** alle Reiter-Leisten (Einstellungen, Friday-System,
  Lernecke, Konten, Markt, Zentralen …) sehen gleich aus. Der aktive Reiter
  leuchtet.
- **Gleiche Felder und Schrift:** Eingabefelder, Auswahllisten und Knöpfe
  benutzen die Schrift des Designs, keine Schreibmaschinen-Schrift mehr.
- **Symbol im Fenster-Kopf** einfarbig hell mit Leuchten in der Bereichsfarbe.
- **iPhone:** Knöpfe und Reiter sind etwas größer zum Tippen, Eingabefelder
  haben 16 px Schrift (sonst zoomt Safari beim Antippen).

Crimson bleibt kantig, das ist sein Stil – aber auch dort jetzt überall gleich.

## Für später (Technik)

- Alles steht in `dashboard/einheit.css` (lädt als letzte Stil-Datei) und
  `dashboard/einheit.js` (liest die Bereiche aus `modi-daten.js` und färbt jedes
  Fenster; Fenster ohne Menü-Eintrag stehen in `NACHTRAG`).
- Neue Fenster: einfach `.sheet` mit `.sheet-box` und `.sheet-top` bauen und
  die Knöpfe `hf-btn` (`haupt` / `leise`) und Reiter `hf-tabs` / `hf-tab`
  (aktiv: `an`) benutzen – dann passen sie automatisch.
- Zum Vergleichen lässt sich der Einheits-Stil abschalten: in der
  Browser-Konsole `localStorage.setItem("friday_einheit", "aus")` und neu laden
  (zurück mit `localStorage.removeItem("friday_einheit")`).
