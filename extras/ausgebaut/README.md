# Ausgebaut

Jede entfernte Funktion bekommt hier einen eigenen Ordner:

```
ausgebaut/
  <name>/
    NOTIZ.md      ← was, wann, warum, wie zurückholen
    dateien/      ← die entfernten Dateien (gleiche Ordner wie in Friday)
```

Vorlage für die Notiz: [VORLAGE.md](VORLAGE.md)

## Hier abgelegt

| Ordner | Was | Entfernt in |
|---|---|---|
| [osiris](osiris/NOTIZ.md) | Osiris-Lagekarte (externer Link) | v5.9.0 (12.12.2026) |
| [lagezentrum-kaesten](lagezentrum-kaesten/NOTIZ.md) | Lagezentrum: Markt, Wetter, System-Status, Mission Control, Umlaufbahn-Ellipsen | v9.5.0 (22.12.2026) |
| [welt-zentrale-reiter](welt-zentrale-reiter/NOTIZ.md) | Reiter-Leiste Welt-Zentrale, Überwachungs-Zentrale, Geo-Karte, Kontrollzentrum, Dossier-Reiter | v5.9.0 (12.12.2026) |
| [gebiets-wache](gebiets-wache/NOTIZ.md) | Gebiets-Wache (Gebiete beobachten, Alarm) | v5.9.0 (12.12.2026) |
| [welt-kacheln](welt-kacheln/NOTIZ.md) | Menü-Kacheln Welt-Runde, Satelliten & ISS, Schiffe, Flugzeuge (laufen jetzt per Sprache im Weltgeschehen) | v6.1.0 (13.12.2026) |
| [bau-kacheln](bau-kacheln/NOTIZ.md) | Menü-Kacheln Auto-Studio, Sportwagen bauen, Flugzeug bauen, Zerlege-Labor, 3D-Engine (CAD) (laufen jetzt per Sprache in der Werkstatt-Zentrale) | v6.2.0 (13.12.2026) |
| [traden-preisalarme-ki](traden-preisalarme-ki/NOTIZ.md) | Traden-Reiter Preis-Alarme und KI-Analyse | v6.6.0 (13.12.2026) |
| [werkzeug-kacheln](werkzeug-kacheln/NOTIZ.md) | Einzelne Werkzeug-Kacheln (95 → 29): pro Thema eine Kachel, Kamera = eine Kachel, Rest als Sammel-Fächer | v7.1.0 (19.12.2026) |
| [modi](modi/NOTIZ.md) | Modi: Modus-Fenster, Knopf „Modus wählen“, Seitenleisten-Eintrag „Modi“, Modus-Kacheln im Werkzeug-Menü (Menü-Anordnung bleibt) | v9.7.0 (22.12.2026) |

## Schon früher entfernt (vor diesem Ordner)

Diese Funktionen sind vor dem Ordner rausgeflogen. Ihr Code steckt noch in der GitHub-Geschichte und lässt sich zurückholen:

| Funktion | Entfernt in | Warum | Code-Stand vor dem Entfernen |
|---|---|---|---|
| Eve (Test-Zwilling von Friday) | v5.4.0 (09.12.2026) | Kevins Wunsch | [ansehen](https://github.com/kevin-friday/f.r.ai.d.a.y/tree/59db214~1) |
| Spielgeld-Depot im Traden | v5.8.0 (12.12.2026) | Kevin handelt nur noch echt über den Revolut-X-Bot | [ansehen](https://github.com/kevin-friday/f.r.ai.d.a.y/tree/2021c91~1) |
| Werkzeugkasten-Fenster | v1.165.0 | Werkzeuge bleiben per Sprache erreichbar | [ansehen](https://github.com/kevin-friday/f.r.ai.d.a.y/tree/4c69bb5~1) |
| ElevenLabs-Stimme | v1.123.0 | ersetzt durch Apple-Stimmen | [ansehen](https://github.com/kevin-friday/f.r.ai.d.a.y/tree/200c0f0~1) |

Zurückholen: Claude sagen „hol Eve aus den Extras zurück“. Claude nimmt die Dateien aus dem alten Stand und baut sie wieder ein.
