# Fridays Handelsstrategie (ab v5.8.0)

Der Bot im Fenster **Traden** handelt mit **echtem Geld** auf Revolut X (EUR-Krypto), aber nur innerhalb deines Budgets.
**Keine Anlageberatung.** Auch mit diesen Regeln kann Friday Geld verlieren – Kryptokurse können jederzeit stark fallen.

## Einsätze (wie viel pro Kauf)
- Pro Kauf riskiert Friday höchstens **1,5 % deines Budgets**. Beispiel Budget 100 €: Greift der Stopp, verlierst du etwa 1,50 €.
- Daraus ergibt sich der Einsatz: bei ruhigen Coins mehr, bei wilden Coins weniger.
- Nie mehr als **25 % des Budgets** in eine Position (vorher 40 %). So verteilt sich das Geld auf mehr Positionen.
- Mindestauftrag 2 €.
- **Größere Einsätze:** Im Fenster **Budget** stellst du ein: Budget (5 € bis 100.000 €), Verlustgrenze, **Risiko pro Kauf** (0,5–5 %) und **Höchstens je Position** (10–50 %). Darunter rechnet Friday vor, wie viel ein Kauf höchstens einsetzt und beim Stopp verliert. Über 500 € Budget, über 2 % Risiko oder über 30 % je Position fragt Friday einmal nach.
- Mehr Einsatz heißt **nicht sicher mehr Gewinn** – Verluste wachsen genauso mit.

## Kaufen
- Nur bei einem **sauberen Anstieg**: in der letzten Stunde deutlich mehr gestiegen als das normale Zittern des Coins, 24 Std. im Plus, 3 Std. nicht im Minus.
- **Nicht hinterherkaufen**: über 15 % in 24 Std. oder über 5 % in 1 Std. → zu spät.
- Genug Umsatz, kleiner Spread, nicht zu wild (über 3 % Schwankung pro Stunde = Finger weg).
- Das Gewinnziel muss mindestens viermal so groß sein wie Gebühren + Spread.
- Unter mehreren Kandidaten nimmt Friday den mit dem besten Schwung im Verhältnis zur Schwankung.

## Verkaufen
- **Stop-Loss** ab Kauf: 1,5 % bis 6 % unter dem Einstieg, passend zur Schwankung des Coins.
- **Gewinn sichern**: Ist der Kurs gut gestiegen, rückt der Stopp auf „kein Verlust mehr“ und zieht danach unter dem Höchstkurs nach.
- **Gewinnziel**: 1,5 × Stopp-Abstand. Der Gewinn geht wie bisher ins **Guthaben**.
- **Trendabbruch**: fällt der Kurs in 1 Std. stark, wird verkauft (solange der Gewinn noch nicht gesichert ist).
- **Zeitlimit**: Nach 24 Std. ohne nennenswerten Gewinn wird verkauft, damit das Geld wieder arbeiten kann.
- **Abkühlzeit**: Nach einem Verkauf kauft Friday dasselbe Paar 30 Min. (Gewinn) bzw. 3 Std. (Verlust) nicht wieder.
- Alle Entscheidungen am echten Verkaufskurs (Bid), nicht am Mittelkurs.

## Gebühren
Revolut X nimmt für Market-Aufträge 0,09 % (Taker). Friday rechnet zusätzlich 0,05 % Kursabweichung und den Spread ein.
Im Verlauf steht das Ergebnis jedes Verkaufs **nach geschätzten Gebühren**.

## Bleibt wie gehabt
Budget-Sperre, Verlustgrenze (Not-Stopp), höchstens 7 Positionen, höchstens 10 Trades am Tag, Bot pausiert nur bei echten Problemen.

## Alte Positionen
Positionen von vor dem Update bekommen ihre Grenzen ab dem heutigen Kurs (Stopp 3 % darunter, Ziel +2,5 % über dem Einstieg). Sie werden also nicht sofort mit Verlust verkauft.

## Kennzahlen (Reiter Verlauf)
Ergebnis nach Gebühren, Trefferquote, Ø Gewinn / Ø Verlust, Profit-Faktor (über 1 = unterm Strich Plus), größter Rückgang, Gebühren.

## Strategie-Test (Reiter Strategie-Labor)
„Strategie mit echten Kursen testen“ lädt die öffentlichen 5-Minuten-Kurse der letzten 3 Tage der 8 liquidesten EUR-Märkte und spielt **neue und alte Regeln** nach – Schritt für Schritt, ohne Blick in die Zukunft, mit Gebühren, Spread und Kursabweichung. Es werden **keine Aufträge** gesendet.
3 Tage sind wenig: Ein gutes Ergebnis heißt nicht, dass es so weitergeht.
