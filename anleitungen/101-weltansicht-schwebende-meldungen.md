# Welt-Ansicht: Schwebende Meldungen (ab v4.1.0, ausgeliefert mit v4.1.1)

Beim Öffnen des **Weltgeschehen** füllt der 3D-Globus automatisch die ganze Seite und fliegt
nacheinander zu den Ländern mit aktuellen Meldungen (z. B. Madagaskar mittig). Die Nachrichten
und Meldungen **schweben als Karten um und über dem Globus** — keine separaten Felder mehr.

## Was die Karten zeigen
- **Schlagzeile** mit Quelle, Zeit und Quellen-Einordnung (z. B. „✓ 3 Quellen").
- **Echte Nachrichten-Bilder** (GDELT) und **Video-Vorschauen** (YouTube, öffnet extern) — soweit vorhanden.
- Bis zu 3 Meldungen pro Land, dann fliegt der Globus zum nächsten Land weiter (bis zu 12 Länder).
- Ohne Meldungen erscheint eine Ruhig-Anzeige mit Bildern. Es werden keine Werte erfunden.

## Ablösung der Karten
Die neue Karte **gleitet über die alte**, die alte blendet nach oben aus und verschwindet.
Links unten / rechts oben abwechselnd, damit der Globus frei bleibt.

## Steuerung
- Knöpfe unten: **‹ zurück · Pause/Play · › weiter · ✕ Runde beenden**
- Tastatur: **Pfeiltasten** = blättern, **Leertaste** = Pause, **Esc** = Runde beenden
- Automatische Pause: bei **Mausberührung** auf Karten/Land-Tafel, bei **Tab-Wechsel** und
  **solange ein Land gewählt ist** (dann zeigt Friday wie bisher die Detailansicht).
  Zurück zur „Welt"-Ansicht läuft die Runde automatisch weiter.

## Daten & Datenschutz
- Nur die vorhandenen Lagezentrum-Endpunkte (`/api/lage`, Meldungen, Nachrichten-Bilder, Medien).
- Ergebnisse werden **5 Minuten im Browser** zwischengespeichert.
- Keine neuen externen Datenquellen, keine Orders, keine personalisierten Daten.
- Videos öffnen als externer YouTube-Link (neuer Tab), es läuft kein Autoplay außerhalb.

## Vollbild (seit v4.4.0)
- Solange die Runde (oder eine ISS-/Wetter-Karte) läuft, läuft der Globus im **Vollbild**:
  Kopfzeile, Legende, Live-Ticker, Welt-Zentrale-Leiste und das Seitenpanel blenden aus.
  Übrig bleiben nur **Globus + schwebende Karten**.
- Wählst du ein Land an (Detailansicht), kommt das Land-Panel zurück; mit **Esc/✕** endet
  die Vollbild-Runde und die ganze Oberfläche ist wieder da.

## Reiseplan & Medien (seit v4.3.0)
- Die Runde startet bei den **Weltmächten**: Deutschland → USA → Russland → China.
- Danach kommen die **fünf Länder, in denen gerade am meisten passiert** (nach Zahl der Meldungen).
- Die Karten zeigen **keinen Nachrichtentext** mehr – Friday liest jede Schlagzeile vor.
  Stattdessen sprechen die **Bilder und Videos**: groß, und sie „zwitschern" nacheinander in die Karte.

## Welt-Runde = schwebende Ansicht (seit v4.1.4)
- Der alte „Welt-Runde"-Start (Sprachbefehl, Modi-Menü) öffnet jetzt **immer** diese
  schwebende Welt-Ansicht – es gibt keinen zweiten Ablauf mehr.
- Seit v4.2.0 („Ein Globus") gilt das auch für Überwachung, ISS und Wetter:
  alles läuft in diesem einen Globus, siehe [Anleitung 102](102-ein-globus.md).

## Wenn nichts erscheint
1. Friday aktualisiert haben (System-Zentrale → Update) und neu gestartet.
2. Browser einmal **hart neu laden** (`Strg+Umschalt+R`), damit der Service-Worker `friday-v282` lädt.
3. Meldungsliste prüfen: Landet ohne Meldungen der letzten 24 Stunden zeigt die Runde die Ruhig-Anzeige.
