# Der Trading-Bot lernt aus jedem Trade (ab v5.10.0)

Kevins Wunsch: „Mach, dass sie mit jedem Kauf und Verkauf lernt.“ Seit v5.10.0 schaut Friday nach **jedem Verkauf**
auf die letzten Trades und passt ihre Regeln **automatisch in kleinen Schritten** an.
**Echtes Geld, keine Anlageberatung.** Lernen ist kein Gewinnversprechen.

## Was Friday anpasst
**Für alle Münzen** (erst ab 5 Verkäufen, Blick auf die letzten 12):
- **Kauf-Schwelle:** Viele Fehlkäufe (Treffer unter 40 % oder Stopp ohne je ins Plus zu laufen) → Friday kauft nur bei stärkerem Anstieg. Läuft es gut (ab 60 % Treffer) → wieder lockerer. Schritte von 0,05 Prozentpunkten, höchstens +0,4.
- **Stopp-Abstand:** Lief der Kurs oft erst ins Plus und fiel dann auf den Stopp → Stopp 5 % weiter (höchstens +30 %). Der Einsatz wird dadurch **kleiner**, das Risiko pro Kauf bleibt gleich.
- **Gewinnziel:** Oft erreicht → Gewinner länger laufen lassen (bis +40 %). Oft Zeitlimit → Gewinne früher mitnehmen (bis −20 %).

**Pro Münze** (Blick auf die letzten 8 Verkäufe dieser Münze):
- **Einsatz:** Bringt die Münze im Schnitt Verlust (ab 3 Verkäufen) → 10 % weniger Einsatz (bis 50 %). Läuft sie wieder → zurück Richtung 100 %. **Nie über 100 %** deiner Einstellung.
- **Abkühlzeit:** 2 Verluste in Folge → Friday wartet länger, bevor sie die Münze wieder kauft (bis 3-mal so lange).
- **Kauf-Schwelle der Münze:** Fehlkäufe in Folge → stärkeres Signal nötig.
- **Pause:** Ab 5 Verkäufen und höchstens 20 % Treffern → 24 Std. keine Käufe dieser Münze.

## Was das Lernen NIE ändert
Budget, Risiko pro Kauf, Höchstanteil je Position, Verlustgrenze, höchstens 7 Positionen, höchstens 10 Trades am Tag.
Auch die feste Spanne für den Stopp (1,5–6 %) und das Ziel (2–9 %) bleibt.

## Wo du es siehst
**Traden → Reiter Strategie-Labor → „Was Friday gelernt hat“:** aktuelle Anpassungen, Tabelle je Münze, letzte Änderungen mit Grund.
Jede Änderung steht außerdem im **Logbuch** (Bereich Traden). In der Übersicht zeigt die Einschätzung, aus wie vielen Verkäufen Friday schon gelernt hat.

## Ausschalten und zurücksetzen
- **Lernen ausschalten:** Friday handelt mit den festen Grundregeln. Gelerntes bleibt gespeichert, wird aber nicht benutzt.
- **Gelerntes zurücksetzen:** Alle Anpassungen weg, Friday fängt neu an. Der Handelsverlauf bleibt.

## Strategie-Test
Der Knopf „Strategie mit echten Kursen testen“ vergleicht jetzt drei Varianten: **mit Lernen**, **feste Regeln** und die **alte Strategie** (letzte 3 Tage, mit Gebühren und Spread).

## Ehrlich gesagt
Bei wenigen Trades ist vieles Zufall. Friday wird vor allem **vorsichtiger** bei dem, was schiefging. In Probe-Märkten
(am Computer erzeugte Kurse) war das Ergebnis mit Lernen meist etwas besser – echte Märkte können sich anders verhalten.
