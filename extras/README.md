# Extras – Ablage für Ausgebautes und Ideen

Hier liegt alles, was **nicht (mehr) in Friday drin ist**, aber nicht verloren gehen soll.

| Ordner | Was liegt dort? |
|---|---|
| [`ausgebaut/`](ausgebaut/) | Funktionen, die aus Friday entfernt wurden. Mit Notiz: was, wann, warum und wie man sie zurückholt. |
| [`ideen/`](ideen/) | Deine Wünsche und Ideen, die noch nicht eingebaut sind. |

## Wichtig zu wissen

- **Friday benutzt diesen Ordner nicht.** Der Server lädt nur `server/src` und `dashboard`. Was hier liegt, läuft nicht mit und macht Friday nicht langsamer.
- **Update und Sicherung stören nicht.** Der Ordner kommt beim Update einfach mit auf den Mac (er ist klein) und ist in der Sicherung dabei.
- Nicht verwechseln mit `extras-installieren.sh` im Hauptordner: das installiert nur die Profi-Werkzeuge (Whisper, Kronos) und hat mit diesem Ordner nichts zu tun.

## So wird etwas ausgebaut

1. Claude kopiert die Dateien der Funktion nach `ausgebaut/<name>/dateien/` (gleiche Ordner wie vorher, z. B. `server/src/...`).
2. Daneben kommt eine `NOTIZ.md` nach der [Vorlage](ausgebaut/VORLAGE.md).
3. Erst dann wird die Funktion aus Friday entfernt.

## So kommt eine Idee dazu

Sag Friday-Claude einfach „pack das in die Ideen“. Es entsteht eine Datei in `ideen/` nach der [Vorlage](ideen/VORLAGE.md). Wird die Idee später gebaut, wandert sie nach `ideen/umgesetzt/` oder wird gelöscht.
