# Schwachstellen-Check (v19.0.0)

Friday prüft **sich selbst und deinen Mac** auf Sicherheitslücken – so wie ein Sicherheits-Profi, der das eigene Haus abgeht: Sind die Türen zu? Liegt ein Schlüssel unter der Fußmatte?

## So geht's
- Sag: **„Friday, prüf dich auf Sicherheitslücken“** (oder „Bin ich angreifbar?“, „Mach einen Pentest“).
- Oder im **Cockpit → 🔐 Sicherheit → 🧪 Schwachstellen-Check → „Jetzt auf Lücken prüfen“**.
- Die Prüfung dauert meist 10–60 Sekunden. Danach sagt Friday die Punktzahl und das Wichtigste.
- Einmal pro Woche prüft Friday **von selbst**. Findet sie etwas Ernstes, bekommst du eine Nachricht.

## Was geprüft wird
| Bereich | Prüfung |
|---|---|
| Friday | lauscht nur auf 127.0.0.1 (nicht im ganzen WLAN) · geschützte Bereiche nur mit Anmeldung (Stichprobe ohne Passwort) · Schutz-Kopfzeilen · Bremse gegen Passwort-Raten · Node.js bekommt noch Updates · npm-Bausteine ohne bekannte Lücken |
| Mac | Firewall + Tarnmodus · FileVault · Systemintegritätsschutz (SIP) · Gatekeeper · automatische Anmeldung · macOS-Updates |
| Netz | offene Ports (was ist im WLAN erreichbar, z. B. SSH, Bildschirmfreigabe, Ollama, Datenbanken) · Tailscale: HTTPS an, Funnel (öffentlich) aus |
| Schlüssel | API-Schlüssel im Klartext in Gesprächen, Logbuch, Archiv oder Dashboard · .env-Rechte · .env nicht in Git · GitHub-Repo privat |

Bei jedem Fund steht **in einfachen Worten, was das bedeutet und wie du es behebst**. Manches geht mit einem Klick auf **Reparieren**.

## Ampel
- ❌ **Kritisch** – sofort ansehen (z. B. Friday öffentlich im Internet, Datenbank im WLAN offen)
- ⚠️ **Ansehen** – bald beheben (z. B. FileVault aus, Schlüssel stand im Chat)
- 💡 **Tipp** – kann man besser machen
- ✅ **Gut** · ➖ nicht prüfbar (z. B. ohne Internet)

## Wichtig: nur dein eigenes Zuhause
Der Check **liest nur** Einstellungen deines Macs und fragt Friday selbst über 127.0.0.1 ab. Er verändert nichts von allein und **greift nichts an**. Es gibt bewusst **kein Feld für ein fremdes Ziel**: Fremde Geräte, Webseiten oder Netze ohne Erlaubnis des Besitzers zu testen ist strafbar (§ 202a ff. StGB). Fragst du Friday danach, lehnt sie ab.

Profi-Werkzeuge wie Decepticon greifen Systeme wie echte Angreifer an. Die braucht man nur mit schriftlichem Auftrag. Für Friday und deinen Mac reicht dieser Check.

## Lücken aus früheren Gesprächen
Stand ein Schlüssel einmal im Chat (z. B. ElevenLabs, Google, Windy), ist er für immer „gesehen“. Dann hilft nur: **beim Anbieter einen neuen Schlüssel erstellen, den alten löschen** und den neuen im Fenster **Verbindungen** eintragen.
