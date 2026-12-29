# Friday erkennt Stimmen (v17.0.0)

Friday hört jetzt, **wer** gerade spricht: du als Besitzer, deine Frau, deine Familie – und sie merkt, wenn eine Stimme fremd ist.

## Einmal einrichten

1. Werkzeug-Menü → **Du & Friday** → **Stimm-Erkennung**.
2. Auf **⬇ Stimm-Modell einrichten** tippen (einmalig ca. 28 MB, landet in `~/Friday-Modelle/stimme`).
3. Deine eigene Stimme anlernen – entweder
   - per Sprache: **„Friday, lern meine Stimme“** und dann noch zwei Sätze sagen, oder
   - im Fenster: Name eintragen, Rolle **Besitzer**, Häkchen setzen, **Aufnehmen** und drei Sätze vorlesen.

## Familie anlernen

- **„Friday, lern die Stimme meiner Frau“** → deine Frau sagt selbst z. B. „Hallo Friday, ich bin Carla“ → Friday fragt sie, ob sie sich die Stimme merken darf → sie sagt **„Ja“**.
- Oder im Fenster mit Rolle **Familie** – die Person liest die drei Sätze selbst vor.
- Familienmitglieder bekommen automatisch ihr eigenes Familien-Profil (eigene Liste, eigene Erinnerungen).

## Wenn jemand Fremdes spricht

Friday: *„Oh, Boss, diese Stimme kenne ich nicht. Hallo, wer sind Sie?“*
Die Person: *„Ich bin die Schwester.“* (oder „Ich bin Lisa“, „Lisa, Kevins Schwester“ …)
Friday: *„… Darf ich mir deine Stimme merken?“* → **Ja**: gespeichert, danach erledigt Friday die ursprüngliche Frage. **Nein**: nichts wird gespeichert, Friday fragt diese Stimme eine halbe Stunde nicht mehr.

Du kannst auch für die Person antworten („Das ist meine Schwester Lisa“) – das **Ja** muss sie aber selbst sagen.

Seit v17.3.1 fragt Friday nur noch, wenn
- jemand wirklich mit ihr spricht (gesagt, nicht geklickt), und zwar einen ganzen Satz (mindestens 3 Wörter),
- die Stimme **klar** fremd klingt (knapp daneben, z. B. du mit anderem Mikrofon: kein Nachfragen),
- in der letzten halben Stunde noch keine Frage kam (egal von welcher Stimme).

Kommt auf „Wer sind Sie?“ keine Vorstellung (zum Beispiel weil der Fernseher weiterredet), sagt Friday nur „Okay.“ und hört auf. Den Satz davor führt sie dann nicht aus. Ihre eigene Stimme und der Nachhall danach zählen nie als Stimmprobe.

## Was wer darf

- 👑 **Besitzer** (du): alles wie bisher.
- 🏠 **Familie** (Frau, Schwester, Bruder, Eltern, Kinder …): eigenes Familien-Profil.
- 🛋 **Gast** und **unbekannte Stimmen**: nur, was im Gäste-Modus erlaubt ist (Licht, Musik, Wetter, Wissen) – nichts Privates von dir.
- Rolle ändern, umbenennen, löschen: im Fenster Stimm-Erkennung.

## Sprachbefehle

- „Friday, wer spricht gerade?“
- „Friday, welche Stimmen kennst du?“
- „Friday, vergiss die Stimme von Lisa“ (nur der Besitzer)
- „Friday, frag nicht mehr nach fremden Stimmen“ / „Friday, frag wieder nach fremden Stimmen“
- „Friday, Stimm-Erkennung aus / an“

## Datenschutz

- Es wird **kein Ton gespeichert**. Aus dem gesprochenen Satz macht Friday auf dem Mac einen Zahlen-Abdruck (192 Zahlen) und verwirft den Ton sofort.
- Die Abdrücke liegen verschlüsselt in `server/data/stimm-haushalt.bin` (nur für deinen Mac-Benutzer lesbar).
- Gespeichert wird eine Stimme nur, wenn die Person selbst zustimmt.
- Das Stimm-Modell (CAM++ von 3D-Speaker, Apache-2.0) läuft mit sherpa-onnx komplett auf deinem Mac, ohne Internet.

## Gut zu wissen

- Am Mac hält Friday dafür das Mikrofon offen und merkt sich nur die letzten Sekunden im Browser. Auf dem iPhone nimmt sie den Satz, den das Whisper-Ohr gerade gehört hat.
- Erkennt Friday dich mal nicht (Erkältung, anderes Mikrofon): im Fenster bei deinem Namen auf 🎙 tippen und nachschärfen, oder die **Strenge** etwas runter stellen. Sehr sichere Treffer schärfen Friday von selbst nach.
