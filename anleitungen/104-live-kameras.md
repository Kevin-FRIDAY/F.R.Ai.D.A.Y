# 104 · Live-Kameras auf dem Globus (ab v5.3.0)

Friday zeigt dir öffentliche Live-Kameras direkt auf dem Globus. Das sind Verkehrs- und Straßenkameras von
Behörden, zum Beispiel Caltrans in Kalifornien, VDOT in Virginia, MnDOT in Minnesota, Statens vegvesen in Norwegen
oder Hessen Mobil. Friday kennt rund 6.400 Kameras, auf dem Globus erscheinen davon etwa 320 als **grüne Punkte**.

Die Idee und der erste Code stammen aus Mira (`CODE-LIVE-KAMERA.md`). Für Friday wurde der Code neu aufgebaut,
sicherer gemacht und erweitert.

## Steuerung nur per Sprache

| Sprachbefehl | Was passiert |
| --- | --- |
| „Friday, zeig mir die Live-Kameras.“ | Der Globus öffnet sich und zeigt die grünen Kamera-Punkte. |
| „Zeig mir eine Live-Kamera in Seattle.“ | Friday fliegt hin, das Live-Bild schwebt als Karte ein. Das geht auch mit Kalifornien, Norwegen, Bali, Oslo und anderen Orten. |
| „Nächste Kamera.“ | Die nächste Kamera am selben Ort. |
| „Starte die Live-Kamera-Runde.“ | Alle 20 Sekunden eine Kamera aus einem anderen Land. |
| „Zeig mir eine Live-Kamera.“ | Irgendeine gute Kamera aus der Welt. |
| „Wie viele Live-Kameras gibt es?“ | Friday zählt die Kameras nach Ländern auf. |
| „Live-Kameras aus.“ oder „Friday, schließen.“ | Punkte und Live-Bild verschwinden. |

Du kannst auch einen grünen Punkt antippen, dann kommt das Live-Bild dieser Kamera.

„Öffne die Live-Kamera“ (Einzahl) öffnet wie bisher **deine eigene** Kamera in der Kamera-Zentrale.

## Gut zu wissen

- **Offline-Kameras:** Liefert eine Kamera gerade kein Bild, nimmt Friday von selbst die nächste in der Nähe.
  Das versucht sie bis zu drei Mal. Klappt es dann immer noch nicht, steht „Kamera gerade offline“ auf der Karte.
- **Kein Ton:** Verkehrskameras haben keinen Ton. Das Video läuft stumm, so stört es Fridays Stimme nicht.
- **iPhone:** Safari spielt die Kameras selbst ab. Am Mac in Chrome hilft die Bibliothek hls.js (liegt in `dashboard/vendor`).
- **Aktuell:** Friday holt die Kameraliste einmal am Tag neu. Eine Kopie liegt in `server/data/livecams.json`,
  damit es auch klappt, wenn GitHub mal hakt.

## Sicherheit und Grenzen

- Es sind nur **öffentliche Behörden-Kameras**: keine privaten Kameras, keine Gesichts- oder Personenerkennung,
  und nichts wird aufgenommen oder gespeichert.
- Friday reicht die Videos über den Mac durch (`/livecam/stream`). Jede Adresse ist dabei mit deinem
  `SESSION_SECRET` signiert und gilt 6 Stunden. Niemand kann Friday also als Umweg zu fremden Seiten benutzen.
- Dein Heimnetz, `localhost` und Tailscale-Adressen sind gesperrt. Das wird beim Verbinden geprüft, und auch jede
  Weiterleitung wird einzeln geprüft.
- Durchgereicht werden nur Video-Teile und Wiedergabelisten, keine Webseiten oder Skripte.

Quelle der Kameraliste: [Live Environment Streams](https://github.com/william-ricchiuti/Live-Environment-Streams).
Die Lizenz gibt der jeweilige Betreiber vor, sie steht auf jeder Karte unter „Kamera:“.
