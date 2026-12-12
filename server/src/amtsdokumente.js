// Offizielle Dokumente (v5.9.0) – Kevins Wunsch: „Friday, zeig mir offizielle Dokumente“ → Friday schlägt echte,
// öffentliche Dokumente als A4-Seiten auf, blättert zur gesuchten Stelle und markiert sie farbig.
// Nur echte amtliche/öffentliche Texte:
//   • deutsche Bundesgesetze von gesetze-im-internet.de (Bundesamt für Justiz, amtliche Werke sind gemeinfrei, § 5 UrhG)
//   • historische Urkunden von Wikisource (gemeinfrei)
// Friday erfindet keinen Text: was sie markiert und vorliest, steht wörtlich im geladenen Dokument.
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "./config.js";

const ORDNER = path.join(DATA_DIR, "amtsdokumente");
const ALTER_MS = 7 * 24 * 3600e3;
let fetchFn = (...a) => globalThis.fetch(...a);
/** Nur für Tests. */
export function setzeFetch(fn) { fetchFn = fn || ((...a) => globalThis.fetch(...a)); speicher.clear(); }

// art "gii" = gesetze-im-internet.de (Kürzel = Ordnername dort), art "ws" = Wikisource (Seite).
export const KATALOG = [
  { id: "gg", titel: "Grundgesetz für die Bundesrepublik Deutschland", kurz: "Grundgesetz", art: "gii", pfad: "gg", worte: ["grundgesetz", "gg", "verfassung deutschlands", "deutsche verfassung"] },
  { id: "stgb", titel: "Strafgesetzbuch", kurz: "Strafgesetzbuch", art: "gii", pfad: "stgb", worte: ["strafgesetzbuch", "stgb", "strafgesetz"] },
  { id: "bgb", titel: "Bürgerliches Gesetzbuch", kurz: "BGB", art: "gii", pfad: "bgb", worte: ["bürgerliches gesetzbuch", "buergerliches gesetzbuch", "bgb"] },
  { id: "stvo", titel: "Straßenverkehrs-Ordnung", kurz: "Straßenverkehrsordnung", art: "gii", pfad: "stvo_2013", worte: ["straßenverkehrsordnung", "strassenverkehrsordnung", "straßenverkehrs ordnung", "stvo"] },
  { id: "bndg", titel: "Gesetz über den Bundesnachrichtendienst (BND-Gesetz)", kurz: "BND-Gesetz", art: "gii", pfad: "bndg", worte: ["bnd gesetz", "bnd-gesetz", "bndg", "gesetz über den bundesnachrichtendienst"] },
  { id: "g10", titel: "Artikel 10-Gesetz (Brief-, Post- und Fernmeldegeheimnis)", kurz: "Artikel-10-Gesetz", art: "gii", pfad: "g10_2001", worte: ["artikel 10 gesetz", "artikel-10-gesetz", "g10", "g 10 gesetz"] },
  { id: "luftsig", titel: "Luftsicherheitsgesetz", kurz: "Luftsicherheitsgesetz", art: "gii", pfad: "luftsig", worte: ["luftsicherheitsgesetz", "luftsig"] },
  { id: "waffg", titel: "Waffengesetz", kurz: "Waffengesetz", art: "gii", pfad: "waffg_2002", worte: ["waffengesetz", "waffg"] },
  { id: "aufenthg", titel: "Aufenthaltsgesetz", kurz: "Aufenthaltsgesetz", art: "gii", pfad: "aufenthg_2004", worte: ["aufenthaltsgesetz", "aufenthg"] },
  { id: "bdsg", titel: "Bundesdatenschutzgesetz", kurz: "Datenschutzgesetz", art: "gii", pfad: "bdsg_2018", worte: ["bundesdatenschutzgesetz", "datenschutzgesetz", "bdsg"] },
  { id: "ifsg", titel: "Infektionsschutzgesetz", kurz: "Infektionsschutzgesetz", art: "gii", pfad: "ifsg", worte: ["infektionsschutzgesetz", "ifsg"] },
  { id: "aemr", titel: "Allgemeine Erklärung der Menschenrechte (UN, 1948)", kurz: "Menschenrechte", art: "ws", wiki: "de", seite: "Allgemeine Erklärung der Menschenrechte", worte: ["menschenrechte", "allgemeine erklärung der menschenrechte", "erklärung der menschenrechte", "menschenrechtserklärung"] },
  { id: "us-verfassung", titel: "Constitution of the United States of America (1787)", kurz: "US-Verfassung", art: "ws", wiki: "en", seite: "Constitution of the United States of America", worte: ["us verfassung", "us-verfassung", "amerikanische verfassung", "verfassung der usa", "verfassung der vereinigten staaten", "us constitution", "constitution"] },
  { id: "us-unabhaengigkeit", titel: "United States Declaration of Independence (1776)", kurz: "Unabhängigkeitserklärung", art: "ws", wiki: "en", seite: "United States Declaration of Independence", worte: ["unabhängigkeitserklärung", "unabhaengigkeitserklaerung", "declaration of independence"] },
];
const QUELLE = { gii: { name: "gesetze-im-internet.de (Bundesamt für Justiz)", lizenz: "amtliches Werk, gemeinfrei (§ 5 UrhG)" }, ws: { name: "Wikisource", lizenz: "gemeinfrei" } };

// ---------------------------------------------------------------- Text-Helfer
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", sect: "§", auml: "ä", ouml: "ö", uuml: "ü", Auml: "Ä", Ouml: "Ö", Uuml: "Ü", szlig: "ß", ndash: "–", mdash: "—", bdquo: "„", ldquo: "“", rdquo: "”", lsquo: "‘", rsquo: "’", hellip: "…" };
export function entities(s) {
  return String(s || "")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => ENT[n] ?? m);
}
export const reinText = (html) => entities(String(html || "").replace(/<br\s*\/?>/gi, " ").replace(/<\/(dt|dd|li|p)>/gi, " ").replace(/<[^>]+>/g, "").replace(/<\/?[a-z][^>]*$/i, "")).replace(/\s+/g, " ").trim();

/** gesetze-im-internet.de: ganze Seite (BJNR….html) → Abschnitte. */
export function parseGii(html) {
  const abschnitte = [];
  let gliederung = "";
  const teile = String(html).split(/<div class="jnnorm"/).slice(1);
  for (const t of teile) {
    const titelAttr = (t.match(/^[^>]*title="([^"]*)"/) || [])[1] || "";
    if (titelAttr === "Gliederung") {
      const h = t.match(/<h2>([\s\S]*?)<\/h2>/);
      if (h) gliederung = reinText(h[1].replace(/<br\s*\/?>/gi, " – "));
      continue;
    }
    const nr = reinText((t.match(/<span class="jnenbez">([\s\S]*?)<\/span>/) || [])[1] || "");
    const titel = reinText((t.match(/<span class="jnentitel">([\s\S]*?)<\/span>/) || [])[1] || "");
    const koerper = t.split(/class="jnhtml"/)[1] || "";
    let absaetze = [...koerper.matchAll(/<div class="jurAbsatz">([\s\S]*?)<\/div>/g)].map((m) => reinText(m[1])).filter(Boolean);
    if (!absaetze.length) { const r = reinText(koerper.replace(/^[^>]*>/, "")); if (r) absaetze = [r]; }
    if (!nr && !titel && !absaetze.length) continue;
    abschnitte.push({ nr, titel, gliederung, text: absaetze });
  }
  return abschnitte;
}

/** Wikisource (action=parse HTML) → Abschnitte (Überschrift + Absätze). */
export function parseWikisource(html) {
  const sauber = String(html)
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<(div|table)[^>]*class="[^"]*(ws-noexport|noprint|wst-header|navbox|similar)[^"]*"[\s\S]*?<\/\1>/gi, "")
    .replace(/<sup[^>]*class="[^"]*reference[^"]*"[\s\S]*?<\/sup>/gi, "");
  const abschnitte = [];
  let akt = { nr: "", titel: "Einleitung", gliederung: "", text: [] };
  const re = /<(h[1-4])[^>]*>([\s\S]*?)<\/\1>|<p[^>]*>([\s\S]*?)<\/p>|<li[^>]*>([\s\S]*?)<\/li>|<dd[^>]*>([\s\S]*?)<\/dd>/gi;
  for (const m of sauber.matchAll(re)) {
    if (m[1]) {
      if (akt.text.length) abschnitte.push(akt);
      const kopf = reinText(m[2]).replace(/\[\s*(bearbeiten|edit)\s*\]/gi, "").trim();
      akt = { nr: kopf, titel: "", gliederung: "", text: [] };
    } else {
      const s = reinText(m[3] ?? m[4] ?? m[5]);
      if (s && s.length > 1) akt.text.push(s);
    }
  }
  if (akt.text.length) abschnitte.push(akt);
  return abschnitte;
}

// ---------------------------------------------------------------- Laden (mit Zwischenspeicher auf dem Mac)
const speicher = new Map();
const datei = (id) => path.join(ORDNER, `${id}.json`);
async function holeText(url, { latin1 = false } = {}) {
  const r = await fetchFn(url, { signal: AbortSignal.timeout(20000), headers: { "User-Agent": "F.R.Ai.D.A.Y/5.9 (privater Assistent; nur oeffentliche Daten)" } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  if (!latin1) return r.text();
  return new TextDecoder("latin1").decode(await r.arrayBuffer());
}

export function findeEintrag(id) { return KATALOG.find((k) => k.id === id) || null; }

export async function lade(id, { frisch = false } = {}) {
  const k = findeEintrag(id);
  if (!k) throw Object.assign(new Error("Dieses Dokument kenne ich nicht."), { status: 404 });
  const m = speicher.get(id);
  if (!frisch && m && Date.now() - Date.parse(m.abgerufen) < ALTER_MS) return m;
  if (!frisch && !m) {
    try { const d = JSON.parse(fs.readFileSync(datei(id), "utf8")); if (Date.now() - Date.parse(d.abgerufen) < ALTER_MS) { speicher.set(id, d); return d; } } catch { /* neu laden */ }
  }
  let abschnitte, url;
  if (k.art === "gii") {
    const basis = `https://www.gesetze-im-internet.de/${k.pfad}/`;
    const index = await holeText(basis, { latin1: true });
    const bjnr = (index.match(/BJNR\d+\.html/) || [])[0];
    if (!bjnr) throw new Error("Gesamtausgabe nicht gefunden");
    url = basis + bjnr;
    abschnitte = parseGii(await holeText(url, { latin1: true }));
  } else {
    const api = `https://${k.wiki}.wikisource.org/w/api.php?action=parse&page=${encodeURIComponent(k.seite.replace(/ /g, "_"))}&prop=text&format=json&formatversion=2&redirects=1`;
    const j = JSON.parse(await holeText(api));
    if (j.error) throw new Error(j.error.info || "Seite fehlt");
    url = `https://${k.wiki}.wikisource.org/wiki/${encodeURIComponent(k.seite.replace(/ /g, "_"))}`;
    abschnitte = parseWikisource(j.parse?.text || "");
  }
  if (!abschnitte.length) throw new Error("Das Dokument war leer");
  const d = { id, titel: k.titel, kurz: k.kurz, quelle: QUELLE[k.art].name, lizenz: QUELLE[k.art].lizenz, url, abgerufen: new Date().toISOString(), abschnitte };
  speicher.set(id, d);
  try { fs.mkdirSync(ORDNER, { recursive: true }); fs.writeFileSync(datei(id), JSON.stringify(d)); } catch { /* nur Zwischenspeicher */ }
  return d;
}

// ---------------------------------------------------------------- Suchen
const ROEM = [["M", 1000], ["CM", 900], ["D", 500], ["CD", 400], ["C", 100], ["XC", 90], ["L", 50], ["XL", 40], ["X", 10], ["IX", 9], ["V", 5], ["IV", 4], ["I", 1]];
export const roemisch = (n) => { let s = ""; for (const [r, v] of ROEM) while (n >= v) { s += r; n -= v; } return s; };
const ZAHLWORT = { eins: 1, ein: 1, erste: 1, ersten: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, fuenf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12, zwoelf: 12, zwanzig: 20 };
const zahl = (s) => (/^\d+$/.test(s) ? Number(s) : ZAHLWORT[s] || null);

/** Sucht eine Stelle: { nummer: "5" | art: "artikel"|"paragraf" } oder { wort }. */
export function suche(doc, { nummer = null, art = null, wort = null } = {}) {
  const A = doc.abschnitte;
  if (nummer) {
    const n = String(nummer).toLowerCase().replace(/\s+/g, "");
    const zahlTeil = Number(n.match(/^\d+/)?.[0]);
    const muster = [
      new RegExp(`^(art(ikel)?\\.?|§)\\s*${n.replace(/([a-z])$/, "\\s*$1")}$`, "i"),
      new RegExp(`^(article|amendment|artikel)\\s+(${n}|${zahlTeil ? roemisch(zahlTeil) : "x^"})\\b\\.?`, "i"),
    ];
    let i = A.findIndex((a) => muster.some((re) => re.test(a.nr.trim())));
    if (i < 0 && zahlTeil) i = A.findIndex((a) => new RegExp(`^(art(ikel)?|§|article|artikel)\\.?\\s*(${zahlTeil}|${roemisch(zahlTeil)})\\b`, "i").test(a.nr.trim()));
    if (i < 0) return null;
    return { abschnitt: i, absatz: 0, markiere: null, ganz: true, treffer: 1 };
  }
  if (wort) {
    const w = String(wort).toLowerCase().trim();
    if (w.length < 2) return null;
    let erster = null, treffer = 0;
    A.forEach((a, i) => {
      const titelHit = `${a.nr} ${a.titel}`.toLowerCase().includes(w);
      a.text.forEach((t, j) => {
        if (t.toLowerCase().includes(w)) { treffer++; if (!erster) erster = { abschnitt: i, absatz: j }; }
      });
      if (titelHit && !erster) erster = { abschnitt: i, absatz: 0 };
    });
    if (!erster) return null;
    return { ...erster, markiere: w, ganz: false, treffer: Math.max(1, treffer) };
  }
  return null;
}

// ---------------------------------------------------------------- Sprache
const norm = (t) => String(t || "").toLowerCase().replace(/[„“"!?.,]/g, " ").replace(/\s+/g, " ").trim();
const ANREDE = /^(hey |hallo |ok |okay )?(friday|freitag)[,]? /;
const pick = (l) => l[Math.floor(Math.random() * l.length)];
const WARTE_MS = 10 * 60 * 1000;
const offen = new Map(); // Kanal -> { doc, bis, katalog }

const START = /^(bitte )?((zeig|zeige|öffne|oeffne|hol)( mir| uns)?( mal)? (die |ein paar |einige )?|ich (will|möchte|moechte) (die )?)?(offizielle(n)?|amtliche(n)?|öffentliche(n)?|oeffentliche(n)?) (dokumente|akten|unterlagen|urkunden|gesetze|papiere)( sehen| zeigen| bitte)?$/;
const ZU = /^((schließ|schliess|mach)(e)? (die |das )?(dokumente?|akten?|gesetz|buch)( zu)?|dokumente? (zu|schließen|schliessen)|leg (das|die) (dokument|akte|gesetz)e? weg)$/;
const NUMMER = /\b(artikel|art|paragraf|paragraph|paragrafen|paragraphen|§|article|amendment)\s*(\d{1,3}\s?[a-z]?|eins|zwei|drei|vier|fünf|fuenf|sechs|sieben|acht|neun|zehn|elf|zwölf|zwoelf|zwanzig)\b/;
const SUCHWORT = /\b(?:such(?:e)?|find(?:e)?|zeig(?:e)?(?: mir)?(?: die stelle)?|markier(?:e)?|wo steht (?:etwas |was )?)(?: (?:mal|bitte))?(?: (?:im|in der|in dem|aus dem|aus der) [\p{L}\- 0-9]+?)? (?:nach|über|ueber|zu|zum|zur|etwas über|was über|die stelle (?:mit|über|ueber|zu)|alles über)\s+(.{2,60})$/u;

function dokAusText(t) {
  let best = null;
  for (const k of KATALOG) for (const w of k.worte) {
    const re = new RegExp(`(^|[^\\p{L}])${w.replace(/[/\\^$*+?.()|[\]{}]/g, "\\$&")}([^\\p{L}]|$)`, "u");
    if (re.test(t) && (!best || w.length > best.w.length)) best = { k, w };
  }
  return best?.k || null;
}
const nummerText = (doc, a) => (a.nr ? a.nr.replace(/^Art\b/, "Artikel").replace(/^§/, "Paragraf") : doc.kurz);

function auszug(doc, f) {
  const a = doc.abschnitte[f.abschnitt];
  const roh = f.ganz ? a.text.join(" ") : a.text[f.absatz] || a.text.join(" ");
  let s = roh;
  if (s.length > 420) {
    if (f.markiere) {
      const i = s.toLowerCase().indexOf(f.markiere);
      const start = Math.max(0, s.lastIndexOf(". ", Math.max(0, i - 160)) + 1);
      s = s.slice(start, start + 400);
    } else s = s.slice(0, 400);
    s = s.replace(/\s+\S*$/, "") + " …";
  }
  return s.trim();
}

function antwortStelle(doc, f, kanal) {
  offen.set(kanal, { doc: doc.id, bis: Date.now() + WARTE_MS });
  const a = doc.abschnitte[f.abschnitt];
  const wo = `${doc.kurz}, ${nummerText(doc, a)}${a.titel ? `, ${a.titel}` : ""}`;
  const mehr = f.treffer > 1 ? ` Das Wort kommt ${f.treffer} Mal vor, ich zeige dir die erste Stelle.` : "";
  return {
    answer: `${wo}. Ich hab die Stelle markiert:${mehr} ${auszug(doc, f)}`.replace(/\s+/g, " ").trim(),
    actions: ["weltgeschehen", `dok:zeige:${doc.id}|${f.abschnitt}|${f.ganz ? "" : f.absatz}|${encodeURIComponent(f.markiere || "")}`],
  };
}

/** Schnellbefehl (ohne Claude). */
export async function quickCommand(text, channel = "web") {
  const t = norm(text).replace(ANREDE, "");
  if (!t || t.length > 140) return null;
  const st = offen.get(channel);
  const aktiv = st && Date.now() < st.bis;
  if (START.test(t) || /^(welche|was für|was fuer) (offizielle |amtliche )?dokumente (hast|kennst|gibt)/.test(t)) {
    offen.set(channel, { doc: aktiv ? st.doc : null, bis: Date.now() + WARTE_MS });
    return {
      answer: pick([
        "Hier ist mein Aktenschrank, Boss. Welches Dokument soll ich aufschlagen? Zum Beispiel das Grundgesetz, das Strafgesetzbuch, das BND-Gesetz oder die Verfassung der USA.",
        "Akten liegen bereit. Alles echt und öffentlich. Welches Dokument und welche Stelle willst du sehen?",
      ]),
      actions: ["weltgeschehen", "dok:katalog", "zuhoeren"],
    };
  }
  if (aktiv && ZU.test(t)) { offen.delete(channel); return { answer: "Akten sind zu, Boss.", actions: ["dok:zu"] }; }

  const k = dokAusText(t);
  const nm = t.match(NUMMER);
  const sw = t.match(SUCHWORT);
  // Ohne Dokument-Namen nur, wenn gerade ein Dokument offen ist (oder der Aktenschrank).
  if (!k && !aktiv) return null;
  if (!k && !nm && !sw) {
    if (aktiv && st.doc === null) return null; // Antwort passt zu keinem Dokument → normal weiter
    return null;
  }
  const id = k?.id || st?.doc;
  if (!id) return null;
  // Mit Dokument-Namen, aber ohne Zeig-/Such-Wunsch und ohne Nummer: nur im Aktenschrank (nach „welches Dokument?“) oder mit Verb.
  if (k && !nm && !sw && !aktiv && !/^(bitte )?(zeig|zeige|öffne|oeffne|schlag|lies|hol)/.test(t)) return null;
  let doc;
  try { doc = await lade(id); }
  catch (e) { return { answer: `Das ${findeEintrag(id).kurz} bekomme ich gerade nicht von ${QUELLE[findeEintrag(id).art].name}. (${e.message})`, actions: [] }; }
  if (nm) {
    const n = zahl(nm[2].replace(/\s+/g, "")) ?? nm[2].replace(/\s+/g, "");
    const f = suche(doc, { nummer: String(n) });
    if (!f) { offen.set(channel, { doc: id, bis: Date.now() + WARTE_MS }); return { answer: `Im ${doc.kurz} finde ich ${nm[1].startsWith("§") || nm[1].startsWith("para") ? "Paragraf" : "Artikel"} ${n} nicht.`, actions: ["weltgeschehen", `dok:zeige:${id}|0||`] }; }
    return antwortStelle(doc, f, channel);
  }
  if (sw) {
    const wort = sw[1].replace(/^(dem|der|den|die|das|einem|einer) /, "").replace(/ (bitte|mal)$/, "").trim();
    const f = suche(doc, { wort });
    if (!f) { offen.set(channel, { doc: id, bis: Date.now() + WARTE_MS }); return { answer: `Zu „${wort}“ steht im ${doc.kurz} nichts.`, actions: ["weltgeschehen", `dok:zeige:${id}|0||`] }; }
    return antwortStelle(doc, f, channel);
  }
  // Nur das Dokument: erste Seite aufschlagen
  offen.set(channel, { doc: id, bis: Date.now() + WARTE_MS });
  return { answer: `${doc.titel}, ${doc.abschnitte.length} Abschnitte, Stand von ${doc.quelle}. Welche Stelle suchst du? Sag zum Beispiel Artikel 5 oder such nach Pressefreiheit.`, actions: ["weltgeschehen", `dok:zeige:${id}|0||`, "zuhoeren"] };
}

/** Nur für Tests. */
export function vergiss() { offen.clear(); }

export function amtsdokumenteRouten(app, asyncRoute) {
  app.get("/api/amtsdokumente", (req, res) => res.json({ katalog: KATALOG.map((k) => ({ id: k.id, titel: k.titel, kurz: k.kurz, quelle: QUELLE[k.art].name })) }));
  app.get("/api/amtsdokumente/:id", asyncRoute(async (req, res) => {
    try { res.json(await lade(String(req.params.id))); }
    catch (e) { res.status(e.status || 502).json({ error: e.status ? e.message : `Dokument gerade nicht erreichbar (${e.message})` }); }
  }));
  app.get("/api/amtsdokumente/:id/suche", asyncRoute(async (req, res) => {
    try {
      const doc = await lade(String(req.params.id));
      const f = suche(doc, { nummer: req.query.nummer || null, wort: req.query.wort || null });
      res.json(f ? { ...f, auszug: auszug(doc, f) } : { treffer: 0 });
    } catch (e) { res.status(e.status || 502).json({ error: e.message }); }
  }));
}
