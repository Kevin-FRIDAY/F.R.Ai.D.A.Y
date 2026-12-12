// Modi (v2.8.0): „Friday, Architekt-Modus“, „wechsel in den Überwachungsmodus“, „zeig mir die Modi“, „Modus aus“.
// Ohne Claude. Das Dashboard öffnet den Modus (Aktion modus:<id>) – die Einteilung selbst steht in dashboard/modi-daten.js.
// v3.3.0: „Friday, starte Architektur-Modus“ → „Okay Boss, was soll ich bauen?“.
// v5.9.0: „Starte Überwachung“ übernimmt globus-fokus.js (läuft vorher im Gehirn) – alles im EINEN Globus.
// Jeder Modus hat eigene Ansagen, ab und zu frech oder lustig.
import { findeLand } from "./laenderinfo.js";
import { lageBriefing } from "./weltgespraech.js";

// gruss: was Friday beim Start sagt (zufällig eine Variante, ab und zu frech oder lustig – Kevins Wunsch).
// frage: Friday stellt eine Frage und hört danach einmal ohne „Friday“ zu (wie beim Weltgeschehen).
// folge: was mit der Antwort passiert ("bau" = wird zu „bau mir …“, "land" = Weltgeschehen).
export const MODI = [
  { id: "architekt", name: "Architekt", worte: "architekt(en)?|architektur", satz: "Hier entwirfst du Häuser und Wohnungen. Sag zum Beispiel: Bau mir ein Einfamilienhaus.",
    frage: true, folge: "bau", gruss: [
      "Okay Boss, was soll ich bauen?",
      "Architekten-Modus an. Was soll ich bauen, Boss? Villa, Hochhaus oder doch nur eine Hundehütte?",
      "Bleistift gespitzt, Lineal liegt bereit. Was soll ich bauen, Boss?",
      "Okay, was soll ich bauen? Und bitte nicht wieder ein Schloss mit 40 Badezimmern. Haha, kleiner Scherz.",
    ] },
  { id: "ueberwachung", name: "Überwachungs", worte: "wach|wache|sicherheit(s)?", satz: "Eigene Kameras, öffentliche Warnungen und die Überwachung im Globus.",
    gruss: [
      "Sicherheits-Modus an, Boss. Kameras, Warnungen und System im Blick. Für Orte sag einfach: starte Überwachung.",
    ] },
  { id: "planung", name: "Planungs", worte: "planung(s)?|plan", satz: "Dein Tag, Termine, Aufgaben und Projekte.",
    frage: true, gruss: [
      "Okay Boss, was steht an?",
      "Planungs-Modus an. Kalender offen, Kaffee leider nicht. Was planen wir?",
      "Na dann, Boss, bringen wir Ordnung ins Chaos. Was steht an?",
    ] },
  { id: "bau", name: "Bau", worte: "bau|konstruktion(s)?|werkstatt", satz: "Hier baue ich Autos, Flugzeuge und Maschinen in 3D.",
    frage: true, folge: "bau", gruss: [
      "Werkstatt ist warm, Boss. Was bauen wir? Auto, Flugzeug oder Rakete?",
      "Okay Boss, Schraubenschlüssel in der Hand. Was soll ich bauen?",
      "Bau-Modus an. Ich hätte Lust auf was Schnelles. Was bauen wir, Boss?",
    ] },
  { id: "welt", name: "Welt", worte: "welt|lage", satz: "Globus, Nachrichten, Satelliten, Schiffe und Flugzeuge.",
    frage: true, folge: "land", gruss: [
      "Die ganze Welt auf einem Schirm. Wohin fliegen wir, Boss?",
      "Okay Boss, der Globus dreht sich. Welches Land?",
      "Welt-Modus an. Anschnallen, Boss. Welches Land soll ich anfliegen?",
    ] },
  { id: "handel", name: "Handels", worte: "handel(s)?|trading|börsen|boersen|markt", satz: "Märkte, Konten und der Handels-Bot mit echtem Geld in deinem Budget.",
    gruss: [
      "Handels-Modus an. Ich halte mich an Budget und Verlustgrenze, Boss. Ich will nicht, dass du am Ende im Zelt wohnst. Haha.",
      "Okay Boss, die Märkte sind offen. Mehr als dein Budget setze ich nie ein, versprochen.",
      "Börsen-Modus. Kurse steigen, Kurse fallen, ich bleibe cool. Was schauen wir uns an?",
    ] },
  { id: "kreativ", name: "Kreativ", worte: "kreativ|medien|kreativität(s)?", satz: "Webseiten, Videos, Spiele und Ideen.",
    frage: true, gruss: [
      "Kreativ-Modus! Meine Muse ist wach. Webseite, Video oder ein Spiel?",
      "Okay Boss, lass uns was Verrücktes machen. Was soll es werden?",
      "Kreativ-Modus an. Ich hab tausend Ideen, du brauchst nur eine. Was machen wir?",
    ] },
  { id: "zuhause", name: "Zuhause", worte: "zuhause|haus|heim|smart.?home", satz: "Licht, Fernseher, Kühlschrank und Familie.",
    gruss: [
      "Willkommen daheim, Boss. Licht, Fernseher, Kühlschrank, alles hört auf mich. Na ja, fast alles.",
      "Zuhause-Modus an. Füße hoch, Boss, ich kümmere mich ums Haus.",
      "Okay Boss, das Haus gehört dir. Und mir ein kleines bisschen. Haha.",
    ] },
  { id: "unterwegs", name: "Unterwegs", worte: "unterwegs|reise", satz: "Routen mit Auto, Bahn, Rad und zu Fuß.",
    frage: true, gruss: [
      "Okay Boss, wohin soll es gehen?",
      "Unterwegs-Modus an. Wohin geht die Reise? Und bitte nicht wieder ohne Jacke.",
      "Navigation steht. Wohin, Boss?",
    ] },
  { id: "wissen", name: "Wissens", worte: "wissen(s)?|lexikon", satz: "Datenbank, Dokumente, Archiv und die Lernecke.",
    frage: true, gruss: [
      "Wissens-Modus. Frag mich alles, Boss. Ich hab mehr gelesen als jede Bibliothek. Haha.",
      "Okay Boss, Bibliothek ist offen. Was willst du wissen?",
      "Wissens-Modus an. Klugscheißer-Level: hoch. Was willst du wissen?",
    ] },
  { id: "kommando", name: "Kommando", worte: "kommando|agenten|steuer|zentrale|chef", satz: "Mein Gehirn, das Agenten-Team und der Kontrollraum.",
    gruss: [
      "Kommandobrücke besetzt. Alle Agenten warten auf deinen Befehl, Boss.",
      "Kommando-Modus an. Du bist der Chef, ich bin nur das Genie im Hintergrund. Haha.",
      "Okay Boss, alle Systeme hören auf dein Kommando.",
    ] },
  { id: "system", name: "System", worte: "system|technik|wartung(s)?", satz: "Mac, Sicherungen, Verbindungen und Updates.",
    gruss: [
      "System-Modus. Alle Schrauben fest, alle Lämpchen grün. Meistens jedenfalls.",
      "Okay Boss, ich zeig dir mein Innenleben. Nicht erschrecken.",
      "System-Modus an. Ich bin gesünder als ein Fitness-Trainer. Haha.",
    ] },
  { id: "gesundheit", name: "Gesundheits", worte: "gesundheit(s)?|fitness|sport", leer: true, satz: "Dieser Bereich ist noch leer – hier kommen bald Gesundheits-Funktionen hin.",
    gruss: [
      "Gesundheits-Modus ist noch leer, Boss. Bis dahin: Ein Glas Wasser schadet nie.",
      "Hier kommen bald Gesundheits-Funktionen hin. Bis dahin bin ich dein Personal Trainer: Steh mal auf und streck dich. Haha.",
    ] },
];

const norm = (t) => String(t || "").toLowerCase().replace(/[„“"!?.,]/g, " ").replace(/\s+/g, " ").trim();
const ANREDE = /^(hey |hallo |ok |okay )?(friday|freitag)[,]? /;
const pick = (l) => l[Math.floor(Math.random() * l.length)];
const WARTE_MS = 3 * 60 * 1000; // so lange gilt eine Antwort nach der Modus-Frage als Folgebefehl
const wartet = new Map(); // Kanal -> { modus, folge, bis, erste }

/** Erkennt nur echte Modus-Befehle – „Notfallmodus“, „Gäste-Modus“, „Sparmodus“ & Co. bleiben bei ihren Modulen. */
export function erkenne(text) {
  const t = norm(text).replace(ANREDE, "");
  if (!t || t.length > 90) return null;
  if (/^(zeig( mir)?|öffne|oeffne|welche|alle|liste)( mir)?( die| alle)? modi\b|^modi( übersicht| uebersicht)?$|^modus.?(übersicht|uebersicht|auswahl|wahl)$|^welche modi (gibt es|hast du)/.test(t)) return { art: "liste" };
  if (/^(modus (aus|beenden|verlassen)|beende? (den )?modus|verlasse? (den )?modus|kein modus|normaler modus|normal.?modus)$/.test(t)) return { art: "aus" };
  for (const m of MODI) {
    const w = m.worte;
    // „Architekt-Modus“, „Architektmodus“, „Architekten Modus“, „in den Architekt-Modus“, „Modus Architekt“, „Architekt-Bereich“,
    // „starte Architektur-Modus“, „starte den Architektur Modus“, „Architektur-Modus starten“
    const re = new RegExp(`^(bitte )?((wechsel(e)?|wechsle|geh|schalt(e)?|spring) (bitte )?(in|zum|auf) (den )?|(aktiviere?|starte?|öffne|oeffne|zeig( mir)?|mach) (mal )?(den |die |das |mir den )?)?(${w})[- ]?(modus|bereich)( an| ein| starten| aktivieren| öffnen| oeffnen)?( bitte)?$|^modus (${w})$`);
    if (re.test(t)) return { art: "modus", modus: m };
  }
  return null;
}

const NEIN = /^(nein|nee|ne|nö|noe|nichts|nix|danke|nein danke|das wars|das war's|das war es|das reicht|fertig|stopp?|abbrechen|schluss|ende|später|spaeter|egal|gar nichts)( danke| boss| friday)*$/;
const FRAGEWORT = /^(wie|was|wer|wann|warum|wieso|weshalb|welche[rsn]?|wo ist mein|mach|spiel|öffne|oeffne|starte?|schließ|schliess|stell|setz|erinner|ruf|schreib|sag|lies|hör|hoer|timer|wecker|licht|musik|wetter|uhr)\b/;

// „USA“, „zeig mir Japan“, „die Türkei bitte“ → Land (Antwort auf „Welches Land?“ im Welt-Modus)
function landAusAntwort(t) {
  const kurz = t
    .replace(/^(?:ja |gerne |ok |okay |äh |ähm |also )+/, "")
    .replace(/^(?:(?:zeig|zeige|geh|gehe|flieg|fliege|bring|schau|schaue|guck|zoom)(?: mich| mir| uns)?(?: mal)?(?: bitte)?(?: auf| in| nach| zu)? )/, "")
    .replace(/^(?:nach|in|zu|zur|zum|auf|über|ueber) /, "")
    .replace(/^(?:das land |den staat |der |den |dem |die |das )/, "")
    .replace(/ (?:bitte|mal|an|zeigen|ansehen|anschauen)$/, "")
    .trim();
  if (!kurz || kurz.split(" ").length > 4) return null;
  return findeLand(kurz);
}

// Bau-Antwort („ein Einfamilienhaus“, „einen Sportwagen“) → „bau mir ein Einfamilienhaus“ (übernimmt die Werkstatt)
function bauAusAntwort(t) {
  const kurz = t.replace(/^(?:ja |gerne |ok |okay |äh |ähm |also )+/, "").trim();
  if (!kurz || kurz.split(" ").length > 12) return null;
  if (/^(bau|baue|entwirf|entwerfe|konstruier|mach mir|erstell)/.test(kurz)) return kurz;
  if (FRAGEWORT.test(kurz)) return null;
  return `bau mir ${kurz.replace(/^(?:bitte )/, "")}`;
}

/** Antwort auf die Frage nach dem Modus-Start („Was soll ich bauen?“ → „ein Einfamilienhaus“). */
async function folgeBefehl(t, channel) {
  const w = wartet.get(channel);
  if (!w) return null;
  if (Date.now() > w.bis) { wartet.delete(channel); return null; }
  if (NEIN.test(t)) {
    wartet.delete(channel);
    return { answer: pick(["Alles klar, Boss.", "Okay, ich bin da, wenn du mich brauchst."]), actions: [] };
  }
  if (!w.erste) return null; // Bau/Weltgeschehen: nur die erste Antwort direkt nach der Frage
  wartet.delete(channel);
  if (w.folge === "bau") {
    const neu = bauAusAntwort(t);
    return neu ? { weiter: neu } : null;
  }
  if (w.folge === "land") {
    const land = landAusAntwort(t);
    if (land) return lageBriefing(land);
  }
  return null;
}

/**
 * Schnellbefehl. Gibt { answer, actions } zurück, oder { weiter: "neuer Text" }, wenn der Satz
 * (z. B. „ein Einfamilienhaus“ nach „Was soll ich bauen?“) als „bau mir ein Einfamilienhaus“ weiterlaufen soll.
 */
export async function quickCommand(text, channel = "web") {
  const t = norm(text).replace(ANREDE, "");
  const e = erkenne(text);
  if (!e) {
    if (!t || t.length > 90) return null;
    return folgeBefehl(t, channel);
  }
  wartet.delete(channel);
  if (e.art === "liste") {
    return { answer: `Ich habe ${MODI.length} Modi: ${MODI.map((m) => m.name.replace(/s$/, "")).join(", ")}. Welchen willst du?`, actions: ["modi"] };
  }
  if (e.art === "aus") return { answer: pick(["Modus beendet, Boss.", "Modus aus. Ich mach kurz Pause. Haha, nein, tu ich nicht."]), actions: ["modus:aus"] };
  const m = e.modus;
  const actions = [`modus:${m.id}`];
  if (m.id === "welt") actions.push("weltgeschehen");
  if (m.frage) {
    actions.push("zuhoeren");
    wartet.set(channel, { modus: m.id, folge: m.folge || "", bis: Date.now() + WARTE_MS, erste: true });
  }
  return { answer: pick(m.gruss || [`${m.name}-Modus ist an, Boss. ${m.satz}`]), actions };
}

/** Nur für Tests: wartenden Zustand löschen. */
export function vergiss(channel) { if (channel) wartet.delete(channel); else wartet.clear(); }
