# 119 · Friday auf der Apple Watch: an der Uhr reden, Handy oder Mac zeigt den Rest (ab v7.0.0)

An der Uhr sprichst du nur mit Friday. Sie antwortet kurz ins Ohr bzw. aus der Uhr (höchstens zwei Sätze).
Alles, was man sehen muss, erscheint auf deinem **iPhone** oder **Mac**, wenn Friday dort offen ist:
Globus, Weltgeschehen, Satelliten, Routen, Werkstatt, Fenster und lange Antworten zum Nachlesen.
Die eigentliche Arbeit (Mac-Befehle, Recherche, Agenten) macht Friday wie immer auf dem Mac.

## Einmal einrichten (ca. 5 Minuten, am iPhone)

Du brauchst:
- deine Friday-Adresse (die, mit der du Friday am iPhone öffnest), z. B. `https://macbook-air-von-kevin.tailb0e1a5.ts.net`
- deinen **Kurzbefehl-Schlüssel**: in Friday unter Aktionen auf **Kurzbefehl-Schlüssel** tippen und kopieren.

App **Kurzbefehle** → **+** → Name **Friday**. Dann drei Aktionen:

1. **Text diktieren**: Sprache Deutsch, Zuhören beenden: *Nach Pause*.
2. **Inhalte von URL abrufen**
   - URL: `https://DEINE-ADRESSE/api/siri`
   - Methode **POST**
   - Header: `Authorization` = `Bearer DEIN-KURZBEFEHL-SCHLÜSSEL` (Leerzeichen nach Bearer)
   - Hauptteil **JSON** mit zwei Feldern:
     - Text `text` = Variable **Diktierter Text**
     - Text `quelle` = `uhr`  ← **das ist neu**, damit Friday weiß: Uhr redet, Handy/Mac zeigt
3. **Text sprechen**: Text = Variable **Inhalte der URL**.

Unten auf **(i)** → **Auf Apple Watch anzeigen** einschalten.
Hast du schon den Kurzbefehl aus Anleitung 4, füge dort einfach das Feld `quelle` = `uhr` hinzu.

## Benutzen

- An der Uhr: **„Hey Siri, Friday“**, dann z. B. „Zeig mir das Weltgeschehen“.
  Die Uhr sagt „Das Weltgeschehen ist offen, Boss. Schau aufs Handy.“ und auf dem iPhone geht der Globus auf.
- Ziel bestimmen: einfach **„… am Mac“** oder **„… aufs Handy“** anhängen.
  „Zeig mir die Satelliten am Mac“ zeigt sie nur am Mac.
- Ohne Ziel zeigt jedes offene Friday (Handy und Mac) das Ergebnis.
- Bequemer: Kurzbefehl **Friday** als Komplikation aufs Zifferblatt legen, dann reicht ein Tipp.

## Was passiert, wenn Friday nirgends offen ist?

- Ist der Mac an (Mac-Agent verbunden), öffnet Friday sich am Mac im Browser und zeigt es dort.
- Sonst merkt sich Friday den Auftrag **3 Minuten**. Öffnest du in der Zeit Friday am Handy, kommt er dort.
- Einfache Antworten (Uhrzeit, Wetter, Fragen) sagt die Uhr direkt, dafür muss nichts offen sein.

## Gut zu wissen

- Die Uhr spricht nur die kurze Fassung. Handy/Mac lesen sie nicht noch einmal vor, damit nichts doppelt redet.
  Die ganze Antwort steht dort als Text, mit ⌚ markiert.
- Auf dem iPhone muss Friday im Vordergrund oder gerade geöffnet sein. Im Hintergrund schläft Safari die Verbindung ein,
  beim Zurückholen verbindet Friday sich neu und holt den Auftrag nach.
- **Netz an der Uhr:** Die Uhr braucht einen Weg zu deinem Mac. Mit dem iPhone in der Nähe läuft das in der Regel
  über das iPhone. Ob die Uhr dabei Tailscale mitbenutzt, ist nicht sicher getestet. Kommt an der Uhr
  „Keine Verbindung“, sag Bescheid, dann suchen wir einen anderen Weg.

Mehr (Gespräch, Standort, Leise-Modus, Gesundheit): [Anleitung 124](124-apple-watch-plus.md).
