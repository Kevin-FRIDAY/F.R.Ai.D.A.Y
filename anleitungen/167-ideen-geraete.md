# Aus dem Ideen-Tresor: Shelly, eigene Sensoren, Paperless, Bild-KI, Brief-Scanner (v13.10.0)

Damit sind alle 33 Ideen aus dem Bauplan eingebaut. Im Bauplan stehen jetzt 12 neue Ideen.

Die Geräte richtest du im Fenster **Verbindungen** ein (Schlüssel und Passwörter nie im Chat posten).

| Verbindung | So geht's | Dann sag … |
|---|---|---|
| 🔌 **Shelly-Steckdosen** | „Shelly PC ist 192.168.178.50“ sagen oder im Fenster „PC=192.168.178.50, Waschmaschine=…“ eintragen. Die Adresse steht in der Shelly-App unter Gerät → Geräteinformationen. Läuft nur im eigenen WLAN, ohne Cloud. | „Wie viel Strom zieht der PC?“, „Zeig mir die Stromfresser“, „Schalte den PC aus“ |
| 📡 **Eigene Sensoren (MQTT)** | Am Mac im Terminal `brew install mosquitto` und `brew services start mosquitto`, dann `127.0.0.1:1883` eintragen. ESP32, Tasmota oder Zigbee2MQTT schicken ihre Werte dorthin. | „Wie warm ist es im Keller?“, „Wie feucht ist es im Bad?“, „Zeig alle Sensorwerte“. Öffnet sich ein Briefkasten- oder Tür-Sensor, kommt eine Mitteilung. |
| 🗂️ **Paperless-ngx** | Adresse (z. B. `http://127.0.0.1:8000`) und API-Token (Paperless → Mein Profil → API-Token). | „Zeig mir die letzte Stromrechnung“, „Such den Mietvertrag“ |
| 🎨 **Bild-KI am Mac** | Draw Things (App Store, kostenlos) → Einstellungen → HTTP-Server an (Port 7860), dann `http://127.0.0.1:7860` eintragen. | „Mal mir einen Drachen über Hamburg“ – das Bild liegt im Archiv unter Bilder. Englische Beschreibungen klappen meist besser. |

## Brief-Scanner (ohne Einrichtung)

1. Tipp auf den Foto-Knopf ◉ und fotografier den Brief (gerade von oben, gutes Licht).
2. Sag oder schreib dazu **„Scan den Brief“**.
3. Friday liest Absender, Betreff, Frist und Betrag, legt das Foto im Archiv unter Dokumente → Briefe ab und erinnert dich **3 Tage vor der Frist** und am Tag selbst.

Danach: „Welche Fristen habe ich?“, „Brief vom Finanzamt ist erledigt“. Zum Lesen braucht Friday Claude (kostet ein wenig Guthaben). Antworten an Behörden schreibst und schickst du selbst.
