# Freie Fläche suchen und Windrad auslegen (v13.0.0)

Zweiter Teil aus deinem Windpark-Video. Friday baut eine Offshore-Anlage der 15-MW-Klasse Stück für Stück auf, sagt jedes Maß an und prüft, ob sie hält.

## Windpark: Friday sucht den Platz selbst
„Friday, bau mir in Deutschland einen Windpark“ (auch mit „… mit 1.500 Megawatt“ oder „… mit 100 Anlagen“):
- Friday teilt die deutsche Nordsee in rund 2.700 Felder (je etwa 3 × 3 km) und prüft jedes: bestehende Windparks und Anlagen, Schifffahrtswege, Schutzgebiete und Seekabel (alles live aus OpenStreetMap), Wassertiefe (freie Tiefendaten, 20–60 m für Monopiles) und Wind (Windjahr 2024 an 12 Stützpunkten).
- Dann vergleicht sie alle freien, kompakten Rechtecke, die groß genug sind, und nimmt das mit dem günstigsten Strompreis (Wind gegen Tiefe und Kabelweg zum Netzanschluss).
- Auf dem Globus siehst du den Scan: weiß = Windpark, blau = Schifffahrt, lila = Schutzgebiet, gelb = Kabel, rot = zu flach/tief, grün = frei.
- Sagst du eine Fläche aus dem Flächenentwicklungsplan (z. B. „N 10 1“), plant Friday genau dort.

Ist OpenStreetMap gerade nicht erreichbar, nimmt Friday die bekannten Parks und vereinfachte Seekarten-Werte und schreibt das unten in die Karte.

## Einzelnes Windrad: So sagst du es
- „Friday, bau mir mal so ein einzelnes Windrad.“
- „Zeig mir, wie ein Windrad gebaut wird.“

Hast du vorher einen Windpark planen lassen, legt Friday das Windrad genau für diesen Standort aus: Wassertiefe, Windjahr (daraus der 50-Jahres-Sturm) und Wellen (Meeres-Wetterdienst, Wellenjahr 2024; daraus die 50-Jahres-Welle).

## Was Friday durchrechnet (rund 770 Varianten)
- **Pfahl**: Durchmesser 7–11,5 m × Wandstärken. Welle (Morison-Formel), Rotorschub und Sturm; geprüft werden Spannung, Beulen, Einbindetiefe und die Eigenfrequenz der ganzen Anlage (muss zwischen Rotor- und Blattfrequenz liegen). Genommen wird der leichteste Pfahl, der alles schafft.
- **Turm**: Wandstärke je Teil aus dem Biegemoment. Flansche mit M64/M72/M80, als L- oder T-Flansch, Anzahl aus der Kraft je Schraube und dem Platz.
- **Generator**: Drehmoment aus 15 MW und Drehzahl, Durchmesser × Länge, leichteste Bauform bis 11 m; die Magnete ergeben sich aus der Polteilung.
- **Blätter**: Holm aus Glasfaser oder Carbon, so dick, dass die Blattspitze im Sturm nicht an den Turm kommt.
- **Bolzen an der Blattwurzel**: Eigengewicht und Wind wechseln bei jeder Umdrehung. Erst die Standard-Bolzen, dann die leichteste Lösung, die 25 Jahre hält (Wöhlerlinie).
- **Gehäuse**: GFK-Verkleidung der Gondel, Rippenabstand × Laminatdicke gegen den Sturmdruck.

## Was du siehst
1. **Fundament**: der gewählte Pfahl rammt sich in den Meeresboden, der Boden ist im Schnitt mit seinen Schichten zu sehen.
2. **Turm**: 4 Teile setzen sich auf. An jedem Flansch steht, wie viele Schrauben ihn halten.
3. **Generator**: Direktantrieb ohne Getriebe. Innen Kupferwicklungen, außen drehen sich die Magnete.
4. **Blätter**: 3 Blätter, je 115,5 m lang. Der Rotor dreht an.
5. **Sturm**: 50-Jahres-Sturm vom Standort. Der Turm färbt sich nach Spannung von blau bis rot und zeigt die Auslastung.
6. **Dauertest**: 25 Jahre Betrieb. Reißen die Standard-Bolzen vorher, werden sie rot und die Karte zeigt, nach wie vielen Jahren.
7. **Verstärkt**: die gewählte Lösung (z. B. zweite Bolzenreihe) wird grün.
8. **Park**: Die Kamera fährt zurück zu allen Anlagen und zeigt, wie viele Haushalte sie versorgen.

Die Bilder laufen mit der Ansage mit. Mit Maus oder Finger kannst du die Anlage drehen, mit dem Mausrad zoomen. ✕ schließt das Fenster.
