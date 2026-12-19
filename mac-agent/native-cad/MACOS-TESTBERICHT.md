# Nativer CAD-Test auf macOS

## Lauf vom 19.12.2026

- Mac mit arm64, macOS 27.2.1, AppleClang 21.0.0, Node.js 24.18.0.
- Homebrew-Pakete CMake 4.5.1, Open CASCADE 7.9.3_1 und nlohmann-json 3.12.0 wurden für den lokalen Build installiert.
- Beide C++-Programme wurden mit CMake in einem separaten temporären Build-Verzeichnis kompiliert.
- CTest führte den STEP-Rundlauf eines 10 × 20 × 5 mm großen Quaders aus. Importierte Form, Volumen (1.000 mm³) und Abmessungen wurden geprüft.
- Der native Integrationstest prüfte sechs Grundkörper, eine positionierte Baugruppe, deren STEP-Export sowie den Export eines einzelnen Quaders. Der exportierte Quader wurde anschließend mit OCCT importiert. Der STEP-Header enthielt AP242.
- Der gesamte Node-Testlauf der Werkstatt und des CAD-Moduls ergab 35 bestandene und einen fehlgeschlagenen Test. Ein Hosttest erhielt ungültiges JSON aus seiner Testausgabe. Der Lauf ist deshalb noch nicht vollständig erfolgreich.

## Änderungen und Grenzen

Die STEP-Parameter werden nach der Initialisierung des Writers gesetzt. Der Worker unterdrückt OCCT-Transferstatistiken auf dem JSON-Ausgabekanal. Der Smoke-Test kann zusätzlich einen vorhandenen Quader als STEP-Datei einlesen.

Eine Verbindung zur produktiven Friday-Installation wurde weder eingerichtet noch getestet. Die vollständige Einbindung in den Friday-Server bleibt offen. Browser-/GPU-Abnahme, Hardwaretests und eine vollständige Fertigungsfreigabe sind ebenfalls offen. Es wurden keine Build-Binärdateien eingecheckt.

## Wiederholung

Im CAD-Verzeichnis mit installierten Voraussetzungen `./verify-macos.sh` ausführen. Für einen separaten Build CMake mit den Homebrew-Präfixen für Open CASCADE und nlohmann-json konfigurieren, bauen und `ctest --output-on-failure` ausführen. Für den Node-Integrationstest `FRIDAY_CAD_WORKER` auf das gebaute Worker-Programm setzen. Das Programm `friday_occt_smoke` muss im selben Verzeichnis liegen.

## Nachtrag Friday v7.3.0 (19.12.2026)

Der eine rote Hosttest lag am Test selbst: Die Testausgabe endete mit `'\\n'` (Backslash und n als Text) statt einem echten Zeilenumbruch, darum kam „ungültiges JSON“. Korrigiert, jetzt 35 von 35 Node-Tests grün (ohne nativen Integrationstest, der den gebauten Worker braucht). Der Ordner liegt in Friday unter `mac-agent/native-cad/` und ist noch nicht mit dem Friday-Server verbunden.
