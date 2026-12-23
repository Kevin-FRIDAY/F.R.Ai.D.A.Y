# Das große Erweiterungspaket (v10.0.0)

15 Verbesserungen auf einmal. Manches war schon da und wurde nur erweitert – das steht jeweils dabei.

## 1. Schneller Start + Offline-Speicher
- Hängt das Netz (Mac schläft, Tailscale langsam), zeigt die App nach 2,5 Sekunden die gespeicherte Fassung statt einer weißen Seite.
- Wetter, Erinnerungen und deine Einstellungen werden zusätzlich gespeichert. So zeigt das iPhone sofort etwas, auch ohne Verbindung.
- Wartet ein offenes Fenster auf Daten, läuft oben im Fenster eine dünne Ladelinie.

## 2. Echtzeit-Antworten + Unterbrechen
- Während Friday denkt, läuft unten leise mit, was sie gerade schreibt (Live-Text). Danach liest sie wie gewohnt vor.
- Ausschalten: Einstellungen → „Live-Text beim Denken“.
- Unterbrechen gab es schon: einfach „Friday“ sagen oder auf den Kopf tippen.

## 3. Nacht-Check + Morgenbericht
- Um 5:15 Uhr prüft Friday sich selbst (Funktionstest, Speicher, Updates). Was kaputt war, wird nochmal getestet.
- Um 7:00 Uhr kommt eine Mitteilung – aber nur, wenn etwas wichtig ist (z. B. „Nur noch 8 GB frei“).
- Fragen: „Friday, was hast du heute Nacht gemacht?“

## 4. Test vor Update + automatisches Zurückspringen
War schon eingebaut: Nach jedem Update prüft Friday 90 Sekunden lang, ob alles läuft. Wenn nicht, springt sie auf die alte Version zurück. Neu: Der Morgenbericht sagt dir, wenn das passiert ist.

## 5. Design nach Tageszeit + flüssigere Fenster
- Abends (ab 18 Uhr) und nachts (21–6 Uhr) leuchtet Friday gedimmt, tagsüber normal.
- Ausschalten: Einstellungen → „Tag & Nacht automatisch“.
- Fenster blenden sanft ein (nicht im Leistungsmodus „Flüssig“).

## 6. Stimmung nach Tageszeit
Morgens spricht Friday lockerer und wärmer, spät abends ruhiger. Alarme und Warnungen bleiben immer ernst.

## 7. „Was Friday über mich weiß“
- Sag: „Friday, was weißt du über mich?“ oder ⌘K → „über mich“.
- Ein Fenster zeigt alles: Gedächtnis, Kurzzeit, Kennenlernen, Profil, Projekte, Gesprächsverläufe.
- 🗑 löscht einen Eintrag, „Alle löschen“ (zweimal tippen) einen ganzen Bereich.

## 8. Briefing, Abend und Woche
Briefing und Abend-Rückblick gab es schon. Neu: Sonntags um 19 Uhr kommt der **Wochenrückblick** (was du gemacht hast, Gewohnheiten, Termine der nächsten Woche). Fragen: „Wie war meine Woche?“ Einstellen im Abend-Rückblick.

## 9. Dokumente überall finden
„Friday, wo war nochmal mein Mietvertrag?“ – Friday sucht auf dem Mac und in deinen Dokumenten gleichzeitig.

## 10. Vorschläge aus Gewohnheiten
Machst du etwas an mehreren Tagen zur gleichen Zeit (z. B. jeden Morgen 7 Uhr Wetter fragen), schlägt Friday eine Automation vor. Du siehst sie unter Agenten-Vorschläge (🔁 Gewohnheiten) oder fragst: „Hast du Vorschläge?“ Nichts mit Geld, Nachrichten oder Schlössern.

## 11. ⌘K-Suche
Am Mac **⌘K** (Windows: Strg+K): alle Funktionen durchsuchen. Enter öffnet. Findet sie nichts, geht der Text als Befehl an Friday. 🎙 = sprechen.

## 12. Widget
Das iPhone-Widget (Scriptable, gab es schon) zeigt jetzt auch 🔒 Privatmodus, wer spricht, deine Serie 🔥 und den Nacht-Check 🌅.

## 13. Apple-Watch-Knöpfe
Eigene Knöpfe für die Uhr: „Friday, Uhr-Knopf hinzufügen: Licht aus“. Liste: „Welche Uhr-Knöpfe?“
Kurzbefehl „Friday Knöpfe“ in der Kurzbefehle-App:
1. „Inhalte von URL abrufen“ → `https://DEINE-ADRESSE/api/uhr/knoepfe` (mit Header wie bei den anderen Friday-Kurzbefehlen)
2. „Aus Liste auswählen“
3. „Inhalte von URL abrufen“ → `/api/siri` (POST, Text = Auswahl, quelle = uhr)
Antworten kommen als Mitteilung mit Vibration (Leise-Modus 🔕 gab es schon).

## 14. Mehrere Profile
- „Friday, hier ist Carla“ → Friday spricht Carla mit ihrer eigenen Anrede an, ihre Liste und Notizen bleiben in ihrem Profil, nichts landet in deinem Gedächtnis.
- „Wer spricht gerade?“ · „Ich bin wieder da“ → zurück zu dir (sonst automatisch nach 3 Stunden).
- Oben erscheint 👤 Carla – antippen schaltet zurück. Anrede einstellen: Wunschliste → Familie.

## 15. Privatmodus
- „Friday, Privatmodus an“ → nichts wird gespeichert: kein Verlauf, kein Gedächtnis, keine Datenbank. Nach 4 Stunden geht er von selbst aus.
- Oben erscheint 🔒 Privat – antippen schaltet ihn aus. Auch im Fenster „Was Friday über mich weiß“.
