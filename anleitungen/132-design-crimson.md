# Design 07 „Crimson“ – Schwarz und Rot im Reaktor-Stil (ab 9.2.0)

Ein komplett neues Design, das bewusst **nicht** wie die anderen aussieht. Kevin hat es aus drei Entwürfen ausgesucht (Entwurf D „Reaktor“).

## Aufbau der Startseite

**Am Mac:**

```
F.R.AI.D.A.Y           [Status-Chips: Modus · Mac · Sicherung · Energie · …]        12:07
KERN · ONLINE                                                          SONNTAG, 20. DEZEMBER

┌ UMGEBUNG ┐                      ◆ FRIDAY BEREIT ◆                         ┌ SYSTEM STATUS ┐
┌ HEUTE    ┐            Fridays Kopf im roten Arc-Reaktor                   ┌ SICHERUNG     ┐
┌ SCHNELL- ┐          (Ringe drehen sich, Werte am Ring)                    ┌ DIAGNOSE      ┐
┌ DIENSTE  ┐                                                                ┌ PROZESSE      ┐

                              GUTEN TAG, KEVIN.
                             WIE KANN ICH HELFEN?
                     (   Schreibe oder sprich mit mir …   🎙 )

(☰ Werkzeuge)        HOME · MODI · WISSEN · SYSTEM · EINSTELLUNGEN            Profil
                  ░░░░░░░░ leuchtender Gitter-Boden ░░░░░░░░
```

- **Holo-Tafeln** links und rechts: rote Leuchtkante, leicht schräg in den Raum gedreht.
- **Arc-Reaktor** um den Kopf: mehrere rote Ringe, zwei davon drehen sich (beim Zuhören/Sprechen schneller). Am Ring stehen Energie, Mac, Sicherung und Version – nur echte Werte.
- **Fridays Kopf leuchtet rot.**
- **Große Leucht-Uhr** oben rechts, Status-Chips oben in der Mitte.
- **Navigation unten** als Text mit roter Linie über dem aktiven Punkt. Bei schmalen Fenstern nur als Symbole.
- **Eingabe** als leuchtende Pille mit rundem rotem Mikro-Knopf.
- **Hintergrund:** Schwarz mit rotem Schein, feine Scanlinien, leuchtender Gitter-Boden.
- **Schrift:** Orbitron für Titel und Zahlen, Rajdhani für Text.

**Am iPhone:** Logo und Wetter links, große Leucht-Uhr rechts, darunter der Reaktor mit Kopf, Begrüßung in der Mitte, runde Eingabe, danach die Tafeln. Unten die Navi-Leiste mit rundem rotem Werkzeug-Knopf.

## Außerdem
- **Werkzeug-Menü und Modi:** alle Farben werden rot, damit alles aus einem Guss ist.
- Bei **Leistung → Flüssig** drehen sich die Ringe nicht und die Scanlinien sind aus.

## Umstellen

Friday stellt **nicht** von selbst um. Crimson findest du unter **Einstellungen → Aussehen → Design** (Karte „07 Crimson“ mit NEU-Schild): antippen, ansehen, dann **✓ Speichern**.
Zurück geht es genauso: **Einstellungen → Aussehen → Design** und ein anderes Design antippen, dann **✓ Speichern**.

Tipp: Unter **Akzentfarbe** kannst du Crimson auch mit einer anderen Farbe verwenden – der Reaktor-Aufbau bleibt.

## Bewegte Navigation (Karussell)

- **Am Mac** steigen die Menüpunkte unten beim Start nacheinander **von unten nach oben** auf (klein und unscharf → groß und scharf) und drehen sich dann langsam **im Kreis** auf einer leuchtenden Bahn (eine Runde dauert etwa 30 Sekunden). Der Punkt ganz vorne leuchtet.
- **Maus drüber → das Karussell hält an**, damit du in Ruhe klicken kannst. Maus weg → es dreht weiter.
- **Werkzeug-Menü:** beim Öffnen steigen die Modi-Kacheln und Gruppen von unten nach oben auf.
- Bei **Leistung → Flüssig** (oder wenn am Gerät „Bewegung reduzieren“ an ist) bleibt das Karussell stehen.
- Am iPhone bleibt die normale Navi-Leiste unten, damit man sie sicher mit dem Daumen trifft.
