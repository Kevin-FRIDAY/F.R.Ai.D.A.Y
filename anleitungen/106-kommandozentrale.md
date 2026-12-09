# Design „Kommandozentrale“ (v5.5.0, überarbeitet in v5.6.0)

Nach Kevins Vorlagebild und seiner Rückmeldung.

- **Mitte:** Fridays Kopf wie gewohnt, dahinter eine kräftig leuchtende Nacht-Skyline.
- **Mac System:** Die Ringe für CPU, RAM und SSD zeigen per Farbe, wie voll es ist:
  bis 30 % **grün**, 30–70 % **orange**, ab 70 % **rot**. Daneben das Netzwerk-Tempo ↑ hoch / ↓ runter.
- **Links – Diagnose:** wie vorher (live, was Friday gerade tut).
- **Oben:** „Welt live“, „Gesichert“ und der Sicherungs-Chip sind weg, der Kopf hat die ganze obere Reihe. Sicherungen gibt es weiter im Menü.
- **Rahmen:** alle Karten mit kräftiger Neon-Orange-Umrandung.

Anderer Look: Einstellungen → Aussehen → Design.

Technik: `dashboard/kommando.js`, `dashboard/kommando.css`, Skyline `dashboard/designs/kommando-skyline.svg`.
GPU und Netzwerk misst `server/src/systemlive.js` am Mac (ioreg/netstat), nur solange das Dashboard offen ist.
