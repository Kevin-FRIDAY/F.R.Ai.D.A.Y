# Traden: Dauer-Scan und „Friday erzählt“ (v6.4.0)

Friday scannt den Markt jetzt **dauerhaft**: jede Minute alle Euro-Kryptomärkte bei Revolut X –
auch wenn der Autohandel aus ist. Beim Scannen liest sie nur öffentliche Kurse und sendet **keine** Aufträge.
Gekauft und verkauft wird weiterhin nur, wenn du den Autohandel im Fenster **Budget** einschaltest.

## Was du in der Übersicht siehst

| Bereich | Was er zeigt |
|---|---|
| **Dauer-Scan** | Drehendes Radar = Scan läuft. Wann der letzte Scan war und wie viele es heute waren. |
| **🔊 Erzähl mir vom Markt** | Friday erzählt dir die Lage (seit v6.4.1 nur noch auf Knopfdruck oder per Sprache, kein Text mehr im Fenster). |
| **Live-Verlauf** | Kurs der letzten 4 Stunden, sofort gefüllt. Linie grün, wo es steigt, rot, wo es fällt. Ein Scan-Strahl läuft dauernd darüber. Bei gehaltenen Münzen mit Linien für Kauf, Stopp und Ziel. |
| **Offene Positionen** | Pro Position ein Balken von Stopp (links, rot) bis Ziel (rechts, grün) und der Plan, was Friday tut. |
| **Marktstimmung** | Wie viele Märkte steigen und fallen, mittlere Änderung über 24 Std. und 1 Std. |
| **Bewegungen** | Die 5 größten Gewinner, Verlierer und die schnellsten in der letzten Stunde. |
| **Warum (noch) kein Kauf** | Welche Regel wie viele Märkte gerade ausschließt, mit Erklärung. |
| **Kauf-Kandidaten & knapp dran** | Wer alle Regeln erfüllt (mit Stopp und Ziel) und wer knapp scheitert und warum. |
| **Was Friday als Nächstes tut** | Ihre nächsten Schritte in Sätzen. |
| **Scan-Protokoll** | Neue Kauf-Kandidaten und starke Sprünge (über 4 % in einer Stunde). Sprünge stehen auch im Logbuch. |

Tippst du eine Münze in einer Liste an, zeigt der Live-Verlauf sie an.

## Sprachbefehle

- „Friday, wie läuft das Traden?“
- „Was machst du beim Traden?“ / „Was macht der Bot?“
- „Erzähl mir vom Trading“ / „Handelsbericht“

Friday liest dann die Lage vor und öffnet das Fenster Traden.

## Ehrlich gesagt

Das Lagebild beschreibt, was gerade ist, und was Friday nach ihren festen Regeln tun würde.
Es ist **keine Vorhersage und keine Anlageberatung**. Kryptokurse können jederzeit drehen.

## Status oben rechts (v6.4.1)

- **Grün „Handel läuft“** – Friday handelt.
- **Weiß „Pausiert“** – Friday hat selbst angehalten (z. B. Auftrag prüfen, Budget).
- **Rot „Handel aus“** – gestoppt oder Echtgeldhandel gesperrt.

Limit und Verluststopp siehst du, wenn du mit der Maus auf den Status gehst.

## Ganzes Revolut-X-Sortiment (v6.5.0)

Friday prüft **alle Euro-Kryptopaare**, die Revolut X anbietet (eine feste Liste gab es nie).
Dass sie oft dieselben wenigen Münzen gekauft hat, lag an zwei Dingen, die jetzt geändert sind:

1. Den Kursverlauf holte sie nur für Münzen mit viel Umsatz. Kleine Münzen hingen stundenlang bei
   „noch zu wenig Kursverlauf“. Jetzt lädt sie den Verlauf für **alle** Paare.
2. Mindest-Tagesumsatz jetzt **10.000 €** statt 25.000 €.

Was bleibt (Schutz bei kleinen Münzen):
- Spread unter 0,3 %, sonst kein Kauf.
- Zu wilde Münzen (über 3 %/Std. Schwankung) werden nicht gekauft.
- Ein Kauf ist höchstens **0,5 % des Tagesumsatzes** der Münze groß.
- Budget, Risiko pro Kauf, Höchstanteil, Verlustgrenze, 7 Positionen und 10 Trades am Tag bleiben gleich.

Ehrlich: Kleine Münzen schwanken stärker und können schneller fallen. Mehr Auswahl heißt nicht sicher mehr Gewinn.
Paare in Dollar oder anderen Währungen kauft Friday nicht, weil dein Budget in Euro ist.

## v6.6.0: Neues Handelsbudget-Fenster

Das Fenster „Handelsbudget“ sieht jetzt moderner aus: Glas-Karte, große Zahlenfelder und oben ein Status-Chip (grün = läuft, weiß = pausiert, rot = aus).

Die Zeile **Max. je Kauf / Verlust beim Stopp / Autostopp** rechnet live mit, während du tippst. Ist der Autostopp kleiner als ein einzelner Stopp-Verlust, wird er gelb.

Die Reiter „Preis-Alarme“ und „KI-Analyse“ sind raus. Sie liegen gesichert in `extras/ausgebaut/traden-preisalarme-ki`.
