# Büro im neuen Design + Wissens-Agenten (ab 2.3.0)

## Das 3D-Büro trägt jetzt dein Design
Das Büro (Werkzeug-Menü → Agenten-Team → 🏢 Büro) passt sich dem gewählten Design an:
**Neon-Orange**, **Royal Purple** oder **Platinum**. Wechselst du das Design, baut sich das Büro sofort in den neuen Farben neu auf.

Neu im Büro:
- Himmelskuppel mit Sternen und feinem Holo-Gitter statt schwarzem Hintergrund
- Boden aus Sechseck-Fliesen mit Spiegelungen, eine Scan-Welle läuft von Friday über den Boden
- Jede Abteilung hat ihre eigene Farbe, ein Holo-Schild mit Live-Zahlen und zwei Lichtsäulen
- Jeder Agent steht auf einem leuchtenden Sockel und hat ein Status-Licht über dem Kopf
- Arbeitet ein Agent, steigt eine Lichtsäule über seinem Tisch auf und ein Daten-Kristall dreht sich
- Um Friday dreht sich ein Daten-Ring, darüber hängt eine Lage-Tafel mit den Team-Zahlen. Für jeden arbeitenden Agenten kreist ein Lichtpunkt um Friday.

## Zwei neue Agenten: Abteilung „Wissen & Lernen“
Beide kosten **kein Claude-Guthaben**. Sie nutzen nur öffentliche, freie Quellen und lassen sich abschalten.

### 🛰️ Werkstatt-Scout
- Sucht automatisch (Standard: alle 12 Stunden) nach Vorlagen und Verbesserungen für die 3D-Werkstatt:
  GitHub (offene Projekte mit freier Lizenz), Poly Haven (CC0-Modelle), Khronos glTF-Beispiele, Sketchfab (CC-Lizenz) und neue Three.js-Versionen.
- Er sammelt nur **Vorschläge** mit Quelle und Lizenz. Er ändert nie selbst Code und lädt nichts herunter.
- Im Büro auf den Scout tippen: ⭐ **Merken** oder ✕ **Verwerfen**.
- Sprache: „Friday, was hat der Scout gefunden?“, „Schick den Werkstatt-Scout los“.

### 📚 Lexikon-Sammler
- Schreibt automatisch (Standard: alle 4 Stunden, bis zu 6 Einträge) neue Lexikon-Einträge aus der deutschen Wikipedia.
- Reihenfolge: zuerst Fragen, die Friday nicht beantworten konnte, dann Artikel des Tages, meistgelesene und exzellente Artikel.
- Jeder Eintrag hat Quelle, Link und Lizenz (CC BY-SA 4.0). Was schon im Lexikon steht, wird nicht doppelt eingetragen.
- Die Einträge liegen in `server/data/lexikon-gelernt.json` und werden bei Updates **nicht** überschrieben. Einzelne Einträge kannst du im Büro mit 🗑 entfernen.
- Friday beantwortet diese Fragen danach ohne Claude, z. B. „Was ist ein Gezeitenkraftwerk?“.
- Sprache: „Friday, was hast du neu gelernt?“, „Schick den Lexikon-Sammler los“.

## Ein- und ausschalten
Im Büro auf den Agenten tippen → Schalter **Läuft automatisch** und darunter, wie oft (jede Stunde bis einmal am Tag).
Dasselbe geht im Gehirn-Cockpit unter Herzschlag („Werkstatt-Scout“, „Lexikon-Sammler“).
