# Windpark-Planer (v12.10.0)

Sag: **„Friday, bau mir in Deutschland einen Windpark.“** (auch „plane einen Offshore-Windpark in der Nordsee“, „bau mir einen Windpark auf N-9.4“)

Friday plant dann einen echten Offshore-Windpark und zeigt jeden Schritt, während sie davon erzählt:

1. **Bestand:** wie viele Windräder es in Deutschland schon gibt (an Land und auf See, wenn möglich gerade aus OpenStreetMap gezählt). Deutschland leuchtet auf dem Globus.
2. **Freie Fläche:** der Globus fliegt in die Nordsee. Alle Flächen aus dem Flächenentwicklungsplan sind umrandet (orange = frei, grau = schon vergeben), weiße Punkte sind Windparks in Betrieb. Die freie Fläche N-10.1 leuchtet.
3. **Vermessung:** Nahansicht schräg von oben, mit echtem Meeresboden aus Tiefendaten. Das Vermessungsschiff fährt seine Linien ab. Der Linienabstand ergibt sich aus der Wassertiefe (Fächerlot).
4. **Bohrungen:** Bohrpunkte erscheinen, rechts das Bodenprofil bis 80 m (Sand, Ton, Geschiebemergel) mit Wassertiefe.
5. **Aufstellung:** Friday rechnet fast 12.000 Aufstellungen durch (Drehung, Abstände, Versatz) und bewertet die besten mit einem ganzen Windjahr und dem Windschatten der Anlagen (Jensen-Modell). Danach stehen die Windräder mit drehenden Rotoren, die Kabel laufen zum Umspannwerk (gelb).
6. **Kosten:** Anlagen, Fundamente, Installation, Planung, Umspannwerk, Kabel, Preis pro Anlage und der Strompreis in Cent pro Kilowattstunde, mit Rechenweg.
7. **Strom:** Terawattstunden im Jahr, Haushalte, Auslastung.

Schließen: ✕ unten rechts, Globus zu oder ein anderer Globus-Befehl.

## Rechenweg und Quellen

- Anlage der 15-MW-Klasse: Rotor 236 m, Nabe 150 m.
- Wind: Open-Meteo (ERA5), ganzes Jahr 2024 in 100 m, hochgerechnet auf 150 m. Ohne Netz: Weibull-Verteilung der Deutschen Bucht.
- Wassertiefe: freie Tiefendaten (GEBCO/ETOPO über AWS Terrain Tiles).
- Flächen: Flächenentwicklungsplan 2023 des BSH, Umrisse vereinfacht.
- Kosten: Richtwerte deutscher Offshore-Projekte 2024/25. Strompreis = (Investition × Annuität 6 % über 25 Jahre + Betrieb 75 €/kW im Jahr) ÷ Jahresertrag nach Windschatten und 12 % Verlusten.
