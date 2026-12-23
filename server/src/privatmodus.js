// Privatmodus (v10.0.0, Erweiterungspaket Punkt 15).
// "Friday, Privatmodus an": Friday hilft ganz normal weiter (Termine, Wetter, Licht …), merkt sich aber nichts:
//   • kein Eintrag in Fridays Datenbank (Archiv), kein Gesprächsverlauf, nichts ins Gedächtnis
//   • kein nebenbei Mitlernen, keine Themen ins Kurzzeitgedächtnis, kein Selbstlernen
//   • im Logbuch steht nur "🔒 Privat-Befehl" ohne Inhalt (damit man sieht, dass etwas lief, aber nicht was)
// Schaltet sich nach der eingestellten Zeit selbst wieder aus (Standard 4 Stunden, 0 = erst von Hand).
// Der Schalter selbst liegt in data/privatmodus.json – das ist kein persönlicher Inhalt.
import * as store from "./store.js";
import * as logbuch from "./logbuch.js";
import { sauber } from "./wunsch-hilfe.js";

const DATEI = "privatmodus";
const laden = () => ({ an: false, seit: null, automatischAus: 4, ...store.load(DATEI, {}) });
const sichern = (d) => store.save(DATEI, d);

/** Ist der Privatmodus gerade an? (schaltet sich nach der eingestellten Zeit selbst ab) */
export function aktiv(jetzt = Date.now()) {
  const d = laden();
  if (!d.an) return false;
  if (d.automatischAus && d.seit && jetzt - Date.parse(d.seit) > d.automatischAus * 3600 * 1000) {
    d.an = false; d.seit = null; sichern(d);
    logbuch.eintragen({ bereich: "sicherheit", titel: "Privatmodus automatisch aus" });
    return false;
  }
  return true;
}
// store.js fragt hier nach, bevor es Archiv, Gedächtnis oder Verlauf schreibt.
store.privatSperreSetzen(() => aktiv());

export function stand() {
  const d = laden();
  const an = aktiv();
  const bis = an && d.automatischAus && d.seit ? new Date(Date.parse(d.seit) + d.automatischAus * 3600 * 1000).toISOString() : null;
  return { an, seit: an ? d.seit : null, bis, automatischAus: d.automatischAus };
}

export function schalten(an) {
  const d = laden();
  d.an = Boolean(an);
  d.seit = d.an ? new Date().toISOString() : null;
  sichern(d);
  logbuch.eintragen({ bereich: "sicherheit", titel: d.an ? "Privatmodus an" : "Privatmodus aus" });
  return stand();
}

export function einstellen({ automatischAus } = {}) {
  const d = laden();
  if (automatischAus !== undefined) d.automatischAus = Math.min(24, Math.max(0, Math.round(Number(automatischAus) || 0)));
  sichern(d);
  return stand();
}

/** Für Claudes System-Text. */
export const SYSTEM_HINWEIS = "PRIVATMODUS IST AN: Speichere nichts (kein remember, keine Notizen über Boss, keine Fragebögen). Hilf sonst ganz normal. Wenn Boss dich bittet, dir etwas zu merken, sag kurz, dass im Privatmodus nichts gespeichert wird.";

const AN = /^(?:(?:schalte?|mach)(?: den| mal)? )?privat-?modus (?:an|ein)(?:schalten)?$|^(?:aktiviere?|starte?) (?:den )?privat-?modus$|^(?:geh|gehe|wechsel|wechsle) in den privat-?modus$|^(?:ab jetzt |jetzt )?(?:nichts|nix) (?:mehr )?(?:speichern|merken|mitschreiben)$|^privat bitte$/;
const AUS = /^(?:(?:schalte?|mach)(?: den| mal)? )?privat-?modus (?:aus|ab)(?:schalten)?$|^(?:beende|stoppe?|deaktiviere?) (?:den )?privat-?modus$|^(?:du darfst )?(?:wieder|ab jetzt wieder) (?:speichern|merken|mitschreiben)$/;

/** Sprachbefehle ohne Claude. */
export function quickCommand(text) {
  const { k } = sauber(text);
  if (AN.test(k)) {
    const s = schalten(true);
    const dauer = s.automatischAus ? ` Nach ${s.automatischAus === 1 ? "einer Stunde" : `${s.automatischAus} Stunden`} schalte ich ihn von selbst wieder aus.` : "";
    return { answer: `Privatmodus ist an. Ich helfe dir wie immer, speichere aber nichts: kein Verlauf, kein Gedächtnis, keine Datenbank.${dauer}`, actions: ["privatmodus"] };
  }
  if (AUS.test(k)) {
    schalten(false);
    return { answer: "Privatmodus ist aus. Ich merke mir wieder, was wichtig ist.", actions: ["privatmodus"] };
  }
  if (/^(?:ist (?:der )?privat-?modus (?:an|aktiv|ein)|bin ich (?:im|in) privat-?modus|speicherst du (?:gerade )?(?:was|etwas))$/.test(k)) {
    return { answer: aktiv() ? "Ja, der Privatmodus ist an. Ich speichere gerade nichts." : "Nein, der Privatmodus ist aus.", actions: ["privatmodus"] };
  }
  return null;
}

export function privatRouten(app) {
  app.get("/api/privatmodus", (_req, res) => res.json(stand()));
  app.post("/api/privatmodus", (req, res) => {
    const b = req.body || {};
    if (b.automatischAus !== undefined) einstellen({ automatischAus: b.automatischAus });
    if (b.an !== undefined) schalten(Boolean(b.an));
    res.json(stand());
  });
}
