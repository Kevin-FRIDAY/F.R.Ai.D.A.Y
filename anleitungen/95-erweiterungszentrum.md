# FRIDAY Erweiterungszentrum

Das Erweiterungszentrum verbindet bestehende FRIDAY-Fachmodule, statt parallele Menüpunkte oder doppelte Implementierungen anzulegen.

## Bereiche
- **Überwachungsmodus:** Lagezentrum, Lage Plus, Satelliten, Wache und öffentliche Daten.
- **3D-Werkstatt:** Werkstatt, 3D-Engine, Konstruktion, Bauvorlagen und Teilebank.
- **Handel:** Markt-Radar Plus, Handelslogik und Revolut-X-Anbindung. Der neue Risikorechner erstellt keine Orders.
- **Informationsintelligenz:** Forschung, Lernrecherche, Quellenprüfung und öffentliche Daten.
- **Systemintelligenz:** Cockpit, Systemarzt, Agent-Hub und Automationen.

„Vorhanden“ bedeutet, dass die zugehörigen Quellmodule in dieser Friday-Kopie liegen. Es garantiert nicht, dass optionale APIs, externe Konten, lokale CAD-Programme oder Geräte eingerichtet sind.

## Neue API-Endpunkte
Alle Endpunkte liegen hinter Fridays bestehender Authentifizierung:
- `GET /api/erweiterung/zentrum` – Übersicht der fünf Bereiche, Funktionen, Grenzen und Runtime-Status.
- `POST /api/erweiterung/plan` – strukturierter Fünf-Schritte-Arbeitsplan. Beispiel: `{"bereich":"werkstatt","ziel":"Turbinengehäuse mit Baugruppen planen","details":"Maße in mm, Ausgabe STEP"}`. Bereiche: `ueberwachung`, `werkstatt`, `handel`, `recherche`, `system`.
- `POST /api/erweiterung/handelsrisiko` – Positionsgröße, Stop-Verlust, Netto-Zielgewinn und Chance-Risiko-Verhältnis. Pflichtfelder: `kapital`, `risikoProzent`, `einstieg`, `stopp`, `ziel`; optional `gebuehrProzent`. Risiko höchstens 5 % des angegebenen Kapitals. Keine Order wird erstellt oder gesendet. Slippage, Steuern, Finanzierungskosten und Mindesthandelsgrößen sind nicht enthalten.

## Datenschutz und Freigaben
- Überwachung nur eigener Geräte, eigener Kameras, ausdrücklich freigegebener Systeme und rechtmäßig öffentlicher Daten.
- Keine heimliche Überwachung fremder Personen, kein Zugriff auf fremde Konten/Kameras und keine Personenidentifizierung auf Drittaufnahmen.
- Recherche bleibt auf rechtmäßig erreichbare Quellen beschränkt.
- Handelsaufträge benötigen eine separat eingerichtete und autorisierte Broker-Funktion sowie ausdrückliche Freigabe.
- Destruktive Systemänderungen brauchen Bestätigung und einen Rückweg.

## Testen
Im Ordner `server`: `node --test src/erweiterungszentrum.test.js` und anschließend `npm test`.
Die neuen Tests prüfen Bereichskatalog, Arbeitspläne, Eingabevalidierung sowie Long-/Short-Risikoberechnung. Ein vollständiger Integrationstest auf dem Mac mit den individuellen API-Zugängen bleibt zusätzlich erforderlich.


## Erweiterungen – Bauabschnitt 2
- `POST /api/erweiterung/werkstoff`: Materialbedarf für Quader und Zylinder aus Maßen in mm, Dichte in kg/m³, Verschnitt und €/kg. Liefert Volumen, Masse und Materialkosten. Keine CAD-Geometrie und keine Fertigungsfreigabe.
- `POST /api/erweiterung/quellenbewertung`: transparenter 0–100-Qualitätsindikator aus Primärquellenstatus, Alter, unabhängigen Bestätigungen und Metadaten. Kein Wahrheitsbeweis.
- `POST /api/erweiterung/lagevergleich`: vergleicht zwei Snapshots mit stabilen IDs, zählt neue/entfernte/geänderte Datensätze und ignoriert personenbezogene Feldnamen. Kein Personenabgleich.
- Der Handelsrechner weist das Chance-Risiko-Verhältnis jetzt auf Basis des Netto-Zielgewinns und des Stop-Verlusts einschließlich der Gebühren auf beiden Seiten aus.

## Dashboard
Das Erweiterungszentrum zeigt zusätzlich Formulare für Materialabschätzung, Quellenqualität und Snapshot-Vergleich. Die API-Aufrufe nutzen Fridays bestehende authentifizierte `window.Friday.api`-Schnittstelle. Alle neuen POST-Routen liegen hinter der vorhandenen `requireAuth`-Middleware.


## 3D-Werkstatt Plus – Bauabschnitt 3
- `GET /api/erweiterung/werkstoffkatalog`: Planungs-Richtwerte für zehn Metalle und Kunststoffe. Dichten und Preise sind Schätzwerte, keine verbindlichen Materialdaten.
- `POST /api/erweiterung/stueckliste`: Baugruppen-Stückliste mit Positionsnummern, Mengen, Einzel-/Gesamtmasse, Werkstoffgruppen und Kostenschätzung.
- `POST /api/erweiterung/zeichnung`: strukturierte Vorder-, Drauf- und Seitenansicht mit Maßangaben und optionaler Toleranz. Noch keine normgerechte Zeichnung und kein DXF-/STEP-Export.
- `POST /api/erweiterung/kollisionspruefung`: prüft bis zu 100 achsenparallele Begrenzungsboxen (AABB) auf Überschneidungen.
- `POST /api/erweiterung/bewegungspruefung`: berechnet eine konservative Hüllbox und Weglänge für eine lineare Bewegung eines quaderförmigen Körpers.
- Alle Endpunkte liegen hinter der vorhandenen Authentifizierung. Diese Vorprüfungen ersetzen keine vollständige CAD-, FEM- oder Maschinen-Sicherheitsprüfung.
