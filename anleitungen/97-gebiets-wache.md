# Gebiets-Wache (ab v3.8.0)

Neuer Reiter **⚠ Gebiets-Wache** in der Welt-Zentrale (neben Lagezentrum, Überwachung, Kontrollzentrum, Geo-Karte).
Idee und Kernlogik kommen aus dem Beitrag #13 im Beitrags-Bereich; Friday hat ihn geprüft, einen Testfehler korrigiert und angeschlossen.

## Was sie macht
- Du legst eigene Gebiete an: ein Land, einen Ort mit Umkreis (25 bis 1.000 km) oder den sichtbaren Kartenausschnitt.
- Alle 10 Minuten schaut Friday in die öffentlichen Quellen, die sie sowieso schon nutzt: **USGS** (Erdbeben), **NASA EONET/FIRMS** (Brände, Stürme, Fluten, Vulkane), **GDACS** (Katastrophen) und **öffentliche Flug-Notfallcodes** (adsb.lol).
- Was in deinen Gebieten auftaucht, landet in der **Zeitleiste** der Alarmzentrale und als roter Punkt auf der Karte.
- Unter „Quellenstatus“ siehst du, ob eine Quelle gestört ist. Gestört heißt nicht „nichts los“.

## Benachrichtigung (aus, bis du sie einschaltest)
Friday meldet sich per Push/Telegram nur, wenn **beides** an ist: die Glocke 🔔 beim Gebiet **und** „Benachrichtigungen erlauben“ unter Regeln.
Beim ersten Prüfen eines neuen Gebiets kommt keine Meldung, damit nicht alles Alte auf einmal klingelt.

## Per Sprache
- „Friday, Gebietswache für Japan“
- „Friday, beobachte die Gegend um Kiel“
- „Friday, behalte die Türkei im Auge“
- „Friday, was gibt es Neues in meinen Gebieten?“
- „Friday, öffne die Gebietswache“

## Grenze
Nur Orte und öffentliche Ereignisse. Keine Personen, keine Kameras, keine Konten.
Gespeichert in `server/data/gebietswache.json`.
