# 102 · Ein Globus für alles (ab v4.2.0)

Seit **v4.2.0** gibt es nur noch **einen Globus** – das Weltgeschehen. Alles, was mit
Welt, Karte, Überwachung, ISS und Wetter zu tun hat, läuft in diesem einen Globus.
Es gibt keine getrennten Ansichten mehr, die einander wegdrücken.

## Was welcher Befehl macht

| Befehl | Was passiert |
| --- | --- |
| „Zeig mir, was in der Welt passiert" | Globus öffnet sich, die schwebende Welt-Runde fliegt von Brennpunkt zu Brennpunkt (Schlagzeilen, Bilder, Videos). |
| „Starte die Überwachung" | Derselbe Globus öffnet sich, die Überwachungs-Zentrale liegt als **Schwebefenster über dem Globus**. Der Globus bleibt sichtbar. |
| „Zeig mir die ISS" | Derselbe Globus fliegt zur aktuellen ISS-Position und blendet eine **ISS-Karte** ein: Höhe, Tempo, Position (Quelle: wheretheiss.at). Die ISS-Markierung auf der Karte leuchtet auf. |
| „Wie ist das Wetter in Dubai?" | Derselbe Globus fliegt nach Dubai und blendet eine **Wetter-Karte** ein: aktuelle Temperatur, Wind und 3-Tage-Vorausschau (Quelle: open-meteo.com). Friday sagt das Ergebnis zusätzlich. |

Die Überwachung, ISS- und Wetter-Karten nutzen alle dieselbe schwebende Karten-Optik
wie die Welt-Runde – eine Szene, die über den Globus gelegt wird.

## Steuerung

- **Esc** oder **✕** beendet die Runde/die Karte.
- **Pfeiltasten** blättern, **Leertaste** pausiert (bei der Welt-Runde).
- Startet eine Welt-Runde, weicht das Überwachungs-Fenster zurück, damit die Karten
  frei über dem Globus schweben.

## Technische Hinweise

- Neu: Aktion `wetter_ort:<Ort>|<Breite>|<Länge>` vom Server (Offline-Schnellbefehl
  und Claude-Werkzeugschleife), damit der Globus zum Ort fliegen kann.
- Der Globus bleibt beim Öffnen der Überwachung offen (`weltzentrale.js` schaltet
  ihn nicht mehr ab; `ueberwachung-fenster.js` öffnet ihn mit).
- Service-Worker-Cache: `friday-v280` (vorher `friday-v279`). Zusätzlich wird
  `lage-immersiv.js` jetzt im Vorcache gehalten – war vorher versehentlich nicht
  in der Cache-Liste, weshalb Handys teils eine alte Fassung zeigten.

## Wenn etwas alt aussieht

1. Friday-Update ausführen (System-Zentrale → Update, muss **4.2.0** zeigen).
2. Browser/App einmal komplett schließen und neu öffnen, damit der neue
   Service-Worker `friday-v280` lädt.
3. Auf dem iPhone nötigenfalls: PWA entfernen und neu hinzufügen oder Safari-
   Website-Daten löschen.
