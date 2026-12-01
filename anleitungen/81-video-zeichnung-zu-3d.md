# Video- und Zeichnungsanalyse in der 3D-Werkstatt (ab v1.205.0)

## Was Friday kann

- Fotos und technische Zeichnungen als Referenz für ein neues 3D-Modell verwenden.
- Videos im Browser lokal öffnen und bis zu fünf gleichmäßig verteilte Einzelbilder daraus extrahieren.
- Mehrere Bilder/Ansichten desselben Objekts zusammenführen.
- Lesbare Maßangaben bevorzugen und fehlende Maße als proportionale Schätzung behandeln.
- Das Ergebnis direkt in Fridays vorhandener 3D-Werkstatt anzeigen. Das Modell lässt sich dort drehen, zoomen und – soweit die vorhandenen Werkstattfunktionen es unterstützen – weiter bearbeiten/zerlegen.

## Bedienung

1. Werkzeug-Menü → Werkstatt (3D) öffnen.
2. **Video / Zeichnung auswählen** antippen.
3. Ein Video oder bis zu vier Bilddateien auswählen. Unterstützte Bildformate sind JPEG, PNG und WebP; Videos hängen von den Videoformaten ab, die der Browser des Geräts abspielen kann.
4. Optional im normalen Werkstatt-Eingabefeld beschreiben, was Friday besonders beachten soll.
5. Friday analysiert die Ansichten und baut das Modell in der 3D-Werkstatt auf.

## Datenschutz und Grenzen

- Videoframes werden im Browser auf dem Gerät extrahiert; die Original-Videodatei wird nicht auf Friday hochgeladen.
- An den KI-Dienst werden nur komprimierte Einzelbilder gesendet. Der Server legt diese Bilddaten nicht dauerhaft als Upload-Dateien ab.
- Maximal acht Referenzbilder, maximal 3 MB je Bild und 8 MB Bilddaten insgesamt.
- Für die Analyse wird das in Friday verbundene KI-Gehirn verwendet. Bei einem kompatiblen lokalen KI-Dienst kann die Analyse lokal laufen; ein Cloud-KI-Dienst kann Guthaben verbrauchen.
- Das Ergebnis ist ein aus den sichtbaren Informationen abgeleitetes 3D-Modell, kein zertifiziertes CAD-Modell. Wenn Maße fehlen oder unlesbar sind, sind Proportionen Schätzungen. Architekturmodelle ersetzen keine Statik, Ausführungsplanung oder Baugenehmigung.
- PDF-Dateien werden in dieser Version nicht direkt verarbeitet. Bitte die Zeichnung als PNG/JPEG exportieren oder einen Screenshot verwenden.
