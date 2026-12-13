# 111 · Welt-Runde, ISS, Schiffe und Flugzeuge nur noch per Sprache (ab v6.1.0)

Im Werkzeug-Menü unter **WELT** sind die Kacheln „Welt-Runde“, „Satelliten & ISS“,
„Schiffe“ und „Flugzeuge“ weg. Die Funktionen gibt es weiter – du sagst einfach,
was du sehen willst, und Friday zeigt es im **Weltgeschehen** (dem einen Globus).
Die alten Kacheln liegen in `extras/ausgebaut/welt-kacheln/`.

## Was du sagst

| Du sagst | Was du siehst |
|---|---|
| „Friday, zeig mir was in der Welt passiert“ | Friday fliegt die Brennpunkte ab und liest die Nachrichten vor. **Sonst nichts**: alle Ebenen (Schiffe, Flugzeuge, Satelliten, Erdbeben …) sind aus, auch das ISS-Symbol. |
| „Zeig mir die ISS“ | **Nur** die ISS mit Steckbrief (Position, Höhe, Tempo, Umlaufbahn) und drumherum alle übrigen Satelliten. Keine Nachrichten, keine Routen, keine anderen Ebenen. |
| „Zeig mir die Satelliten“ | Nur die Satelliten |
| „Zeig mir die Schiffe“ | Nur die Schiffe (braucht den aisstream-Schlüssel) |
| „Zeig mir die Flugzeuge“ | Nur die Flugzeuge |
| „Zeig mir die Erdbeben / Vulkane / Brände / Unwetter“ | Nur diese Ebene |

Oben im Globus steht dann „Fokus: … · keine Nachrichten“. Schaltest du selbst eine
Ebene in der Legende um, ist der Fokus vorbei.

Diese Ebenen-Wahl merkt sich Friday **nicht**: beim nächsten Öffnen ist der Globus wieder
so, wie du ihn selbst eingestellt hast.
