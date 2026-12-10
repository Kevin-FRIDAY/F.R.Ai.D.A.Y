// Modi (v2.8.0): „Friday, Architekt-Modus“, „wechsel in den Überwachungsmodus“, „zeig mir die Modi“, „Modus aus“.
// Ohne Claude. Das Dashboard öffnet den Modus (Aktion modus:<id>) – die Einteilung selbst steht in dashboard/modi-daten.js.
// v3.3.0: „Friday, starte Architektur-Modus“ → „Okay Boss, was soll ich bauen?“, „starte die Überwachung“ →
// öffentliche Lagequellen auf dem Globus; danach kann ein Land oder Ort ausgewählt werden.
// Jeder Modus hat eigene Ansagen, ab und zu frech oder lustig.
import { findeLand } from "./laenderinfo.js";
import { getTiefenlage, sprechText } from "./tiefenlage.js";
import { sprechName, lageBriefing } from "./weltgespraech.js";

// gruss: was Friday beim Start sagt (zufällig eine Variante, ab und zu frech oder lustig – Kevins Wunsch).
// frage: Friday stellt eine Frage und hört danach einmal ohne „Friday“ zu (wie beim Weltgeschehen).
// folge: was mit der Antwort passiert ("bau" = wird zu „bau mir …“, "ort" = Land/Ort zeigen, "land" = Weltgeschehen).
export const MODI = [
  { id: "architekt", name: "Architekt", worte: "architekt(en)?|architektur", satz: "Hier entwirfst du Häuser und Wohnungen. Sag zum Beispiel: Bau mir ein Einfamilienhaus.",
    frage: true, folge: "bau", gruss: [
      "Okay Boss, was soll ich bauen?",
      "Architekten-Modus an. Was soll ich bauen, Boss? Villa, Hochhaus oder doch nur eine Hundehütte?",
      "Bleistift gespitzt, Lineal liegt bereit. Was soll ich bauen, Boss?",
      "Okay, was soll ich bauen? Und bitte nicht wieder ein Schloss mit 40 Badezimmern. Haha, kleiner Scherz.",
    ] },
  { id: "ueberwachung", name: "Überwachungs", worte: "überwachung(s)?|ueberwachung(s)?|wach|wache|sicherheit(s)?", satz: "Öffentliche Lage- und Ereignisdaten auf dem Globus.",
    frage: true, folge: "ort", gruss: [
      "Überwachungsmodus aktiv, Boss. Ich zeige verfügbare öffentliche Lage- und Ereignisdaten. Welches Land oder welchen Ort soll ich ansehen?",
      "Der Globus ist bereit, Boss. Ich nutze öffentliche Quellen und aktuelle Meldungen. Wohin schauen wir?",
      "Öffentliche Lagequellen sind aktiv, Boss. Welches Land oder welchen Ort soll ich auf dem Globus zeigen?",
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

const UEBERWACHUNG_DIREKT = /^(bitte )?((starte?|aktiviere?|öffne|oeffne|zeig( mir)?|mach|schalt(e)?)( mal)? (die |mir die )?)?(überwachung|ueberwachung)( an| ein| starten| aktivieren| öffnen| oeffnen)?( bitte)?$/;

// v3.7.0: Weitere Reiter der Welt-Zentrale direkt ansteuern („öffne das Kontrollzentrum“, „zeig mir die Geo-Karte“).
// v4.5.0: Sprachsteuerung – „Analysiere diesen Flughafen“ → Geo-/Standortanalyse, „Aktiviere meine
// Sicherheitsregeln“ → Kontrolle. Beides erscheint als Ebene am zentralen Globus.
const REITER_DIREKT = [
  { id: "kontroll", re: /^(bitte )?((öffne|oeffne|zeig( mir)?|starte?|geh (in|ins|zum)|wechsel(e)? (in|ins|zum)) (mal )?(das |mir das |den )?)?kontroll[- ]?zentrum( öffnen| oeffnen| zeigen| starten| bitte)?$/, satz: ["Kontrollzentrum ist offen, Boss.", "Kontrollzentrum, bitte sehr."] },
  { id: "geo", re: /^(bitte )?((öffne|oeffne|zeig( mir)?|starte?|wechsel(e)? (in|zur|auf)) (mal )?(die |mir die )?)?geo[- ]?karte( öffnen| oeffnen| zeigen| starten| bitte)?$/, satz: ["Hier ist die Geo-Karte, Boss.", "Geo-Karte steht."] },
  { id: "geo", re: /^(bitte )?analysier(?:e)?(?: mal| bitte)? (?:den |die |das |diesen |diese |hier )?(flughafen|airport|hafen|bahnhof|standort|gelände|gelaende|gebiet|ort|viertel|straße|strasse)(?: (?:mal|bitte))?$/, satz: ["Geo- und Standortanalyse steht am Globus, Boss.", "Analyse läuft – die Geo-Karte ist offen."] },
  { id: "kontroll", re: /^(bitte )?(aktiviere?|starte?|öffne|oeffne|zeig( mir)?|schalt(?:e)?) (mal )?(meine |die |das )?sicherheits(?:regeln|regelwerk)( (aktivieren|öffnen|oeffnen|zeigen|an|ein))?( bitte)?$/, satz: ["Deine Sicherheitsregeln sind im Kontrollzentrum offen, Boss.", "Kontrolle steht – Sicherheitsregeln sind sichtbar."] },
];

// v4.5.0: „Überwache mein Grundstück“ → Überwachungsfunktionen öffnen (Ebene am zentralen Globus).
const UEBERWACHE_DIREKT = /^(bitte )?(?:überwache|ueberwache)(?: mal| bitte)? (?:mein |meine |das |die )?(grundstück|grundstueck|grundstücke|haus|wohnung|hof|garten|terrasse|einfahrt|garage|objekt|gegend|areal)(?: bitte)?$/;

/** Erkennt nur echte Modus-Befehle – „Notfallmodus“, „Gäste-Modus“, „Sparmodus“ & Co. bleiben bei ihren Modulen. */
export function erkenne(text) {
  const t = norm(text).replace(ANREDE, "");
  if (!t || t.length > 90) return null;
  if (/^(zeig( mir)?|öffne|oeffne|welche|alle|liste)( mir)?( die| alle)? modi\b|^modi( übersicht| uebersicht)?$|^modus.?(übersicht|uebersicht|auswahl|wahl)$|^welche modi (gibt es|hast du)/.test(t)) return { art: "liste" };
  if (/^(modus (aus|beenden|verlassen)|beende? (den )?modus|verlasse? (den )?modus|kein modus|normaler modus|normal.?modus)$/.test(t)) return { art: "aus" };
  if (UEBERWACHUNG_DIREKT.test(t)) return { art: "modus", modus: MODI.find((m) => m.id === "ueberwachung") };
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

// „USA“, „zeig mir Japan“, „nach Hamburg“, „die Türkei bitte“ → Ort
function ortAusAntwort(t, erste) {
  const prefix = /^(?:(?:ja |gerne |ok |okay |äh |ähm |also )*(?:zeig|zeige|geh|gehe|flieg|fliege|bring|schau|schaue|guck|zoom)(?: mich| mir| uns)?(?: mal)?(?: bitte)?(?: auf| in| nach| zu)? |wo ist |wo liegt )/;
  const hatPrefix = prefix.test(t);
  const kurz = t
    .replace(/^(?:ja |gerne |ok |okay |äh |ähm |also )+/, "")
    .replace(prefix, "")
    .replace(/^(?:nach|in|zu|zur|zum|auf|über|ueber) /, "")
    .replace(/^(?:das land |den staat |die stadt )/, "")
    .replace(/^(?:der |den |dem |die |das )/, "")
    .replace(/ (?:bitte|mal|an|zeigen|ansehen|anschauen|an bitte)$/, "")
    .trim();
  if (!kurz || kurz.split(" ").length > 4) return null;
  const land = findeLand(kurz);
  if (land) return { land };
  // Andere Orte (Städte, Regionen) nur direkt nach der Frage oder mit „zeig mir …“ – sonst schnappt Friday normale Befehle weg.
  if ((erste || hatPrefix) && !FRAGEWORT.test(kurz) && kurz.split(" ").length <= 3 && /^[\p{L} .'-]{2,40}$/u.test(kurz)) {
    return { ort: kurz.replace(/(^|[\s-])\p{L}/gu, (x) => x.toUpperCase()) };
  }
  return null;
}

// Bau-Antwort („ein Einfamilienhaus“, „einen Sportwagen“) → „bau mir ein Einfamilienhaus“ (übernimmt die Werkstatt)
function bauAusAntwort(t) {
  const kurz = t.replace(/^(?:ja |gerne |ok |okay |äh |ähm |also )+/, "").trim();
  if (!kurz || kurz.split(" ").length > 12) return null;
  if (/^(bau|baue|entwirf|entwerfe|konstruier|mach mir|erstell)/.test(kurz)) return kurz;
  if (FRAGEWORT.test(kurz)) return null;
  return `bau mir ${kurz.replace(/^(?:bitte )/, "")}`;
}

const ortAktion = (lat, lng, zoom, label) => `ueberwachung_ort:${Number(lat).toFixed(4)}|${Number(lng).toFixed(4)}|${zoom}|${String(label).replace(/\|/g, " ").slice(0, 80)}`;
const LAND_ZOOM = (c) => (["840", "124", "643", "156", "076", "036", "356"].includes(c.id) ? 4 : ["250", "276", "724", "792", "380", "392", "826"].includes(c.id) ? 5 : 6);
const gross1 = (s) => s.charAt(0).toUpperCase() + s.slice(1);

async function zeigeOrt(o, channel) {
  wartet.set(channel, { modus: "ueberwachung", folge: "ort", bis: Date.now() + WARTE_MS, erste: false });
  if (o.ort) {
    return { answer: pick([`Okay Boss, ich zeige dir ${o.ort}.`, `${o.ort}, kommt sofort auf den Schirm.`, `Alles klar, ${o.ort}. Ich schau mal, was da los ist.`]), actions: ["ueberwachung_zentrale", `ueberwachung_suche:${o.ort}`] };
  }
  const c = o.land;
  const name = sprechName(c);
  let tiefe = "";
  try { tiefe = sprechText(await getTiefenlage(c, { frist: 8000 })); } catch { /* dann eben nur zeigen */ }
  const auftakt = pick([`Okay Boss, ${name}.`, `${gross1(name)}, ich bin drauf.`, `${gross1(name)}. Mal sehen, was die nicht in die Nachrichten schreiben.`]);
  const ende = pick(["Noch ein Land, Boss?", "Wohin als Nächstes?", "Noch wo hinschauen?", "Noch ein Land? Ich hab Zeit, ich schlafe ja nie. Haha."]);
  const ohne = tiefe ? "" : " Zu den versteckteren Quellen komme ich gerade nicht durch, aber die Karte steht.";
  return {
    answer: `${auftakt} ${tiefe}${ohne} ${ende}`.replace(/\s+/g, " ").trim(),
    actions: ["ueberwachung_zentrale", ortAktion(c.lat, c.lon, LAND_ZOOM(c), c.name), `tiefenlage:${c.id}`, "zuhoeren"],
  };
}

/** Antwort auf die Frage nach dem Modus-Start („Was soll ich bauen?“ → „ein Einfamilienhaus“). */
async function folgeBefehl(t, channel) {
  const w = wartet.get(channel);
  if (!w) return null;
  if (Date.now() > w.bis) { wartet.delete(channel); return null; }
  if (NEIN.test(t)) {
    wartet.delete(channel);
    return { answer: w.folge === "ort" ? pick(["Alles klar, Boss. Die öffentlichen Lagequellen bleiben verfügbar.", "Okay, Boss. Sag einfach einen Ort, wenn du den Globus nutzen möchtest."]) : pick(["Alles klar, Boss.", "Okay, ich bin da, wenn du mich brauchst."]), actions: [] };
  }
  if (w.folge === "ort") {
    const o = ortAusAntwort(t, w.erste);
    if (o) return zeigeOrt(o, channel);
    if (w.erste) wartet.delete(channel);
    return null;
  }
  if (!w.erste) return null; // Bau/Weltgeschehen: nur die erste Antwort direkt nach der Frage
  wartet.delete(channel);
  if (w.folge === "bau") {
    const neu = bauAusAntwort(t);
    return neu ? { weiter: neu } : null;
  }
  if (w.folge === "land") {
    const o = ortAusAntwort(t, false);
    if (o?.land) return lageBriefing(o.land);
  }
  return null;
}

/**
 * Schnellbefehl. Gibt { answer, actions } zurück, oder { weiter: "neuer Text" }, wenn der Satz
 * (z. B. „ein Einfamilienhaus“ nach „Was soll ich bauen?“) als „bau mir ein Einfamilienhaus“ weiterlaufen soll.
 */
export async function quickCommand(text, channel = "web") {
  const t = norm(text).replace(ANREDE, "");
  if (UEBERWACHE_DIREKT.test(t)) {
    wartet.set(channel, { modus: "ueberwachung", folge: "ort", bis: Date.now() + WARTE_MS, erste: false });
    return { answer: pick(["Der öffentliche Überwachungsmodus ist geöffnet, Boss. Ich zeige verfügbare Meldungen und Ereignisse auf dem Globus.", "Überwachungsmodus aktiv, Boss. Auf dem Globus siehst du die verfügbaren öffentlichen Lage- und Ereignisdaten."]), actions: ["ueberwachung_zentrale", "welt_reiter:lage"] };
  }
  for (const r of REITER_DIREKT) {
    if (r.re.test(t)) { wartet.set(channel, { modus: "ueberwachung", folge: "ort", bis: Date.now() + WARTE_MS, erste: false }); return { answer: pick(r.satz), actions: ["ueberwachung_zentrale", `welt_reiter:${r.id}`] }; }
  }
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
  // v3.7.0: Überwachung ist ein Reiter der Welt-Zentrale (gleiches Fenster wie das Lagezentrum).
  if (m.id === "ueberwachung") actions.push("ueberwachung_zentrale", "welt_reiter:lage");
  if (m.id === "welt") actions.push("welt_reiter:welt");
  if (m.frage) {
    actions.push("zuhoeren");
    wartet.set(channel, { modus: m.id, folge: m.folge || "", bis: Date.now() + WARTE_MS, erste: true });
  }
  return { answer: pick(m.gruss || [`${m.name}-Modus ist an, Boss. ${m.satz}`]), actions };
}

/** Nur für Tests: wartenden Zustand löschen. */
export function vergiss(channel) { if (channel) wartet.delete(channel); else wartet.clear(); }
