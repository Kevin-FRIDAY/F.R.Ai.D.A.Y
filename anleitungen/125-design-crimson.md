# Design 07 „Crimson“ – Schwarz und Rot (ab 7.7.0)

Ein komplett neues Design, das bewusst **nicht** wie die anderen aussieht:

| Bisher (Neon-Orange, Royal, Platinum, Kommando) | Neu: Crimson |
|---|---|
| Glas-Optik mit Weichzeichner | mattschwarze Platten, kein Glas |
| runde Ecken | scharfe, abgeschrägte Ecken |
| viel Leuchten | Leuchten nur an Kanten, sonst ruhig |
| jede Funktion eigene Farbe | nur eine Farbe: Signalrot (Text weiß) |
| aktiver Knopf leicht hervorgehoben | aktiver Knopf ganz rot mit schwarzer Schrift |

## Neuer Aufbau der Startseite

**Am Mac** ist alles anders angeordnet als bei den anderen Designs:

```
┌ Logo │ Werkzeuge │ Home · Modi · Wissen · System · Einstellungen · Archiv │ ROTER UHR-BLOCK ┐
│                                                         │ Status-Chips           │
│   FRIDAY GROSS LINKS        GUTEN ABEND,                │ 01 System Status       │
│   im Zielrahmen             KEVIN.                      │ 02 Aktive Prozesse     │
│                             [ Eingabe ]                 │ 03 Heute               │
│                                                         │ 04 Sicherung           │
│                                                         │ 05 Diagnose            │
└ Dock: Kalender · Aufgaben · Dateien · Websuche │ Dienste │ Profil ─────────────────┘
```

- **Keine Seitenleiste mehr:** die Navigation steht oben als Leiste. Bei schmalen Fenstern nur als Symbole.
- **Keine Kartenspalte:** rechts steht eine nummerierte Datenspalte mit Linien statt Kästen.
- **Unten ein Dock** mit Schnellzugriff, Diensten (Amazon, Netflix, YouTube, Apps) und Profil.

**Am iPhone:** roter Uhr-Block oben, großer Kopf, Begrüßung linksbündig, Status-Chips als wischbare Leiste, Schnellzugriff als wischbare Reihe, darunter die Datenzeilen.

## Außerdem
- **Hintergrund:** Carbon-Struktur, roter Horizont unten, feiner Lichtstreifen hinter Friday.
- **Friday in der Mitte** steht in einem **Zielrahmen** mit Fadenkreuz-Strichen.
- **Titel** mit rotem Balken statt Raute, eckige Schrift (Chakra Petch / Saira).
- **Statuszeile unten am Mac:** Live, Uhrzeit, Mac, Energie, Version (nur echte Werte aus der Kopfleiste).
- **iPhone:** schwarze Navi-Leiste unten mit roter Linie, roter Werkzeug-Knopf.
- **Werkzeug-Menü und Modi:** alle Farben werden rot, damit alles aus einem Guss ist.

## Umstellen

Beim ersten Start nach dem Update stellt Friday **einmal** auf Crimson um.
Zurück geht es jederzeit: **Einstellungen → Aussehen → Design** und ein anderes Design antippen, dann **✓ Speichern**.

Tipp: Unter **Akzentfarbe** kannst du Crimson auch mit einer anderen Farbe verwenden – der Aufbau (scharfe Kanten, Mattschwarz) bleibt.
