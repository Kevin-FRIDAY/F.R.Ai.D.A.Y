# Autos: Friday baut sie selbst (v17.3.0)

Sag zum Beispiel: **„Friday, zeig mir den Audi A6 Avant e-tron“** oder **„zeig mir die Audi-Modelle“**.

## Was jetzt passiert
- Friday baut das Auto **selbst und sichtbar** auf: erst Räder und Bremsen, dann wächst die Karosserie, danach Dach und Scheiben, dann Licht, Grill und Details, zum Schluss kommt der Lack.
- Gebaut wird nach den **echten Maßen** (Länge, Höhe, Radstand, Radgröße) aus Fridays Auto-Datenbank.
- Die Autos sehen echter aus: flachere Front mit engem Eckradius, Haube ohne Buckel, Dach fällt nach hinten ab, Reifen mit echtem Profil-Querschnitt, silberne Felgen mit 5 Doppelspeichen, Scheinwerferglas und ein **Gesicht je Marke** (Audi großer Achteck-Grill, BMW zwei Nieren, Mercedes breiter Grill, VW schmale Leiste). Logos baut Friday nicht nach.
- Auch die **Modellreihe** zeigt nur noch Fridays eigene Autos.

## Knöpfe im Auto-Studio
- **🛠 Friday baut**: Fridays eigenes Auto (Standard).
- **📷 Vorbild**: Fotos vom echten Auto zum Vergleich (Wikimedia Commons).
- **Fremdes 3D-Modell zum Vergleich**: lädt ein Modell aus der Bibliothek/Sketchfab. Es ist deutlich als „nicht von Friday gebaut“ beschriftet. Mit „🛠 Zurück zu Fridays Modell“ kommst du zurück.

## Foto-Look am Mac
Wenn der Mac-Agent läuft, rendert Blender **Fridays eigenes Auto** im Fotostudio (Softboxen, Spiegelboden, Autolack) – nicht mehr das fremde Modell. Die Fotos erscheinen in der Werkstatt.

## Ehrlich
Fridays Autos sind aus Formeln gerechnet. Sie sind jetzt viel näher am echten Auto, aber nicht jede Sicke und Kante stimmt. Am echtesten wirken sie in den Blender-Fotos.

## Friday guckt sich das echte Auto ab (v17.3.0)

Wenn du ein Auto zum ersten Mal öffnest, nimmt Friday bis zu 3 echte Fotos von Wikimedia Commons und lässt Claude die
Seitenansicht, Front und Heck vermessen: Dachlinie, Motorhaube, Heck, Unterkante, Räder, Fensterlinie, B- und C-Säule, Sicken, Grill, Scheinwerfer, Lufteinlass, Rückleuchten, Türgriffe und
Felgen-Art. Danach baut Friday das Auto neu – nach diesen Linien statt nach groben Durchschnittswerten.

- Das kostet einmal pro Modell ein paar Cent Claude-Guthaben. Das Ergebnis wird in `server/data/auto-umriss/` gemerkt.
- Ohne Internet oder ohne Guthaben baut Friday wie bisher nach den Maßen.
- Gebaut wird weiter von Friday selbst: Aus den Fotos werden nur Linien abgemessen, nichts ausgeschnitten.

## Echt aussehende KI-Autos (v17.3.0)

Fridays selbst gerechnete Autos bleiben Modelle. Für den echten Look kann eine KI (Tripo, dieselbe wie bei deinem Higgsfield-Test) das Auto als richtiges 3D-Modell bauen.

1. Einmalig: Auf developers.tripo3d.com anmelden → Console → API Keys → neuen Schlüssel erstellen. Unter Billing etwas Guthaben aufladen.
2. In Friday: Werkzeuge → Verbindungen → 🚗 Tripo → Schlüssel einfügen.
3. Im Auto-Studio beim Auto auf „✨ Echt bauen lassen“ tippen. Friday fragt mit Preis nach (etwa 40 Cent pro Auto). Erst nach „Ja, echt bauen“ wird bestellt.
4. Nach 3–6 Minuten ist das Auto fertig. Es wird gespeichert und danach immer automatisch gezeigt, ohne neue Kosten.

Mit „🛠 Fridays eigenes Modell zeigen“ siehst du jederzeit wieder Fridays eigenen Bau. Der Audi A6 Avant e-tron ist schon fertig dabei.
