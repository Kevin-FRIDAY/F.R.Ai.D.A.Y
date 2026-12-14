# Werkstatt: richtige Modelle statt Eis (v6.7.0)

**Was ist neu?**

- **Modellsuche prüft genauer.** „ICE 4“ brachte vorher ein Eis („Ice Cream“), weil schon ein halbes Wort gereicht hat. Jetzt müssen alle Zahlen (4, 747, 400 …) im Modellnamen stehen und das Modell muss zur Art passen (Zug, Flugzeug, Auto …). Essen, Figuren, Tiere und Spielzeug werden bei Fahrzeugen nie genommen. Das alte Eis-Modell bleibt in deinem Ordner, wird aber nicht mehr gezeigt.
- **Echte Typen mit echten Maßen.** Findet Friday kein gutes echtes 3D-Modell, baut sie den Typ selbst – ohne Claude, sofort:
  - Flugzeuge: Boeing 747 (-400, -8), 777, 787, 767, 757, 737, Airbus A380, A350, A340, A330, A321, A320. Der Jumbo hat jetzt den Buckel, vier Triebwerke und 70,6 m Länge.
  - Züge: ICE 4, ICE 3, ICE 1. Gezeigt wird der vordere Teil, die echte Zuglänge steht in der Infokarte.
- **Autos immer mit Rädern.** Vergisst ein Entwurf die Räder, setzt Friday sie selbst. Echte 3D-Modelle, die ohne Räder kommen, werden übersprungen.
- **Wohnung ist eine Wohnung.** „Bau mir eine Wohnung“ zeigt jetzt eine Etagenwohnung in einem Mehrfamilienhaus: kein Dach, keine Solaranlage, keine Wärmepumpe im Garten. Das Haus drumherum (Treppenhaus mit Wohnungstür, Nachbarwohnung, Geschoss darunter) ist nur in Glas angedeutet. Kosten = Innenausbau.
- **„OpenStreetMap hat nichts gefunden“ – behoben.** Nach „Starte Überwachung“ hat Friday 15 Minuten lang fast jeden Satz als Ortsnamen gesucht. Befehle wie „bau mir …“, „näher ran“ oder Fragen sind jetzt kein Ort mehr. Hakt OpenStreetMap kurz, fragt Friday ein zweites Mal nach und nimmt sonst Photon (gleiche Kartendaten). Ist der Kartendienst wirklich weg, sagt Friday das ehrlich, statt dich die Stadt wiederholen zu lassen.

**Sag zum Beispiel:**

- „Friday, bau mir eine Boeing 747-400“
- „Friday, bau mir einen ICE 4“
- „Friday, bau mir eine Wohnung mit 90 Quadratmetern“
