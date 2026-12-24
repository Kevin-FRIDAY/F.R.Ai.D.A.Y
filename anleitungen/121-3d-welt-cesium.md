# 3D-Welt mit Cesium (ab v7.2.0)

**„Friday, zeig mir Berlin in 3D.“** – Friday fliegt über eine echte 3D-Erde: Berge und Täler, Satellitenbild mit Ortsnamen und 3D-Gebäude aus OpenStreetMap. Gezeichnet wird das mit **Cesium**, dafür brauchst du deinen eigenen kostenlosen Cesium-Schlüssel.

## 1. Schlüssel eintragen (einmalig, ca. 2 Minuten)

1. Am Mac **ion.cesium.com** öffnen und anmelden.
2. Oben auf **Access Tokens** klicken.
3. Beim Token **„Default“** auf das **Kopier-Symbol** klicken. (Ein eigener Token geht auch, er braucht die Standard-Rechte.)
4. In Friday: Werkzeug-Menü → **Verbindungen** → Karte **🌍 Cesium 3D-Welt** aufklappen.
5. Schlüssel einfügen → **Verbinden**. Friday prüft ihn sofort bei Cesium.

Wichtig: den Schlüssel **nie in den Chat schreiben**, nur ins Feld bei Verbindungen. Er liegt danach nur auf deinem Mac (`server/data/verbindungen.json`) und kommt mit in die Sicherung.

**OpenStreetMap** braucht keinen Schlüssel. Friday sucht Orte darüber und die 3D-Gebäude stammen von dort (über Cesium).

## 2. Sprachbefehle (ohne Claude-Guthaben)

- „Friday, zeig mir **Paris in 3D**“ / „der Eiffelturm in 3D“ / „flieg nach Rom in 3D“
- „Friday, zeig mir **das in 3D**“ – nimmt das Land oder den Ort, den Friday gerade gezeigt hat
- „Friday, zeig mir **mein Zuhause in 3D**“ – Adresse aus Mein Profil oder dem Routen-Fenster
- „Friday, öffne den **3D-Globus**“ / „3D-Welt“
- „**Gebäude als Hologramm**“ (leuchten in Fridays Farbe) / „Gebäude echt“ / „Gebäude fotorealistisch“ / „Gebäude aus“
- „**3D-Welt aus**“ oder „Friday, schließen“ (oder Esc / ✕ oben rechts)

Nach dem Anflug kreist Friday langsam um den Ort. Sobald du den Bildschirm berührst, hörst du auf zu kreisen und steuerst selbst: **ziehen** = drehen, **zwei Finger / Mausrad** = zoomen, **Strg + ziehen** (Mac) bzw. **zwei Finger gleichzeitig hoch oder runter schieben** (iPhone) = kippen.

Ohne Sprache: Werkzeug-Menü → **Welt** → **3D-Welt**.

## 3. Gebäude-Art wählen

Verbindungen → Cesium 3D-Welt → **Gebäude in der 3D-Welt**:

- **3D-Gebäude aus OpenStreetMap** (Standard, schnell, weltweit)
- **Fotorealistisch (Google)** – echte Fassaden und Bäume in vielen Großstädten, verbraucht aber deutlich mehr vom Cesium-Gratis-Kontingent
- **Keine Gebäude**

## 4. Kosten und Grenzen

- Der Cesium-Gratis-Tarif reicht für den privaten Gebrauch. Unter ion.cesium.com → **Usage** siehst du, wie viel du verbraucht hast.
- Die 3D-Welt lädt viele Bilder aus dem Internet. Auf dem iPhone über Mobilfunk kostet das Datenvolumen.
- Auf dem iPhone rechnet Friday etwas gröber, damit es flüssig bleibt.
- Beim Schließen baut Friday die 3D-Welt komplett ab, damit der Speicher wieder frei ist.

## 5. Wenn es nicht klappt

- **„Cesium kennt diesen Schlüssel nicht“** → Schlüssel nochmal kopieren, ganz (er ist sehr lang und hat zwei Punkte).
- **„darf das Gelände nicht laden“** → den „Default“-Token nehmen.
- **3D-Welt bleibt schwarz** → Friday neu laden. Hilft das nicht: Verbindungen → Cesium → **🧪 Schlüssel prüfen**.

## Neu in 11.9.2: „Zeig mir das in 3D“ nach einer Frage

- Sag zuerst zum Beispiel „Zeig mir das IKEA in Berlin-Lichtenberg“ und dann „Zeig mir das in 3D“. Friday nimmt den Ort aus deiner letzten Frage und fliegt in der 3D-Welt hin.
- „Das IKEA …“ mit Artikel findet Friday jetzt auch. Klappt die Suche nicht gleich, versucht sie es ohne „das“ und ohne „in“.
- Ist die 3D-Welt schon offen, reicht „Zeig mir das IKEA in Berlin-Lichtenberg“, „Wo ist der Alexanderplatz?“ oder „Flieg zum Brandenburger Tor“. Dafür brauchst du kein „in 3D“ mehr.
- „Zeig mir das Wetter“, „meine Termine“ und Ähnliches gehen weiter an die richtigen Fenster.
