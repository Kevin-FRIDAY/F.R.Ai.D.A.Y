# Mac-Ohr ohne Browser (v18.3.0)

Friday hört jetzt **direkt über das Mikrofon deines Macs** auf „Friday“ – auch wenn Safari zu ist. Sie antwortet dann mit der **Mac-Stimme** aus den Lautsprechern.

## So geht's
- Einfach sagen: **„Friday, wie wird das Wetter?“** – der Mac antwortet laut.
- Nur **„Friday“** sagen → sie fragt „Ja, Boss?“ und hört 9 Sekunden auf deinen Befehl.
- Nach einer Antwort darfst du kurz **ohne „Friday“ nachfragen** (so lange wie „Nachhören nach Friday …“, Standard 10 Sekunden). Das zählt aber **nur mit deiner eigenen Stimme** (wenn sie unter „Stimmen“ gespeichert ist) und **höchstens zweimal hintereinander**. Danach wieder mit „Friday“.
- **„Friday, stopp“** → sie hört sofort auf zu reden. **„Danke“** beim Nachfragen → „Gern, Boss.“ und Schluss.

## Was du sehen musst
Zeigt die Antwort etwas (Globus, Fenster, Kurse …), erscheint das im offenen Friday am Mac. Ist keins offen, **öffnet sich Friday am Mac im Browser** und zeigt es dort (wie bei der Apple Watch). Oben steht dann „👂 Am Mac gehört: …“.

## Kein Doppel-Hören
- Ist Friday **im Browser am Mac offen** und hört selbst zu (vorne oder mit „Auch im anderen Tab zuhören“), **pausiert das Mac-Ohr** und gibt das Mikrofon frei. Machst du Safari zu, hört nach spätestens 15 Sekunden wieder das Mac-Ohr.
- Hast du im Browser „Auf Friday hören“ ausgeschaltet, bleibt auch das Mac-Ohr still.
- Kommt derselbe Befehl gleichzeitig übers iPhone, macht Friday ihn nur einmal.

## Ein- und ausschalten
Einstellungen → Stimme & Hören → Zuhören → **„Mac-Ohr ohne Browser“**. Darunter steht, was es gerade macht (hört, pausiert, Fehler).

## Was du brauchst
- **Whisper auf dem Mac** (hast du schon: „extras-installieren.sh“). Das Mac-Ohr nutzt das ffmpeg aus diesen Werkzeugen.
- Beim ersten Mal fragt der Mac vielleicht: **„node“ möchte auf das Mikrofon zugreifen → Erlauben**.
- Steht in den Einstellungen „Das Mikrofon liefert nur Stille“ oder „Der Mac lässt Friday nicht ans Mikrofon“: Systemeinstellungen → **Datenschutz & Sicherheit → Mikrofon** → „node“ (oder „ffmpeg“) einschalten, dann Friday neu starten („Friday stoppen“ / „Friday starten“).

## Gut zu wissen
- Während Friday spricht, hört das Mac-Ohr nicht zu (sonst hört sie sich selbst). Unterbrechen geht darum mit „Friday, stopp“ erst nach dem Satz – oder im Browser.
- Mitgeschnitten wird nichts: Der Ton bleibt nur kurz im Speicher, bis Whisper den Satz aufgeschrieben hat.
- Stimme ändern: Einstellung `friday_mac_ohr_stimme` (Standard „Anna“), z. B. eine andere deutsche Mac-Stimme.
