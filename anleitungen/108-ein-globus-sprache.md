# 108 · Ein Globus, alles per Sprache (ab v5.9.0)

Seit v5.9.0 gibt es im Welt-Bereich nur noch **den einen Globus (Weltgeschehen)**.
Osiris, Geo-Karte, Kontrollzentrum, Überwachungs-Zentrale, Gebiets-Wache, der
Dossier-Reiter und die Reiter-Leiste der Welt-Zentrale sind raus. Ihre Dateien
liegen in `extras/ausgebaut/` (mit Notiz, wie man sie zurückholt).

## Was du sagst

| Du sagst | Was passiert |
|---|---|
| „Friday, zeig mir, was in der Welt passiert“ | Die Nachrichten-Runde wie bisher |
| „Zeig mir die Schiffe / Schiffsdaten“ | Gleicher Globus, **nur** die Schiffe, keine Nachrichten |
| „Zeig mir die Satelliten und die ISS“ | Nur Satelliten + ISS, Friday sagt, wo die ISS gerade ist |
| „Zeig mir die Flugzeuge“ | Nur Flugzeuge |
| „Zeig mir Erdbeben / Feuer / Vulkane / Unwetter“ | Nur diese Ebene, Friday sagt die aktuelle Zahl |
| „Friday, starte Überwachung“ | Überwachungs-Rahmen auf dem Globus: „Von mir versteckt sich niemand. Was soll ich dir zeigen?“ |
| danach „Area 51“, „Pentagon“, „Eiffelturm“ … | Globus fliegt hin, Satellitenbild mit Aufnahmedatum, Akte mit öffentlichen Fakten, Friday liest vor |
| „Wie sah es vor einem Monat aus?“ | Vergleichsbild (Schieber zum Vergleichen), mit echtem Aufnahmedatum |
| „Zeig mir offizielle Dokumente“ | A4-Blätter: Grundgesetz, StGB, BGB, StVO, Menschenrechte, US-Verfassung … |
| „Grundgesetz Artikel 5“ / „StGB Paragraph 242“ / „such im BGB nach Miete“ | Friday blättert hin und markiert die Stelle farbig |
| „Beende die Überwachung“ / „Friday, schließen“ | Zurück zum normalen Globus |

## Ehrlich bleiben

- Satellitenbilder sind **nicht live**. Friday nennt immer das Aufnahmedatum
  (Esri World Imagery Wayback). Gibt es kein Bild zum gewünschten Datum, nimmt sie
  das nächstliegende und sagt das.
- Friday zählt keine Gebäude oder Flugzeuge und erfindet keine „Aktivitäten“. Sie sagt
  nur, was öffentliche Quellen (Wikipedia, Wikidata, OpenStreetMap) hergeben.
- Militär- und Sperrgebiete: nur Grundangaben, keine Bildanalyse.
- Dokumente sind echte, öffentliche Texte (gesetze-im-internet.de, Wikisource).

## Dokumente zu einem Ort (ab v5.9.1)

Ein Satz reicht: **„Friday, zeig mir offizielle Dokumente zur Area 51“** (oder zum World Trade Center, Pentagon,
Camp David, Fort Knox). Friday fliegt mit dem Globus hin, zeigt das Satellitenbild jetzt und früher mit Datum und
schlägt danach die echten Akten auf. Die passende Stelle ist markiert.

| Ort | Akte |
|---|---|
| Area 51 | CIA-Geschichte des U-2- und OXCART-Programms (1992, freigegeben 2013), Kapitel 2 und 6 |
| World Trade Center, Pentagon | 9/11 Commission Report, Kapitel 1 (govinfo.gov) |
| Camp David | Camp-David-Abkommen 1978 (Vereinte Nationen) |
| Fort Knox | Goldreserve-Bericht des US-Finanzministeriums |

Bei anderen Orten sagt Friday ehrlich, dass sie keine amtlichen Dokumente dazu hat. Sie erfindet keine.
Nach „zeig mir Area 51“ in der Überwachung reicht auch: „zeig mir die Akten“.

## Blättern und Übersetzen (ab v5.10.2)

- **Selbst blättern:** Pfeile ‹ › oben im Dokument, Pfeiltasten am Mac, am iPhone über das Blatt wischen.
- **Per Sprache:** „Friday, zeig mir Seite 6“, „Seite neun“, „nächste Seite“, „eine Seite zurück“, „erste Seite“, „letzte Seite“.
- **Übersetzen:** „Friday, übersetz mir das“ → die gezeigte Seite auf Deutsch. Beim Weiterblättern bleibt es Deutsch.
- **Immer Deutsch:** „Friday, immer auf Deutsch“ → jedes Dokument gleich auf Deutsch. Zurück mit „zeig Dokumente wieder im Original“.
- **Original:** Knopf „Original“ oben oder „zeig mir das Original“. Die Übersetzung macht Friday mit KI (braucht Guthaben); verbindlich ist immer das Original.
