# Welt-Ämter: öffentliche Daten von Behörden weltweit (ab v15.6.0)

Friday holt jetzt echte, öffentliche Daten von Ämtern und Messnetzen aus der ganzen Welt – mit Standorten auf einer Karte.
Alles ist **kostenlos**, braucht **kein Claude-Guthaben** und **keinen Schlüssel**. Jede Antwort nennt ihre Quelle.

## So öffnest du es

- Werkzeug-Menü → **Welt** → **Öffentliche Daten** → Reiter **Welt-Ämter**
- oder sag: „Friday, öffne die Amtsdaten“

## Was du fragen kannst

| Quelle | Beispiel | Woher die Daten kommen |
|---|---|---|
| 🛰️ Orts-Check (alle Ämter) | „Was sagen die Ämter über Lissabon?“ | Luft, Boden, Fluss, Erdbeben, Meer auf einmal |
| 🌿 Tiere & Pflanzen | „Welche Fische gibt es in Hamburg?“, „Vögel bei Kapstadt“ | GBIF (Netz der Staaten) + iNaturalist |
| 🌳 Bäume | „Welche Bäume stehen am Alexanderplatz in Berlin?“ | Baumkataster der Städte (OpenStreetMap) |
| 🏞️ Flüsse | „Wie viel Wasser führt der Nil bei Kairo?“ | Copernicus GloFAS (EU-Hochwasserdienst) |
| 🪨 Boden & Erde | „Wie ist der Boden in Potsdam?“ | ISRIC SoilGrids (Welt-Bodenkarte) |
| 🌬️ Luft | „Wie sind die Luftwerte in Delhi?“ | Copernicus CAMS (EU) |
| 🌊 Meer | „Wie hoch sind die Wellen vor Sylt?“ | Copernicus Marine |
| 🌋 Erdbeben | „Gab es Erdbeben in der Nähe von Istanbul?“ | USGS (US-Geologiebehörde) |
| 🏭 Kraftwerke | „Welche Kraftwerke gibt es bei Cottbus?“ | Kraftwerksdaten in OpenStreetMap |
| 🔌 Stromnetz & Kabel | „Zeig mir das Stromnetz in Hannover“ | Netzbetreiber-Daten in OpenStreetMap |
| 🌐 Seekabel | „Welche Seekabel kommen in Marseille an?“ | TeleGeography Submarine Cable Map |
| 🏗️ Baustellen | „Was wird gerade gebaut in München?“ | OpenStreetMap |
| 🦌 Schutzgebiete | „Welche Schutzgebiete gibt es bei Rügen?“ | Daten der Naturschutzbehörden (OpenStreetMap) |

Ohne Ortsangabe nimmt Friday deinen eingestellten Ort. Schiffe, Flugzeuge, Satelliten, Feuer, Vulkane und Unwetter
siehst du weiterhin live auf dem Globus im Lagezentrum.

## Gut zu wissen

- Es gibt nicht „ein Amt für alles“: Friday nutzt die großen offenen Sammelstellen, in die Behörden weltweit liefern.
  Wo ein Amt seine Daten nicht offen teilt (z. B. Baugenehmigungen), kann Friday sie auch nicht zeigen.
- Flüsse, Luft und Meer sind Messungen plus Modell (Copernicus) – sehr genau, aber keine amtliche Warnung.
  Für Warnungen in Deutschland gibt es NINA und die Pegel.
- Keine Daten über einzelne Personen.

## Standort-Prüfung beim Bauen (ab v15.7.0)

Bevor Friday im Lagezentrum eine Brücke, Seilbahn oder ein Hochhaus baut, prüft sie die Stelle mit diesen Daten:

- **Seltene Arten**: Gibt es an der Bauachse Funde von Arten auf der Roten Liste (z. B. eine bedrohte Fischart)?
- **Boden**: Ist der Boden an den Fundamenten zu weich (Torf, Schlamm, weicher Ton)?
- **Schutzgebiet**: Liegt die Stelle in einem Nationalpark oder Naturschutzgebiet?

Ist die Stelle schlecht, sagt Friday zum Beispiel: „Boss, an der Stelle kann ich nicht bauen, weil dort eine seltene
Fischart lebt. Ich gehe 100 Meter weiter nach Norden, da ist es besser.“ Sie probiert 100, 200 und 300 Meter zu beiden
Seiten (bei einer Brücke am Ufer entlang) und baut an der ersten guten Stelle. Auf der Karte siehst du die alte Stelle
rot mit dem Grund und einen grünen Pfeil zur neuen. Findet sie nichts Besseres, warnt sie und baut trotzdem zum Ansehen.

Das ist eine Vorprüfung aus offenen Daten, kein Gutachten und keine Baugenehmigung.
