// Ein Globus für alles (v5.9.0) – Kevins Wunsch: keine eigenen Reiter mehr für die Welt. Alles läuft per Sprache im
// EINEN Weltgeschehen-Globus:
//   • „Zeig mir, was in der Welt passiert“ → Welt-Runde mit Nachrichten (welttour.js, unverändert)
//   • „Zeig mir die Schiffe / Flugzeuge / Satelliten und die ISS / Erdbeben …“ → derselbe Globus, NUR diese Ebene,
//     keine Nachrichten. Das Dashboard (globus-fokus.js) blendet alle anderen Ebenen aus.
//   • „Starte Überwachung“ → derselbe Globus, Friday fragt „Was soll ich dir zeigen?“. Danach Orte wie Area 51,
//     Pentagon, Eiffelturm: Satellitenbild mit echtem Aufnahmedatum, älteres Vergleichsbild (wenn öffentlich vorhanden),
//     Beschreibung aus Lexikon/Karten (Orts-Dossier, server/src/dossier.js).
// Grenzen: nur öffentliche Quellen. Öffentliche Satellitenbilder sind nicht live. Friday zählt oder deutet nichts,
// was die Quellen nicht hergeben (keine erfundenen Gebäude, Flugzeuge oder „Aktivitäten“).
import { findeLand } from "./laenderinfo.js";
import { getTiefenlage, sprechText } from "./tiefenlage.js";
import { sprechName } from "./weltgespraech.js";
import { starteJob, holeJob, lade as ladeDossier, erkenneWunsch } from "./dossier.js";
import { bilderAmOrt, bilderSatz } from "./wayback.js";
import { satellitenZahlen } from "./satelliten.js";
import { getISS } from "./extras.js";
import { getQuakes, getEonet } from "./lagezentrum.js";
import { aktenZumOrt, merkeOffen } from "./amtsdokumente.js";

const norm = (t) => String(t || "").toLowerCase().replace(/[„“"!?.,]/g, " ").replace(/\s+/g, " ").trim();
const ANREDE = /^(hey |hallo |ok |okay )?(friday|freitag)[,]? /;
const pick = (l) => l[Math.floor(Math.random() * l.length)];
const z = (n) => Number(n).toLocaleString("de-DE");
const UEW_MS = 15 * 60 * 1000; // so lange gelten Antworten als Überwachungs-Wunsch
const zustand = new Map(); // Kanal -> { bis, ort: {lat, lon, name, dossierId} }

// ---------------------------------------------------------------- Überwachung
export const UEW_START = /^(bitte )?((starte?|aktiviere?|öffne|oeffne|mach|schalt(e)?|beginne?)( mal)?( die| den| mir die)? )?(überwachung|ueberwachung|überwachungsmodus|ueberwachungsmodus|überwachungs modus|überwachungs-modus)( an| ein| starten| aktivieren| öffnen| oeffnen| los)?( bitte)?$|^(wechsel(e)?|wechsle|geh|schalt(e)?) (bitte )?(in|zum|auf) (den )?(überwachungs|ueberwachungs)[- ]?(modus|bereich)$|^(überwachungs|ueberwachungs)[- ]?(modus|bereich)( an| starten)?$/;
const GRUSS = [
  "Von mir versteckt sich niemand. Was soll ich dir zeigen?",
  "Überwachung läuft, Boss. Von mir versteckt sich niemand. Was soll ich dir zeigen?",
  "Augen auf, Boss. Von mir versteckt sich niemand. Welchen Ort soll ich mir ansehen?",
  "Überwachung aktiv. Von mir versteckt sich niemand, zumindest nicht auf öffentlichen Bildern. Was soll ich dir zeigen?",
];
const ENDE = /^(überwachung|ueberwachung)( beenden| aus| stopp| stoppen| ende)$|^(beende|stopp|stoppe) (die )?(überwachung|ueberwachung)$/;
const NEIN = /^(nein|nee|nö|nichts|nix|danke|nein danke|das wars|das war's|das war es|das reicht|fertig|abbrechen|schluss|ende|gar nichts)( danke| boss| friday)*$/;
// Was sicher kein Ort ist (Friday-Befehle), damit die Überwachung keine normalen Befehle wegschnappt.
const KEIN_ORT = /\b(mein|meine|meinen|meinem|meiner|dokument|dokumente|akten?|gesetz|grundgesetz|werkstatt|einstellungen|menü|menue|archiv|fenster|modus|kamera|logbuch|datenbank|lexikon|playlist|spiel|wecker|timer|route|navigation|wetter|uhr|uhrzeit|musik|licht|nachrichten|weltgeschehen|welt|schiffe?|flugzeuge?|satelliten?|iss|erdbeben|feuer|vulkane?|unwetter|live.?kameras?|modi|was in der|systemcheck|system|ruhe|globus|lagezentrum|einkaufsliste|liste|einkauf|aufgabe|erinnerung|witz)\b/; // v11.10.0: + Systemcheck/Ruhe/Globus
// v6.7.0 – Kevin: „Friday sagt immer, OpenStreetMap hat das nicht gefunden, ich soll die Stadt nochmal sagen.“
// Ursache: Nach „Starte Überwachung“ galt 15 Minuten lang JEDER kurze Satz als Ortsname („bau mir einen ICE 4“,
// „näher ran“, „wie spät ist es“) und ging an OpenStreetMap. Befehle, Fragen und Füllsätze sind jetzt kein Ort mehr.
const BEFEHL = /^(bau|baue|bauen|mach|mache|öffne|oeffne|schließ|schliess|schließe|starte?|stopp|stoppe|spiel|spiele|ruf|rufe|schreib|schreibe|erzähl|erzaehl|erzähle|sag|sage|wie|was|warum|wieso|weshalb|wer|wem|wen|wann|welche[rsmn]?|ich|du|wir|er|sie|es|kannst|könntest|koenntest|kann|hast|habe|bist|ist|gib|nimm|lies|schalt|schalte|stell|stelle|dreh|drehe|vergrößer\w*|vergroesser\w*|verkleiner\w*|zoom|mehr|weniger|noch|nochmal|lauter|leiser|näher|naeher|weiter|zurück|zurueck|danke|ja|jo|jep|nö|okay|ok|gut|super|cool|toll|perfekt|halt|warte|moment|hallo|hey|hi|guten|gute|tschüss|tschuess|bitte|merk|merke|erinner\w*|such|suche|finde?|kauf|kaufe|bestell\w*|schick|schicke|send|sende|lösch\w*|loesch\w*|aktualisier\w*|update|rechne|übersetz\w*|uebersetz\w*|führ|führe|fuehr|fuehre|check|prüf\w*|pruef\w*|friday|freitag|lass|lasse|hör|höre|hoer|hoere|setz|setze|pack|packe|füg|füge|fueg|fuege|trag|trage|notier\w*|stell|spiel\w*|mach\w*|schreib\w*|ruf\w*|erinnere?)\b|\b(bauen|zerlegen|zerleg|baue|bau mir|modell|vorlage|hologramm|boeing|airbus|ice ?\d|wohnung|auto|flugzeug)\b/;
const VERGLEICH = /\b(wie (sah|hat) (es|das) (da |dort )?(vor|früher|frueher)|vergleich(sbild)?|früher|frueher|vorher|davor|älteres bild|aelteres bild)\b/;
const ZEIT = /vor (einem|einer|\d+|zwei|drei|vier|fünf|fuenf|sechs|zehn) ?(tag|tagen|woche|wochen|monat|monaten|jahr|jahren)\b/;
const ZAHL = { einem: 1, einer: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, fuenf: 5, sechs: 6, zehn: 10 };
function tageAus(t) {
  const m = t.match(ZEIT);
  if (!m) return null;
  const n = /^\d+$/.test(m[1]) ? Number(m[1]) : ZAHL[m[1]] || 1;
  const e = m[2];
  return n * (e.startsWith("tag") ? 1 : e.startsWith("woche") ? 7 : e.startsWith("monat") ? 30 : 365);
}

function ortAus(t) {
  const kurz = t
    .replace(/^(?:ja |gerne |ok |okay |äh |ähm |also |dann )+/, "")
    .replace(/^(?:(?:zeig|zeige|geh|gehe|flieg|fliege|bring|schau|schaue|guck|zoom|überwach|ueberwach|überwache|ueberwache|beobachte)(?: mich| mir| uns)?(?: mal)?(?: bitte)?(?: auf| in| nach| zu| zum| zur)? |wo ist |wo liegt |was ist mit )/, "")
    .replace(/^(?:das land |den staat |die stadt |den ort )/, "")
    .replace(/ (?:bitte|mal|an|zeigen|ansehen|anschauen|von oben|aus der luft|aus dem all)$/, "")
    .trim();
  if (!kurz || kurz.length < 2 || kurz.split(" ").length > 6 || KEIN_ORT.test(kurz) || BEFEHL.test(kurz)) return null;
  if (!/^[\p{L}\d .'’&-]{2,60}$/u.test(kurz)) return null;
  return kurz;
}

const groß = (s) => String(s).replace(/(^|\s)(\p{Ll})/gu, (m, a, b) => a + b.toUpperCase());

// Bekannte Orte eindeutig machen (sonst findet OpenStreetMap z. B. das „Pentagone“ in Brüssel).
// Geprüft mit Nominatim am 12.12.2026.
// v9.5.0: mit festen Koordinaten (Wikipedia/Wikidata), damit der Globus SOFORT hinfliegt, während das Dossier noch lädt.
const BEKANNT = [
  [/^(?:the )?pentagon$/, "The Pentagon, Arlington", [38.8719, -77.0563, "Pentagon"]],
  [/^area ?51$/, "Area 51", [37.2350, -115.8111, "Area 51"]],
  [/^camp david$/, "Camp David", [39.6483, -77.4650, "Camp David"]],
  [/^(?:das |the )?(?:world trade center|wtc|one world trade center)$/, "One World Trade Center", [40.7127, -74.0134, "One World Trade Center"]],
  [/^fort knox$/, "Fort Knox Bullion Depository", [37.8835, -85.9655, "Fort Knox"]],
  [/^(?:berliner )?fernsehturm(?: berlin)?$/, "Berliner Fernsehturm", [52.5208, 13.4094, "Berliner Fernsehturm"]],
  [/^(?:kolosseum|colosseum|kolosseum in rom)$/, "Kolosseum, Piazza del Colosseo", [41.8902, 12.4922, "Kolosseum"]],
  [/^(?:weiße|weisse|weißen|weissen) haus$|^white house$/, "Weißes Haus, Washington", [38.8977, -77.0365, "Weißes Haus"]],
  [/^kreml$/, "Kreml, Moskau", [55.7520, 37.6175, "Kreml"]],
  [/^freiheitsstatue$/, "Freiheitsstatue, New York", [40.6892, -74.0445, "Freiheitsstatue"]],
  [/^eiffelturm$/, "Eiffelturm", [48.8584, 2.2945, "Eiffelturm"]],
];
const bekanntePunkt = (roh) => { const k = String(roh).toLowerCase().trim().replace(/^(?:der|den|dem|die|das) /, ""); for (const [re, , p] of BEKANNT) if (re.test(k)) return p; return null; };
export const eindeutig = (roh) => { const k = String(roh).toLowerCase().trim(); for (const [re, q] of BEKANNT) if (re.test(k)) return q; return roh; };

const ORT_VERB = /^(?:(?:ja|gerne|ok|okay|also|dann) )*(?:zeig|zeige|geh|gehe|flieg|fliege|bring|schau|schaue|guck|zoom|überwach|ueberwach|überwache|ueberwache|beobachte)\b|^(?:wo ist|wo liegt|was ist mit)\b/;
// v12.0.0 Tempo: Friday antwortet nach höchstens 2,5 s (bekannter Ort: 0,6 s). Das Dossier lädt weiter, das Dashboard zeigt es
// und liest es vor, sobald es fertig ist (dashboard/globus-fokus.js ortZeigen). Früher wartete Friday bis zu 9 s stumm.
// Nur ein nackter Satz ohne „zeig mir“ wartet länger, weil erst die Karte sagt, ob es überhaupt ein Ort ist.
async function zeigeOrt(anfrage, kanal, { warteMs, ausdruecklich = true } = {}) {
  warteMs ??= ausdruecklich ? 2500 : 6000;
  const roh = anfrage.replace(/^(?:der|den|dem|die|das) /, "");
  const land = findeLand(roh);
  if (land) {
    let tiefe = "";
    try { tiefe = sprechText(await getTiefenlage(land, { frist: 7000 })); } catch { /* nur zeigen */ }
    zustand.set(kanal, { bis: Date.now() + UEW_MS, ort: { lat: land.lat, lon: land.lon, name: land.name } });
    const name = sprechName(land);
    return {
      answer: `${pick([`Okay Boss, ${name}.`, `${name.charAt(0).toUpperCase() + name.slice(1)}, ich bin drauf.`])} ${tiefe || "Zu den Lage-Quellen komme ich gerade nicht durch, aber der Globus steht."} Welchen Ort soll ich mir genauer ansehen?`.replace(/\s+/g, " ").trim(),
      actions: ["weltgeschehen", `fokus:land:${land.id}|${land.lat}|${land.lon}|${land.name}`, "zuhoeren"],
    };
  }
  const job = starteJob(eindeutig(roh), { sprechen: true });
  // v9.5.0: Bekannter Ort → Globus fliegt sofort hin (Aktion fokus:hin), Friday wartet nur kurz auf das Dossier.
  const punkt = bekanntePunkt(roh);
  const hin = punkt ? [`fokus:hin:${punkt[0]}|${punkt[1]}|${punkt[2]}`] : [];
  if (punkt) warteMs = Math.min(warteMs, 600);
  const fertig = await Promise.race([job.promise, new Promise((r) => setTimeout(() => r(undefined), warteMs))]);
  if (job.status === "fehler") {
    // Nur ein nackter Satz ohne „zeig mir …“ und nichts auf der Karte? Dann war es wohl kein Ort → andere Befehle ran.
    if (!ausdruecklich && job.code === 404) return null;
    zustand.set(kanal, { bis: Date.now() + UEW_MS, ort: zustand.get(kanal)?.ort || null });
    if (job.code === 403) return { answer: job.fehler, actions: ["zuhoeren"] };
    if (job.code === 503) return { answer: job.fehler, actions: [] };
    return { answer: `${job.fehler} Sag mir bitte das Land dazu, zum Beispiel „Paris in Frankreich“.`, actions: ["zuhoeren"] };
  }
  if (!fertig) {
    zustand.set(kanal, { bis: Date.now() + UEW_MS, ort: null, jobId: job.id });
    return { answer: punkt ? `Okay Boss, ich fliege zu ${groß(roh)}.` : `Okay Boss, ich schaue mir ${groß(roh)} an. Karte, Lexikon und Satellitenbilder laufen gerade ein.`, actions: ["weltgeschehen", ...hin, `fokus:ort:${job.id}`] };
  }
  job.gesprochen = true;
  const d = fertig;
  zustand.set(kanal, { bis: Date.now() + UEW_MS, ort: { lat: d.ort.lat, lon: d.ort.lon, name: d.name, dossierId: d.id } });
  let bildSatz = "";
  try { bildSatz = bilderSatz(await Promise.race([bilderAmOrt(d.ort.lat, d.ort.lon), new Promise((_, n) => setTimeout(() => n(new Error("zu langsam")), punkt ? 1500 : 3000))])); }
  catch { bildSatz = "Die Satellitenbilder lade ich gerade noch, das Aufnahmedatum steht gleich am Bild."; }
  return {
    answer: `Okay Boss, ${d.name}. ${d.sprechtext || ""} ${bildSatz}`.replace(/\s+/g, " ").trim(),
    actions: ["weltgeschehen", ...hin, `fokus:ort:${job.id}`],
  };
}

/** Ort noch in Arbeit? Kurz auf das Dossier warten (Bildvergleich und Akten-Folgefrage). Räumt den Timer immer auf. */
async function ortAusZustand(st, { timeoutMs = 15000, jobLaden = holeJob } = {}) {
  if (!st) return null;
  if (st.ort) return st.ort;
  if (!st.jobId) return null;
  const job = jobLaden(st.jobId);
  if (!job?.promise) return null;
  let timer;
  const d = await Promise.race([
    Promise.resolve(job.promise).catch(() => null),
    new Promise((r) => { timer = setTimeout(() => r(null), timeoutMs); }),
  ]).finally(() => clearTimeout(timer));
  if (d?.ort) st.ort = { lat: d.ort.lat, lon: d.ort.lon, name: d.name, dossierId: d.id };
  return st.ort || null;
}

async function vergleich(t, kanal) {
  const st = zustand.get(kanal);
  await ortAusZustand(st);
  const o = st?.ort;
  if (!o) return { answer: "Sag mir zuerst einen Ort, Boss. Dann suche ich ein älteres Bild zum Vergleich.", actions: ["zuhoeren"] };
  const tage = tageAus(t);
  st.bis = Date.now() + UEW_MS;
  try {
    const b = await bilderAmOrt(o.lat, o.lon, { tage });
    return { answer: bilderSatz(b, { tage }), actions: ["weltgeschehen", `fokus:vergleich:${tage || 0}`] };
  } catch (e) {
    return { answer: `Das öffentliche Bildarchiv antwortet gerade nicht (${e.message}).`, actions: [] };
  }
}

// ---------------------------------------------------------------- Ebenen (nur eine Ebene, keine Nachrichten)
const ZEIG = /^(bitte )?(zeig|zeige|öffne|oeffne|mach|schalt(e)?|blend(e)?)( mir| uns)?( mal)?( bitte)?( jetzt)?( die| alle| das)? /;
const SAT_ISS = /\bsatelliten?\b.*\b(iss|raumstation)\b|\b(iss|raumstation)\b.*\bsatelliten?\b/;
// v6.1.0 – Kevin: „Zeig mir die ISS“ → nur die ISS mit Infos und die übrigen Satelliten, keine anderen Ebenen.
const NUR_ISS = /\b(iss|internationale raumstation)\b/;
const ISS_NORAD = 25544;

async function ebene(t) {
  if (!ZEIG.test(t) && !/^(die |alle )?(erdbeben|beben|waldbrände|waldbraende|feuer|brände|braende|vulkane|unwetter|stürme|stuerme)( an| zeigen| bitte)?$/.test(t)) return null;
  if (SAT_ISS.test(t) || (NUR_ISS.test(t) && !/(überfl|ueberfl|sehen kann|sichtbar)/.test(t))) {
    const [sat, iss] = await Promise.all([satellitenZahlen().catch(() => null), getISS().catch(() => null)]);
    const teile = [];
    if (iss) teile.push(`Hier ist die ISS. Sie fliegt gerade in ${z(Math.round(iss.hoehe_km))} Kilometern Höhe über der ${iss.ueber || "Erde"}, mit ${z(Math.round(iss.geschwindigkeit_kmh / 100) * 100)} Kilometern pro Stunde. Einmal um die Erde braucht sie etwa 92 Minuten.`);
    else teile.push(sat ? "Hier ist die ISS. Ihre Live-Position bekomme ich gerade nicht, die Bahn rechne ich aus den Bahndaten." : "Die ISS-Position bekomme ich gerade nicht.");
    if (sat) teile.push(`Drumherum siehst du alle ${z(sat.anzahl)} öffentlich gelisteten aktiven Satelliten, sonst nichts. Die Bahndaten sind vom ${new Date(sat.stand || Date.now()).toLocaleDateString("de-DE")}.`);
    // Mit Bahndaten: ISS im Globus auswählen (Steckbrief) und alle Satelliten zeigen.
    // Ohne Bahndaten: nur die Live-Karte der ISS (wheretheiss.at).
    const actions = sat ? ["weltgeschehen", "fokus:satelliten", `satellit:${ISS_NORAD}`, "sat_alle"] : ["weltgeschehen", "fokus:satelliten", "iss_marker"];
    return { answer: teile.join(" "), actions };
  }
  if (/\b(erdbeben|beben)\b/.test(t)) {
    const q = await getQuakes().catch(() => null);
    if (!q) return { answer: "Die Erdbeben-Daten der USGS bekomme ich gerade nicht.", actions: ["weltgeschehen", "fokus:erdbeben", "erdbeben"] };
    const top = q[0];
    return {
      answer: q.length ? `Ich zeige dir ${z(q.length)} Erdbeben ab Stärke 2,5 aus den letzten 48 Stunden. Das stärkste hatte ${String(top.staerke).replace(".", ",")}, ${top.ort ? `bei ${top.ort}` : ""}.`.replace(/, \.$/, ".") : "In den letzten 48 Stunden meldet die USGS kein Erdbeben ab Stärke 2,5.",
      actions: ["weltgeschehen", "fokus:erdbeben", "erdbeben"],
    };
  }
  const ev = /\b(feuer|waldbrände|waldbraende|waldbrand|brände|braende)\b/.test(t) ? "feuer" : /\bvulkan/.test(t) ? "vulkane" : /\b(unwetter|stürme|stuerme|sturm|hurrikan|taifun)\b/.test(t) ? "stuerme" : null;
  if (!ev) return null;
  const e = await getEonet().catch(() => null);
  const n = e?.[ev]?.length || 0;
  const name = { feuer: "aktive Brandgebiete (NASA, letzte 24 Stunden)", vulkane: "aktive Vulkane (NASA EONET, letzte 48 Stunden)", stuerme: "Stürme und Unwetter (NASA EONET, letzte 48 Stunden)" }[ev];
  const akt = { feuer: "feuer", vulkane: "vulkane", stuerme: "unwetter" }[ev];
  return { answer: e ? `Ich zeige dir ${z(n)} ${name}.${n && e[ev][0].titel ? ` Zum Beispiel: ${e[ev][0].titel}.` : ""}` : "Die NASA-Daten bekomme ich gerade nicht.", actions: ["weltgeschehen", `fokus:${akt}`, akt] };
}

// ---------------------------------------------------------------- Einstieg
/** Schnellbefehl ohne Claude. Gibt { answer, actions } oder null. */
// v5.9.1 – Kevin: „Zeig mir offizielle Dokumente zur Area 51 / zum World Trade Center“ → ein Satz für alles:
// Globus fliegt hin, Satellitenbild jetzt + früher, Akte, und echte öffentliche Dokumente zum Ort mit markierter Stelle.
export const DOK_ORT = /^(?:bitte )?(?:zeig|zeige|öffne|oeffne|hol|such|suche|gib)(?: mir| uns)?(?: mal)?(?: bitte)?(?: (?:die|alle|ein paar|einige))? (?:(?:offizielle|offiziellen|amtliche|amtlichen|öffentliche|öffentlichen|oeffentliche|oeffentlichen|freigegebene|freigegebenen|geheime|geheimen|echte|echten) )*(?:dokumente|dokument|akten|akte|unterlagen|berichte|bericht|papiere)(?: und (?:bilder|fotos|satellitenbilder))? (?:zu|zur|zum|über|ueber|von|vom|aus|zu der|zu dem|zu den|über die|über das|über den|ueber die|ueber das|ueber den) (.{2,60})$/;
const AKTEN_FOLGE = /^(?:bitte )?(?:zeig|zeige|öffne|oeffne|hol)(?: mir)?(?: mal)?(?: die| alle)? (?:offiziellen |amtlichen |echten )?(?:akten|akte|dokumente|unterlagen)(?: dazu| davon| zu dem ort)?$/;
const ohneArtikel = (o) => o.replace(/^(?:der|den|dem|die|das|the) /, "").trim();

function aktenAktion(akten, kanal) {
  if (kanal) merkeOffen(kanal, akten[0].id, akten.length);
  return `dok:ort:${akten.map((a) => `${a.id}~${encodeURIComponent(a.wort)}`).join(",")}`;
}
// v9.5.0 (Kevin: „Redefluss mit Infos verbessern“): Friday sagt, WAS die Akte ist, und wie man weiterkommt.
function aktenSatz(akten) {
  const a = akten[0];
  const anzahl = akten.length === 1 ? "eine echte, öffentliche Akte" : `${akten.length === 2 ? "zwei" : akten.length === 3 ? "drei" : akten.length} echte, öffentliche Akten`;
  const erste = `Ich schlage zuerst ${a.kurz} auf${a.info ? `, ${a.info}` : ""}. Die Stelle zu „${a.wort}“ markiere ich dir.`;
  const weiter = akten.length > 1
    ? `Danach liegt noch ${akten.slice(1).map((x) => x.kurz).join(" und ")} bereit. Sag einfach „nächste Seite“ oder „nächste Akte“.`
    : "Sag einfach „nächste Seite“, oder „übersetz mir das“.";
  return `Dazu habe ich ${anzahl}. ${erste} ${weiter}`;
}

function mitAktenHinweis(r, ort, kanal) {
  const akten = aktenZumOrt(ort);
  if (!akten.length || !r?.actions?.some((a) => a.startsWith("fokus:ort:"))) return r;
  const st = zustand.get(kanal);
  if (st) st.akten = akten;
  return { ...r, answer: `${r.answer} Ich habe dazu auch echte Akten. Sag: zeig mir die Akten.`, actions: [...new Set([...r.actions, "zuhoeren"])] };
}

async function ortMitAkten(ortRoh, kanal) {
  const ort = ohneArtikel(ortRoh);
  const akten = aktenZumOrt(ort);
  zustand.set(kanal, { bis: Date.now() + UEW_MS, ort: zustand.get(kanal)?.ort || null });
  const r = await zeigeOrt(ort, kanal);
  const ortOk = r.actions.some((a) => a.startsWith("fokus:ort:") || a.startsWith("fokus:land:"));
  if (!akten.length) {
    return { ...r, answer: `${r.answer} Amtliche Dokumente zu ${groß(ort)} habe ich in meiner Akte nicht. Ich erfinde keine, du siehst nur, was öffentlich ist.`.replace(/\s+/g, " ").trim() };
  }
  const st = zustand.get(kanal);
  if (st) st.akten = akten;
  return {
    answer: `${ortOk ? r.answer : ""} ${aktenSatz(akten)}`.replace(/\s+/g, " ").trim(),
    actions: [...new Set([...(ortOk ? r.actions : ["weltgeschehen"]), aktenAktion(akten, kanal)])],
  };
}

export async function quickCommand(text, channel = "web") {
  const t = norm(text).replace(ANREDE, "");
  if (!t || t.length > 120) return null;
  const dokOrt = t.match(DOK_ORT);
  if (dokOrt) return ortMitAkten(dokOrt[1], channel);
  if (UEW_START.test(t)) {
    zustand.set(channel, { bis: Date.now() + UEW_MS, ort: null });
    return { answer: pick(GRUSS), actions: ["weltgeschehen", "fokus:ueberwachung", "zuhoeren"] };
  }
  const st = zustand.get(channel);
  const aktiv = st && Date.now() < st.bis;
  if (aktiv) {
    if (ENDE.test(t) || NEIN.test(t)) { zustand.delete(channel); return { answer: pick(["Überwachung beendet, Boss.", "Okay, ich schaue weg. Fürs Erste."]), actions: ["fokus:aus"] }; }
    if (VERGLEICH.test(t) || (ZEIT.test(t) && /\b(aus|bild|aussah|sah)\b/.test(t))) return vergleich(t, channel);
    if (AKTEN_FOLGE.test(t)) {
      // Lädt das Dossier noch? Dann kurz warten, damit „Zeig mir die Akten“ direkt nach dem Ort klappt.
      const ortName = st.ort?.name || (await ortAusZustand(st))?.name;
      const akten = st.akten || (ortName ? aktenZumOrt(ortName) : []);
      if (!akten.length) return { answer: `Zu ${st.ort?.name || "diesem Ort"} habe ich keine amtlichen Dokumente. Ich erfinde keine.`, actions: [] };
      return { answer: aktenSatz(akten), actions: ["weltgeschehen", aktenAktion(akten, channel)] };
    }
  } else if (ENDE.test(t)) return null;
  const eb = await ebene(t);
  if (eb) return eb;
  if (aktiv) {
    const ort = ortAus(t);
    if (ort) {
      const r = await zeigeOrt(ort, channel, { ausdruecklich: ORT_VERB.test(t) });
      if (r) return mitAktenHinweis(r, ort, channel);
    }
  }
  // Außerhalb der Überwachung: „zeig mir den Flughafen BER“, „Dossier über …“ → ebenfalls im Globus (früher Reiter „Dossier“).
  const w = erkenneWunsch(text);
  if (w) return mitAktenHinweis(await zeigeOrt(w.anfrage, channel), w.anfrage, channel);
  return null;
}

/** Nur für Tests. */
export function vergiss(kanal) { if (kanal) zustand.delete(kanal); else zustand.clear(); }
export const _intern = { ortAus, tageAus, ortAusZustand };

/** Dashboard: Ort zum fertigen Auftrag + Bilder (für die Überwachungs-Ansicht im Globus). */
export function globusFokusRouten(app, asyncRoute) {
  app.get("/api/fokus/ort/:dossierId", asyncRoute(async (req, res) => {
    const d = ladeDossier(req.params.dossierId);
    if (!d) return res.status(404).json({ error: "Ort nicht gefunden" });
    const fakten = (d.angaben || []).filter((a) => !["webseite", "plz"].includes(a.feld)).slice(0, 8).map((a) => ({ label: a.label, wert: a.wert, quelle: a.quelle }));
    res.json({
      id: d.id, name: d.name, typ: d.typ, eingeschraenkt: d.eingeschraenkt, ort: { lat: d.ort.lat, lon: d.ort.lon, bbox: d.ort.bbox, beschreibung: d.ort.beschreibung, adresse: d.ort.adresse },
      kurztext: d.kurztext, fakten, sprechtext: d.sprechtext,
      quellen: (d.quellen || []).filter((q) => q.status === "ok").map((q) => ({ name: q.name, url: q.url || q.link || null })),
    });
  }));
}
