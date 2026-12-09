# Design „Kommandozentrale“ (v5.5.0)

Nach Kevins Vorlagebild. Friday stellt einmalig von selbst auf dieses Design um.

- **Mitte:** großer leuchtender Erd-Globus mit Orbit-Ringen über einer Nacht-Skyline. Er ersetzt in diesem Design den Kopf.
  Der Globus reagiert: Friday hört zu → Ringe pulsieren, Friday spricht → Ringe leuchten im Takt, Friday denkt → er dreht schneller.
- **Mac System:** farbige Ringe (CPU blau, RAM hellblau, SSD orange) und Netzwerk-Tempo ↑ hoch / ↓ runter.
- **Links – Diagnose:** grüne Haken für System, Netzwerk, Speicher, CPU und GPU (Grafikchip). Rotes Ausrufezeichen, wenn etwas nicht passt (z. B. Mac-Agent getrennt).
- **Links unten – FRIDAY Bereit:** zeigt, was Friday gerade tut (Bereit, Hört zu, Denkt nach, Spricht).
- **Rahmen:** alle Karten mit kräftiger Neon-Orange-Umrandung.

Zurück zum alten Look: Einstellungen → Aussehen → Design → „01 Neon-Orange“ (dann ist auch der Kopf wieder da).

Technik: `dashboard/kommando.js`, `dashboard/kommando.css`, Landkarte `dashboard/designs/kommando-land.js` (Natural Earth, gemeinfrei),
Skyline `dashboard/designs/kommando-skyline.svg`. GPU und Netzwerk misst `server/src/systemlive.js` am Mac (ioreg/netstat), nur solange das Dashboard offen ist.
