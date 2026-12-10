# Wissens-Wachstum – Friday lernt jeden Tag 1 % dazu (v5.7.0)

Friday erweitert ihr Wissen jetzt jeden Tag von selbst, in 20 Bereichen:
Gesundheit, Ernährung, Finanzen, Wirtschaft & Beruf, Technik, Computer & KI, Wissenschaft, Weltraum,
Natur & Tiere, Klima & Umwelt, Geschichte, Länder & Erde, Politik & Recht, Psychologie, Sport & Fitness,
Kunst & Kultur, Musik, Sprache & Bildung, Haushalt & Alltag, Auto & Verkehr.

## So funktioniert es
- **Tagesziel = 1 %** von Fridays ganzem Lexikon-Wissen (am Morgen gemessen). Bei rund 8.000 Einträgen sind das 80 neue Einträge pro Tag. Weil das Wissen wächst, wächst das Ziel mit.
- Das Ziel wird gleichmäßig auf alle eingeschalteten Bereiche verteilt.
- Friday lernt **jede Stunde** ein Stück, bis das Ziel erreicht ist. Danach ist bis Mitternacht Ruhe.
- **Quelle:** deutsche Wikipedia (frei, CC BY-SA 4.0). Zuerst ausgezeichnete Artikel („exzellent“, „lesenswert“), dann normale. Jeder Eintrag hat einen Link zur Quelle.
- **Kosten: 0 €.** Es wird kein Claude-Guthaben verbraucht.
- Bei **Gesundheit, Ernährung, Finanzen, Recht und Psychologie** sagt Friday dazu, dass es Allgemeinwissen ist und keinen Arzt, keine Beratung und keinen Anwalt ersetzt.

## Wo sehe ich das?
- Werkzeug-Menü → **Wissens-Wachstum**
- Fridays Datenbank → Knopf **🌱 Wachstum**
- Im Fenster: Ring mit dem heutigen Fortschritt, Gesamtwissen, Wachstum seit Start, Serie (Tage in Folge mit erreichtem Ziel), die letzten 30 Tage, alle Bereiche mit Balken und die zuletzt gelernten Einträge.
- Haken bei einem Bereich weg = dieser Bereich wird nicht mehr gelernt. Haken „Jeden Tag automatisch lernen“ weg = Pause.

## Sprachbefehle (ohne Claude)
- „Friday, wie viel hast du heute gelernt?“ / „Zeig deinen Lernfortschritt“
- „Friday, was hast du über Gesundheit gelernt?“ (oder Finanzen, Technik, Ernährung …)
- „Friday, lern jetzt“
- Nach jedem gelernten Begriff kannst du einfach fragen: „Was ist …?“

## Wo liegen die Daten?
- Einträge: `server/data/lexikon-gelernt.json` (gleiche Datei wie der Lexikon-Sammler)
- Fortschritt: `server/data/wissenswachstum.json`
Beides wird bei Updates nie überschrieben und ist in der Sicherung dabei.
