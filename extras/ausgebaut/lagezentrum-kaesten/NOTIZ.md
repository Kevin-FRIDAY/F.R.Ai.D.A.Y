# Lagezentrum-Kästen (Design Command Center)

- **Was war das?** Im Lagezentrum (Design „Command Center“) vier Kästen um die Erde: Markt-Überblick und Wetter rechts, System-Status (CPU/RAM/Speicher) und Mission Control (Aufgaben) unten. Dazu zwei orange/blaue Umlaufbahn-Ellipsen um die Erde.
- **Entfernt am / in Version:** 22.12.2026, v9.5.0
- **Warum?** Kevin: „Lagezentrum Markt-Übersicht, Mission Control, System-Status und Wetter rausnehmen“ und „bei Globus sind 2 blaue Ellipsen, nimm die raus“.
- **Dateien:** keine eigenen Dateien – die Teile steckten in `dashboard/command-lage.js` und `dashboard/command.css`. `rueckbau.patch` enthält alle v9.5.0-Änderungen an diesen beiden Dateien; die Minus-Zeilen sind das Entfernte.
- **Hing zusammen mit:** Endpunkte `/api/marktplus/uebersicht/*`, `/api/system/live`, `/api/tasks` (die bleiben, sie werden woanders gebraucht). Klick-Infos in `dashboard/command-info.js` (`#ccl-markt`, `#ccl-wetter`, `#ccl-sys`, `#ccl-auf`) laufen ins Leere, schaden aber nicht.

## Zurückholen

1. Die Minus-Zeilen aus `rueckbau.patch` wieder einsetzen (ein `git apply -R` würde auch die übrigen v9.5.0-Verbesserungen zurückdrehen).
2. Neue Version, testen, PR.
