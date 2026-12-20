# Bearbeitungsmodus – Friday direkt aus Friday heraus ändern (v9.1.0)

Du probierst eine Funktion aus, etwas gefällt dir nicht („der Hammer sieht komisch aus“) – und schreibst es sofort
in einen Chat. Claude baut es um, Friday spielt es ein.

## So geht's
1. Oben rechts auf **✎ Bearbeiten** tippen (Mac: Stift in der Kopfleiste, iPhone: runder Stift unter der Uhr).
2. Es kommt die Liste mit allen Funktionen: Startseite, Einstellungen, Werkzeug-Menü und alles aus den Modi
   (Lagezentrum, Traden, Werkstatt, Kamera …). Oben kannst du suchen.
3. Funktion antippen. Sie öffnet sich, **alles andere ist gesperrt** (tippst du daneben, kommt „🔒 Gesperrt“).
   Sprechen mit Friday geht weiter – so kannst du testen („Friday, bau mir einen Hammer“).
4. Unten rechts ist der **Chat mit Claude**. Schreib, was anders sein soll, z. B.
   „Der Hammer soll einen Holzgriff haben und größer sein.“
5. Du siehst, was Claude gerade macht (liest, ändert, prüft). Danach sagt Claude in 2–4 Sätzen, was geändert ist.
6. **Direkt live schalten** (Schalter in der Liste, Standard an): Friday übernimmt die Änderung sofort, macht vorher
   eine Sicherung, startet neu – und du bist wieder im Bearbeitungsmodus bei derselben Funktion.
   Schalter aus: erst **✓ Übernehmen** drücken. **Verwerfen** nimmt alles zurück.
7. Gefällt es dir immer noch nicht? Einfach weiterschreiben. Fertig? **Beenden**.

## Was dahinter passiert (ehrlich)
- Die Änderung macht **Claude Code auf deinem Mac** (das gleiche Claude wie im Projekt), nicht die normale
  Friday-Antwort. Claude Code arbeitet in einem eigenen Ordner `~/Friday-Bearbeitung` (Kopie aus `~/Friday-Repo`)
  und darf dort nur Dateien lesen und ändern – keine anderen Programme, kein Internet.
- Friday prüft die geänderten Dateien, zählt die Version um die letzte Zahl hoch (z. B. 9.1.0 → 9.1.1),
  lädt alles als Pull-Request zu GitHub und übernimmt ihn in main. Danach läuft das normale Update.
- Startet Friday nach einem Update nicht, holt das Update-Skript die alte Version automatisch zurück.
  Zusätzlich gibt es vor jedem Update eine Sicherung (Sicherungen → Zurückholen).

## Was du dafür brauchst
Einmal **Entwickler einrichten.command** ausführen. Das richtet ein: Claude Code (mit Anmeldung),
den Ordner `~/Friday-Repo` und die GitHub-Anmeldung. Fehlt etwas, sagt die Liste es dir oben an.
Ohne diese Dinge schreibt Friday deinen Wunsch als fertigen Auftrag auf (**Auftrag kopieren**) –
den kannst du im Projekt-Chat an Claude geben.

## Grenzen
- Nur am Mac, auf dem Friday läuft (vom iPhone aus geht der Chat auch – gearbeitet wird am Mac).
- Claude Code verbraucht dein Claude-Abo bzw. Guthaben wie im Terminal.
- Große Umbauten über viele Funktionen gehören weiter in den Projekt-Chat; hier geht es um „diese eine Funktion“.
- Die Sperre gilt für Tippen und Klicken. Sagst du per Stimme „öffne das Lagezentrum“, geht es trotzdem auf.
- Läuft gerade ein anderer Pull-Request mit derselben Datei, kann es beim Übernehmen einen Konflikt geben –
  Friday sagt das dann und du verwirfst und schreibst den Wunsch neu.

Technik: `server/src/bearbeitung.js` (Routen `/api/bearbeitung/*`, Daten `server/data/bearbeitung.json`),
`dashboard/bearbeitung.js` + `bearbeitung.css`. Test: `node --test server/src/bearbeitung.test.js`.
