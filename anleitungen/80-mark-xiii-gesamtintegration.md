# FRIDAY MARK XIII – Integrationsplan und Bestandsaufnahme

## Leitlinie

MARK XIII wird als Erweiterung des bestehenden FRIDAY MARK XII-Repositories gebaut. Die bestehende Anwendung bleibt erhalten. Entwicklung läuft zunächst ausschließlich im Branch `friday-mark-xiii`; `main` wird nicht verändert. Jede Stufe erhält Tests und eine Rückrollmöglichkeit.

## Bereits vorhandene Grundlagen (Repository-Stand 1.198.2)

| Bereich | Vorhandene Dateien / Funktionen | Noch offen |
|---|---|---|
| Kamera-Wache / Vision | `server/src/wache.js`, `dashboard/wache.js`, `dashboard/vision.js` | Vollständig lokale Modell- und Asset-Bereitstellung, Quellen-/Gerätekompatibilität, Einwilligungsverwaltung |
| Gesicht | `dashboard/face.js`, `dashboard/face2d.js` | Das ist Fridays animierter Avatar, keine biometrische Personenidentifizierung |
| Multi-KI | `server/src/ki-schwarm.js`, `ki-client.js`, `ollama.js` | Anbieter-Fallbacks, Offline-Verhalten und Kostenlimits systematisch testen |
| Welt-/Forschungsdaten | `lagezentrum.js`, `weltintelligenz.js`, `forschung.js`, `satelliten.js` | Quellen-Caching, Zeitstempel, Ausfallhinweise, Unsicherheitsbewertung |
| Agenten/Missionen | `agentenleitung.js`, `missionen.js`, `grossauftrag.js` | Durchgängige Rechteprüfung, Fehlerpfade und Wiederanlauf testen |
| Geräte | Apple-, Home-Assistant-, Hue-, Alexa- und TV-Module | Verfügbarkeit bei ausgeschaltetem Mac; sichere Fernzugriffe |
| Diagnose/Sicherheit | `systemarzt.js`, `syscheck.js`, `sicherheit.js`, `testlabor.js` | MARK-XIII-weite Prüfprofile und automatische Rückrolltests |
| Trading | `marktplus.js`, `revolut-x.js`, `revolut-x-bot.js` | Broker-Sandbox/Paper-Tests, Order-Idempotenz, Limits, Kill-Switch-Tests, Freigabestufen |
| Cockpit | `cockpit.js`, diverse `dashboard/cockpit-*.js` | Einheitliches MARK-XIII-Dashboard und Live-Status |

## Verbindliche Sicherheitsgrenzen

- Kamera-Zugriff nur auf ausdrücklich hinzugefügte, eigene oder autorisierte Geräte. Sichtbarer Kamerastatus und globaler Kamera-Stopp.
- Standard ist Erkennung ohne Identifizierung. Biometrische Wiedererkennung wird nicht aktiviert, solange eine geprüfte Rechtsgrundlage, ausdrückliche Einwilligung, lokaler Speicher-/Löschprozess, Zugriffsschutz und ein separater Sicherheitstest fehlen.
- Keine Emotionserkennung, keine Identifizierung unbekannter Personen und keine automatischen Zutrittsentscheidungen.
- Sensible Kamera- und Biometriedaten verlassen den Mac nicht. Externe Modell-CDNs werden für den Offline-Modus durch lokal versionierte, lizenzgeprüfte Assets ersetzt.
- Trading beginnt mit Beobachtung und Paper-Trading. Echtgeldorders nur mit expliziter Freigabe, harten Positions-/Tagesverlustlimits, idempotenter Order-ID und getesteter Notabschaltung. Automatischer Echtgeldhandel bleibt standardmäßig deaktiviert.
- Kritische Mac-, Smart-Home-, Kommunikations- und Finanzaktionen benötigen Freigaben.
- Öffentlich zugängliche Quellen werden mit Abrufzeit, Herausgeber und Unsicherheit angezeigt. Klassifizierte Informationen werden weder behauptet noch erschlossen, als wären sie verifiziert.

## Fehlerbehebungen aus dem Nutzerbericht

1. Lagezentrum: Cache mit TTL, stabile Sortierung, Quellenname und Abrufzeit.
2. Welt-Alarm: begrenzte Timeouts, Retry mit Backoff und klar gekennzeichnete Ersatzquelle.
3. iPhone-Weckruf: Zustelladapter (z. B. Pushover/ntfy/Telegram) mit Zustellstatus; kein stilles Erfolgsversprechen.
4. Mac-Abhängigkeit: Funktionen in lokale Mac-Aktionen und optionale entfernte Dienste trennen; sensible Daten bleiben lokal.
5. Folgefragen: Listen mit Abrufzeit/Version versehen und bei dynamischen Daten neu laden.
6. Routen: Zieladresse vor Start bestätigen.
7. KI-Guthaben: lokaler Fallback für definierte Offline-Funktionen; bei nicht unterstützten Fragen ehrlich „offline nicht verfügbar“ melden.

## Umsetzungsphasen

1. Bestandsaufnahme, Branch, Sicherheits- und Regressionstests.
2. Gemeinsame Status-/Ereignisverträge und MARK-XIII-API.
3. Kamera-Manager und Offline-Vision ohne Identifizierung.
4. Einwilligungs- und Profilverwaltung erst nach Datenschutz-/Sicherheitsprüfung.
5. Quellen-Caching, Qualitätsprüfung, Fallbacks und Briefing.
6. Sensor-/Geräteadapter und Mission Control.
7. Trading-Testlabor und Freigabehandel; Echtgeld-Automatik bleibt gesperrt.
8. Command Center, Performance-Messung, Dokumentation und Rollback.

## Status-API

`GET /api/mark13/status` liefert die vorhandenen Grundlagen, offene Phasen und Sicherheits-Gates. Der Status „grundlage“ bedeutet ausdrücklich nicht, dass die Funktion bereits vollständig integriert oder produktionsreif ist.


## MARK XIII – zusätzliche Echtgeld-Sperre (29.11.2026)
- Die Werkzeugausführung blockiert bekannte Broker-, Live-Order- und Überweisungs-Werkzeugnamen unabhängig von Autonomie-Stufe, Mission, Chat oder sonstigem Aufrufer.
- Markt-Radar und Markt-Radar Plus bleiben reine Analyse-/Papierhandelsfunktionen.
- Diese Sperre ist ein zusätzlicher Fail-closed-Schutz, keine Freigabe für Echtgeldhandel. Eine spätere Broker-Integration benötigt einen eigenen, separat geprüften Risikopfad, Limits, Kill-Switch, Paper-Trading-Nachweis und ausdrückliche Nutzerfreigabe.


## Mission-Control-Freigaben bei maximaler Autonomie
- Kritische Aktionen aus Missionen, Automationen und Modulen benötigen auch auf Autonomie-Stufe 3 weiterhin eine explizite Freigabe.
- Nichtkritische automatische Schritte können auf Stufe 3 weiterlaufen.
- Direkte, ausdrücklich vom Nutzer angeforderte Chat-Aktionen bleiben von dieser Automatik-Regel getrennt.
- Die Freigabe-Policy ist zustandsfrei testbar und wird zentral vom Kommando-Manager verwendet.


## MARK XIII – Mission Control und Freigabe-Schutz (29.11.2026)
- Ein Schritt mit offenen Freigaben kann nicht über Start, Weiter, Neustart, manuelle Ausführung oder Überspringen umgangen werden.
- Solange eine Freigabe offen ist, können die zugehörigen Schritte nicht ausgetauscht oder entfernt werden.
- Stoppen oder Löschen einer Mission bricht die zugehörigen offenen Genehmigungsanfragen ab; bei Ablehnung einer von mehreren Anfragen werden die übrigen Anfragen desselben Schritts ebenfalls abgebrochen.
- Die Missionsliste liefert zusätzlich einen Fortschrittsvertrag: Gesamtzahl, abgeschlossene Schritte, Prozentwert, laufende Schritte, wartende Freigaben und Fehler.
- Die Agenten-Zuweisung und die vorhandene lokale Aufgabenplanung bleiben erhalten; es wird kein paralleler zweiter Missions-Runner eingeführt.

## MARK XIII – direkte Revolut-X-Order-Sperre (29.11.2026)
- Der zentrale Werkzeug-Gateway blockiert bekannte Echtgeld- und Transfer-Werkzeugnamen vor der Ausführung – unabhängig vom Aufrufer.
- Die manuelle Revolut-X-Order-Vorbereitung und -Bestätigung liefern bis zur Sicherheitsfreigabe HTTP-Status 423 und senden keine Order.
- Der automatische Revolut-X-Bot ist am Start, im Tick und unmittelbar vor der Orderfunktion gesperrt. Ein gespeicherter „an“-Status wird beim Start deaktiviert.
- Reine Kursabfragen/Marktbeobachtung bleiben möglich. Diese Sperren sind keine Aussage über bereits bestehende Positionen oder Kontobewegungen; offene Positionen werden nicht automatisch verkauft.


## MARK XIII – ausdrückliche Kamera-Freigaben (29.11.2026)
- Jede neu hinzugefügte Kamera startet ohne Freigabe. Bereits gespeicherte Kameras werden beim Laden ebenfalls standardmäßig als nicht freigegeben behandelt, sofern kein explizites Freigabe-Flag gespeichert ist.
- Live-Bilder, Kamera-Statusmeldungen und Ereignisse werden serverseitig abgewiesen bzw. nicht verarbeitet, solange die Freigabe fehlt.
- Die Kamera-Wache bietet pro Kamera „Freigabe erteilen“ und „Freigabe entziehen“. Beim Entziehen werden Live-Bild und IP-Bildcache für diese Kamera verworfen.
- Das Starten der Kamera auf dem aktuellen Gerät ist eine ausdrückliche Nutzeraktion; nach der Browser-Kamerafreigabe erteilt Friday die lokale Gerätefreigabe. IP-Kameras benötigen eine separate Bestätigung in den Einstellungen.
- Das ist eine technische Einwilligungs-/Autorisierungsschranke innerhalb von Friday, keine Rechtsberatung und kein Ersatz für die Zustimmung weiterer betroffener Personen.
- Offline-Modell-Bundling, vollständige Gerätekompatibilität und Tests auf dem Mac/iPhone bleiben offen.


## MARK XIII – lokale Vision-Assets

Für die Kamera-Wache gibt es jetzt einen einmaligen Installer: 

```bash
bash scripts/install-vision-assets.sh
```

Er lädt die fest versionierte MediaPipe-Tasks-Vision-Laufzeit sowie EfficientDet-Lite0 und Lite2 herunter und legt sie unter `dashboard/vendor/` ab. Das Dashboard prüft zuerst diese lokalen Dateien und nutzt sie bevorzugt. Nur wenn das lokale Paket fehlt, greift es auf den bisherigen Online-Fallback zurück und zeigt diesen Zustand an. Nach erfolgreicher Installation werden Laufzeit, WASM und Modell vom Friday-Server geladen; die Kamerabilder werden weiterhin lokal im Browser ausgewertet und nicht an Google oder jsDelivr übertragen.

Der Installer benötigt für den einmaligen Download eine Internetverbindung. Der Offline-Betrieb ist erst nach erfolgreicher Installation und einem Test ohne Internet nachgewiesen. Die lokalen Vendor-Dateien werden nicht automatisch in Git eingecheckt.
