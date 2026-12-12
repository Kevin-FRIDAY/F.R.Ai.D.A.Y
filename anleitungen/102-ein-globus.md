# 102 · Ein Globus für alles (ab v4.2.0)

> **Stand v5.9.0:** Die Reiter und Zentralen auf dieser Seite gibt es nicht mehr. Siehe [108 · Ein Globus, alles per Sprache](108-ein-globus-sprache.md).

## Steuerung per Sprache (ab v4.5.0)

Friday erkennt per Sprache, welche Funktion gemeint ist – die Oberfläche erscheint
direkt am oder im zentralen Globus:

| Sprachbefehl | Funktion |
| --- | --- |
| „Friday, überwache mein Grundstück.“ | Überwachungsfunktionen öffnen (Zentrale als Schwebefenster am Globus). |
| „Zeig mir die Lage in Deutschland.“ | Lagezentrum öffnen (Globus fliegt zum Land, Lage-Karte). |
| „Analysiere diesen Flughafen.“ | Geo- und Standortanalyse öffnen (Geo-Karte am Globus). |
| „Aktiviere meine Sicherheitsregeln.“ | Kontrolle öffnen (Sicherheitsregeln im Kontrollzentrum). |
| „Was passiert gerade in meiner Umgebung?“ | Wache und Lageinformationen öffnen (Gebietswache-Bericht am Globus). |

Alle bisherigen Funktionen und Einstellungen bleiben erhalten – nichts wurde entfernt.
Die Oberflächen erscheinen direkt am oder im Globus, und **nach Abschluss kehrt Friday
zur zentralen Globusansicht zurück**: Schließt man ein Schwebefenster (z. B. die
Überwachungs-Zentrale), landet man wieder beim Globus statt auf einer leeren Seite.
Läuft gerade die schwebende Welt-Runde, weicht sie zurück, wenn die Überwachung
geöffnet wird – die Bühne gehört dann der Überwachung.

Seit **v4.2.0** gibt es nur noch **einen Globus** – das Weltgeschehen. Alles, was mit
Welt, Karte, Überwachung, ISS und Wetter zu tun hat, läuft in diesem einen Globus.
Es gibt keine getrennten Ansichten mehr, die einander wegdrücken.

## Was welcher Befehl macht

| Befehl | Was passiert |
| --- | --- |
| „Zeig mir, was in der Welt passiert" | Globus öffnet sich, die schwebende Welt-Runde fliegt von Brennpunkt zu Brennpunkt (Schlagzeilen, Bilder, Videos). |
| „Starte die Überwachung" | Derselbe Globus öffnet sich, die Überwachungs-Zentrale liegt als **Schwebefenster über dem Globus**. Der Globus bleibt sichtbar. |
| „Zeig mir die ISS" | Derselbe Globus fliegt zur aktuellen ISS-Position und blendet eine **ISS-Karte** ein: Höhe, Tempo, Position (Quelle: wheretheiss.at). Die ISS-Markierung auf der Karte leuchtet auf. |
| „Wie ist das Wetter in Dubai?" | Derselbe Globus fliegt nach Dubai und blendet eine **Wetter-Karte** ein: aktuelle Temperatur, Wind und 3-Tage-Vorausschau (Quelle: open-meteo.com). Friday sagt das Ergebnis zusätzlich. |

Die Überwachung, ISS- und Wetter-Karten nutzen alle dieselbe schwebende Karten-Optik
wie die Welt-Runde – eine Szene, die über den Globus gelegt wird.

## Flüssiger Ablauf (ab v4.6.0)

- Friday lädt die Lagedaten **schon während des Flugs** zum nächsten Land – die Karte
  erscheint direkt nach der Landung, ohne Wartezeit.
- Die **Medien der nächsten Szene werden vorgeladen**: Bilder und Videos sind sofort da,
  statt leer aufzuploppen.
- Karten und Medien laufen auf **eigenen Grafik-Layern** (transform/opacity) – das
  Ein- und Ausfliegen bleibt auch auf dem Handy ruckelfrei.
- Der Kartenstart schließt nahtlos an das Ende des Globus-Flugs an.

## Nichts über dem Globus (ab v4.9.0)

- Solange der Globus offen ist, gilt **immer das Vollbild**: Kopfzeile, Suche,
  Legende, Ticker, Brennpunkt-Reiter und Zoom-Knöpfe sind weg – nur Globus (und
  schwebende Karten, wenn eine Runde läuft).
- Die **WELT-ZENTRALE-Leiste verschwindet** mit. Maus oder Finger an den **oberen
  Rand** holt sie kurz zurück (Reiter, Welt-Runde, Schließen) – danach legt sie sich
  wieder weg. **Esc** beendet weiterhin.
- Wählt man ein Land (z. B. „Zeig mir die USA“), erscheint wie gewohnt die
  Detailansicht mit Nachrichten am Globus; zurück zur Welt → wieder volle Bühne.

## Satelliten-Ansicht und volle Bühne (ab v4.8.0)

- Der Globus zeigt jetzt **echte Satellitenbilder** (Esri World Imagery) unter den
  Vektor-Ebenen – Grenzen, Marker, ISS und Co. liegen weiter oben. Wer die alte
  Zeichnung zurückwill: In der Konsole `localStorage.setItem("friday_globesat", "0")`
  setzen (und einmal neu laden).
- Im Vollbild (Welt-Runde, ISS-, Wetter-Karte) füllt der Globus **wirklich die ganze
  Bühne** – ohne Rand und ohne Brennpunkt-Reiter („Welt", „Rotes Meer" …).
- **Nachrichten laufen nur noch auf Wunsch**: Das Öffnen des Globus (z. B. „Starte
  Überwachung") startet **keine** Nachrichten-Runde mehr und liest nichts vor. Die
  Runde mit Vorlesen beginnt nur bei „Zeig mir, was in der Welt passiert", „Zeig mir
  die USA“ & Co. oder über den **Welt-Runde-Knopf**.

## Noch aufgeräumter (ab v4.7.0)

- Friday nennt das Land **nur einmal am Anfang** („Deutschland. …“) – danach liest sie
  nur noch die Schlagzeilen, solange sie im Land bleibt.
- **Bilder und Videos gibt es nur in der ersten Szene eines Landes** – richtig groß über
  die Bühne. Danach bleiben nur die Schlagzeilen, die Friday vorliest.
- Die **Vor/Zurück-Knöpfe sind weg** und die **Land-Tafel oben ist weg** – nur noch
  Globus und Karten. Pause (⏸) und Beenden (✕ bzw. **Esc**) bleiben; mit den
  Pfeiltasten lässt sich unsichtbar weiterblättern.

## Steuerung

- **Esc** oder **✕** beendet die Runde/die Karte.
- **Leertaste** pausiert (bei der Welt-Runde).
- Startet eine Welt-Runde, weicht das Überwachungs-Fenster zurück, damit die Karten
  frei über dem Globus schweben.

## Technische Hinweise

- Neu: Aktion `wetter_ort:<Ort>|<Breite>|<Länge>` vom Server (Offline-Schnellbefehl
  und Claude-Werkzeugschleife), damit der Globus zum Ort fliegen kann.
- Der Globus bleibt beim Öffnen der Überwachung offen (`weltzentrale.js` schaltet
  ihn nicht mehr ab; `ueberwachung-fenster.js` öffnet ihn mit).
- Service-Worker-Cache: `friday-v280` (vorher `friday-v279`). Zusätzlich wird
  `lage-immersiv.js` jetzt im Vorcache gehalten – war vorher versehentlich nicht
  in der Cache-Liste, weshalb Handys teils eine alte Fassung zeigten.

## Wenn etwas alt aussieht

1. Friday-Update ausführen (System-Zentrale → Update, muss **4.2.0** zeigen).
2. Browser/App einmal komplett schließen und neu öffnen, damit der neue
   Service-Worker `friday-v280` lädt.
3. Auf dem iPhone nötigenfalls: PWA entfernen und neu hinzufügen oder Safari-
   Website-Daten löschen.

## v5.0.0 – Globus repariert, Bilder statt Text, Stimme ohne Stottern

- **Satelliten-Ansicht neu:** Die schwarzen Keile kamen von drei Fehlern: Die Kachel-Spalten waren
  um 180° verschoben (über Europa lag Ostasien), jede Kachel wurde als ein einziges Parallelogramm
  gespannt (auf der Kugel sind es Trapeze → Lücken), und im Vollbild stimmte der Maßstab nicht.
  Jetzt wird jede Kachel in kleine Zellen geteilt, nur der sichtbare Ausschnitt wird geladen, und
  solange eine feine Kachel fehlt, springt die gröbere ein.
- **Länder-Namen:** Der Punkt eines Landes verdeckt den Namen nicht mehr (Name rückt darunter,
  sonst darüber/daneben). Namen überlappen sich nicht mehr – wichtige zuerst, der Rest bleibt weg,
  bis man näher heranzoomt.
- **Welt-Runde:** Keine Schlagzeilen-Texte mehr auf den Karten, Friday liest sie ja vor. Jede
  Meldung bekommt Bilder/Videos (Nachrichtenbilder, sonst Länder-Fotos). Am Mac läuft das Video
  stumm mit, am iPhone erscheint ein Vorschaubild (Tippen spielt es mit Ton ab und hält die Runde an).
- **Stimme:** Die nächste Schlagzeile kommt erst, wenn Friday ausgeredet hat. Vorher wurde alle
  7,5 Sekunden weitergeblättert und die laufende Ansage abgewürgt. Am iPhone geht das Mikrofon
  zwischen den Schlagzeilen nicht mehr an und aus.
- Service-Worker-Cache: `friday-v290`.

## v5.1.0 – Keine Leiste mehr im Vollbild (PR #226)

- Die WELT-ZENTRALE-Leiste ist im Vollbild ganz weg (kein Hereinschieben am oberen Rand mehr).
  Weltgeschehen, Lage und Überwachung laufen per Sprache.
- Überwachungs-Ansagen sagen ehrlich, dass es öffentliche Lage- und Ereignisdaten sind.
- Service-Worker-Cache: `friday-v291`.

## v5.2.0 – Lagezentrum nur per Sprache

Im Vollbild gibt es keine Knöpfe, Symbole oder Leisten mehr (auch keine Pause/✕-Leiste, keine
Zoom-Knöpfe, keine Lagebild-Kacheln, keine LIVE-/Quellen-Schilder). Alles geht per Sprache:

| Sagen | Was passiert |
|---|---|
| „Friday, starte Weltrunde“ / „Zeig mir, was in der Welt passiert“ | Globus im Vollbild, Runde mit schwebenden Bildern/Videos, Schlagzeilen werden vorgelesen |
| „Pause“ / „Mach weiter“ | Runde anhalten / fortsetzen |
| „Weiter“ / „Zurück“ | nächste / vorige Meldung |
| „Zoom rein“, „näher ran“ / „Zoom raus“, „weiter weg“ / „Zeig mir die ganze Welt“ | Globus zoomen |
| „Beende die Weltrunde“ | Runde aus, Globus bleibt |
| „Friday, schließen“ / „Schließ das Lagezentrum“ / „Zurück zum Start“ | Lagezentrum zu |

Still als Rückfall: Esc schließt, Leertaste = Pause, Pfeiltasten = blättern, Mausrad bzw. zwei
Finger zoomen. Service-Worker-Cache: `friday-v292`.

## v5.3.1 – Satellitenbild sitzt wieder genau, Globus hängt nicht mehr

- Am Retina-Mac lag das Satellitenbild doppelt so groß und verschoben neben dem Globus. Ursache:
  Die Bild-Ebenen (Satellitenbild, Live-Kameras, Schiffe, Flugzeuge, Satelliten) haben ihre Lage
  über Werte bestimmt, die es beim Globus gar nicht gibt. Jetzt messen sie die echte Lage des
  Globus und passen auch im Vollbild genau darauf.
- Hänger beim Drehen: Das Satellitenbild wurde in über 4000 Stücken pro Bild gemalt. Jetzt richtet
  sich die Stückzahl nach der Größe auf dem Bildschirm (etwa ein Drittel), höchstens 1,5-fache
  Schärfe, und Maus/Trackpad zeichnen nur noch einmal pro Bild neu.
- Service-Worker-Cache: `friday-v294`.

## v5.3.2 – Globus noch flüssiger, „Friday, schließ den Globus“

- Beim Drehen und Zoomen malt Friday das Satellitenbild gröber (halb so viele Bildstücke) und zeichnet
  es eine Viertelsekunde nach dem Stillstand scharf nach. Die Rechnung für die Kugel ist schneller.
- Die schwebenden Bild-Karten der Welt-Runde haben keinen Weichzeichner mehr dahinter (der musste
  über dem drehenden Globus in jedem Bild neu gerechnet werden).
- Schließen per Sprache versteht jetzt mehr: „Friday, schließ den Globus“, „schließt den Globus“,
  „mach das Lagezentrum aus“, „mach den Globus zu/weg“, „kannst du den Globus schließen“, „Globus aus“.
- Service-Worker-Cache: `friday-v295`.

## v5.3.3 – keine dunklen Rechtecke mehr im Satellitenbild

- Kevins Video vom Mac: über Kanada/Alaska hingen dunkle Rechtecke im Globus. Dort fehlte das
  Satellitenbild (eine Kachel kam leer an oder eine Zelle am Rand wurde ausgelassen).
- Jetzt malt Friday zuerst eine grobe Grundschicht für die ganze sichtbare Kugel und die feinen Kacheln
  darüber. Fehlt eine feine Kachel, sieht man dort ein etwas unschärferes Bild statt eines Lochs.
- Zellen am Kugelrand werden nicht mehr weggelassen, sondern bis an den Rand gemalt.
- Service-Worker-Cache: `friday-v296`.
