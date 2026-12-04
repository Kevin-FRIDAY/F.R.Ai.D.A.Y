# Haushalts-Erkennung (ab v4.0.0)

Friday erkennt dich und deine Frau an der Kamera und begrüßt euch persönlich („Guten Abend, Kevin.“). Ähnlich wie bei Apple HomeKit.

## Einrichten (jede Person macht das selbst)
1. **Friday Vision** öffnen (Kamera-Knopf oder „Friday, was siehst du?“).
2. Unten **Haushalts-Erkennung** aufklappen.
3. Vornamen eintragen, das Häkchen zur Zustimmung setzen, **📷 Mich anlernen** tippen.
4. Allein in die Kamera schauen und den Kopf leicht drehen. Friday macht 5 Aufnahmen.
5. Danach macht deine Frau dasselbe mit ihrem Namen.
6. **Erkennen, solange die Kamera läuft** einschalten.

## Was gespeichert wird
- Nur Zahlen-Merkmale (keine Fotos), verschlüsselt auf dem Mac (`server/data/gesicht-haushalt.bin`).
- Höchstens 2 Personen. Mit **Löschen** vergisst Friday ein Gesicht sofort und vollständig.
- Unter einem schon angelernten Namen kann sich niemand anderes dazuschreiben.

## Fremde
Alle anderen heißen „Unbekannte Person“. Von ihnen wird nichts gespeichert, nichts protokolliert und nichts wiedererkannt.

## Grenzen
- Läuft in Friday Vision (Kamera des Geräts, auf dem Friday offen ist). Die Kamera-Wache nutzt es noch nicht.
- Die Erkennung läuft im Browser, ohne Internet. Beim ersten Mal lädt Friday etwa 8 MB vom Mac.
- Gutes Licht hilft. Mit Brille/Mütze ggf. nochmal anlernen (gleicher Name = nachschärfen).
