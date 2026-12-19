# Ingenieur-Werkstatt (v7.2.0)

Neu in der **Werkstatt-Zentrale**: der Reiter **🌉 Ingenieur** („Brücken“ auf dem iPhone).
Er stammt aus einem Beitrag im Beiträge-Repo (Nr. 22, „Universal Engineering Workshop“, Lizenz MIT) und wurde geprüft und angepasst.

## So startest du sie

Einfach sagen:

- „Friday, baue eine Hängebrücke über das Tal“
- „Friday, bau mir eine Bogenbrücke über den Main“
- „Friday, baue eine Fachwerkbrücke“
- „Friday, konstruiere eine hydraulische Metallpresse mit 2500 kN“
- „Friday, öffne die Ingenieur-Werkstatt“

Oder im Werkzeug-Menü: **Werkstatt-Zentrale → Ingenieur-Werkstatt**.

## Was sie kann

- **Brücken** in 4 Bauarten: Balken, Fachwerk, Hängebrücke, Bogen. Die Bauart erkennt Friday aus deinem Satz.
  Ansichten: Gesamtmodell, Tragwerk, Gründung (Pfeiler und Pfähle), Bewehrung, einfaches Konzept.
- **Hydraulische Metallpresse** als Baugruppe mit 16 Teilen: Presskraft, Hub und Tischgröße einstellbar.
  Export als **OBJ**, **STL**, **Stückliste (CSV)** und **Baugruppen-Daten (JSON)**.
- **Geländelinie** aus einer Karte (GeoJSON-Linie): Die Länge wird als Spannweite übernommen.
- **Maßzeichnung** als SVG und **Projektdatei** als JSON.
- 11 Objektarten insgesamt (Brücke, Gebäude, Auto, Flugzeug, Schiff, U-Boot, Turbine, Kran, Maschine, Werkzeug, Schraube) als einfache Konzeptform.
- Modell drehen (ziehen) und zoomen (Mausrad). Die Ansicht passt sich der Größe des Modells an.

## Wichtig

Das sind **Entwürfe**. Die Werkstatt rechnet **keine Statik**, keine Tragfähigkeit und gibt **keine Bau- oder Fertigungsfreigabe**.
Die „10 Fachrollen“ werden nur als Arbeitspakete vorbereitet, es laufen keine echten Agenten.

## Was beim Einbau geändert wurde

- Fehler behoben: Beim Umschalten auf „Brücke“ blieb die Presse stehen.
- Fehler behoben: „Metallpresse“ wurde als Brücke erkannt (wegen „tal“ in Me**tal**lpresse).
- Große Brücken wurden abgeschnitten, kleine waren winzig → Kamera passt sich jetzt an.
- Bei einer Brücke werden passende Startmaße gesetzt (80 m × 12 m).
- Im Friday-Fenster ohne eigenen Kopf und Titelbild, auf dem iPhone kommt das Modell zuerst.
- Ein fehlerhafter Test im CAD-Rechenkern repariert (jetzt 35 von 35 grün).

## Nativer CAD-Rechenkern (optional, für später)

Im Ordner `mac-agent/native-cad/` liegt der C++-Rechenkern (OpenCASCADE) aus dem Beitrag. Er baut echte STEP-Dateien (AP242).
Er ist **noch nicht mit Friday verbunden** und wird nicht automatisch gebaut. Bauen am Mac: siehe `mac-agent/native-cad/README.md`
(`./verify-macos.sh`, braucht Homebrew `cmake`, `opencascade`, `nlohmann-json`). STEP-Export geht in Friday weiterhin über CadQuery.

Cesium und OpenStreetMap für den Globus sind nicht Teil dieses Einbaus.
