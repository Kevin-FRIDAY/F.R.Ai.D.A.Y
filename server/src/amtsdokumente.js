// Offizielle Dokumente (v5.9.0) – Kevins Wunsch: „Friday, zeig mir offizielle Dokumente“ → Friday schlägt echte,
// öffentliche Dokumente als A4-Seiten auf, blättert zur gesuchten Stelle und markiert sie farbig.
// Nur echte amtliche/öffentliche Texte:
//   • deutsche Bundesgesetze von gesetze-im-internet.de (Bundesamt für Justiz, amtliche Werke sind gemeinfrei, § 5 UrhG)
//   • historische Urkunden von Wikisource (gemeinfrei)
// Friday erfindet keinen Text: was sie markiert und vorliest, steht wörtlich im geladenen Dokument.
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "./config.js";
import { kiClient } from "./ki-client.js";
import { recordUsage, isCreditError, markEmpty, brainModel } from "./energie.js";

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
  // v5.9.1: echte öffentliche Akten zu Orten (Kevin: „zeig mir offizielle Dokumente zur Area 51“).
  // orte = Schlüssel aus ortSchluessel(), wort = Stelle, die Friday dort markiert. Links am 12.12.2026 geprüft.
  { id: "cia-u2-kap2", titel: "CIA: The U-2 and OXCART Programs, 1954–1974 – Kapitel 2: Developing the U-2 (1992, freigegeben 2013)", kurz: "CIA-Akte U-2", art: "pdf",
    url: "https://nsarchive2.gwu.edu/NSAEBB/NSAEBB434/docs/U2%20-%20Chapter%202.pdf", quelle: "CIA History Staff, veröffentlicht vom National Security Archive (GWU)", lizenz: "US-Regierungswerk, gemeinfrei",
    orte: { area51: "Groom Lake" }, info: "die interne Geschichte der CIA zum Spionageflugzeug U-2, 1992 geschrieben und 2013 freigegeben. Dort wird der Testplatz am Groom Lake beschrieben", worte: ["cia akte", "cia-akte", "u-2 akte", "u2 akte", "oxcart"] },
  { id: "cia-u2-kap6", titel: "CIA: The U-2 and OXCART Programs – Kapitel 6: Project OXCART, 1956–1968", kurz: "CIA-Akte OXCART", art: "pdf",
    url: "https://nsarchive2.gwu.edu/NSAEBB/NSAEBB434/docs/U2%20-%20Chapter%206.pdf", quelle: "CIA History Staff, veröffentlicht vom National Security Archive (GWU)", lizenz: "US-Regierungswerk, gemeinfrei",
    orte: { area51: "Area 51" }, info: "das Kapitel über Projekt OXCART, den Nachfolger der U-2. Hier nennt die CIA die Area 51 beim Namen", worte: ["oxcart akte", "projekt oxcart"] },
  { id: "911-kap1", titel: "The 9/11 Commission Report – Kapitel 1: „We Have Some Planes“ (2004)", kurz: "9/11-Bericht", art: "pdf",
    url: "https://www.govinfo.gov/content/pkg/GPO-911REPORT/pdf/GPO-911REPORT-7.pdf", quelle: "govinfo.gov (US Government Publishing Office)", lizenz: "US-Regierungswerk, gemeinfrei",
    orte: { wtc: "North Tower", pentagon: "crashed into the Pentagon" }, info: "der offizielle Untersuchungsbericht der 9/11-Kommission von 2004, Kapitel 1 mit dem Ablauf des Tages", worte: ["9/11 bericht", "9 11 bericht", "9/11-bericht", "911 bericht", "9/11 commission report", "untersuchungsbericht zu 9/11", "9/11 kommission"] },
  { id: "camp-david", titel: "Camp-David-Abkommen: Framework for Peace in the Middle East (17. September 1978)", kurz: "Camp-David-Abkommen", art: "html",
    url: "https://www.un.org/unispal/?p=210245", quelle: "Vereinte Nationen (UNISPAL)", lizenz: "öffentliches Vertragsdokument",
    orte: { campdavid: "Camp David" }, info: "der Friedensrahmen zwischen Ägypten und Israel vom September 1978, archiviert bei den Vereinten Nationen", worte: ["camp david abkommen", "camp-david-abkommen", "abkommen von camp david"] },
  { id: "goldreserve", titel: "US-Finanzministerium: Status Report of U.S. Government Gold Reserve", kurz: "Goldreserve der USA", art: "gold",
    url: "https://fiscal.treasury.gov/resources/gold-report/", quelle: "U.S. Department of the Treasury (fiscal.treasury.gov)", lizenz: "US-Regierungswerk, gemeinfrei",
    orte: { fortknox: "Fort Knox" }, worte: ["goldreserve", "goldbericht", "gold report", "goldbestand"] },
];
const QUELLE = { gii: { name: "gesetze-im-internet.de (Bundesamt für Justiz)", lizenz: "amtliches Werk, gemeinfrei (§ 5 UrhG)" }, ws: { name: "Wikisource", lizenz: "gemeinfrei" } };
const quelleVon = (k) => QUELLE[k.art] || { name: k.quelle, lizenz: k.lizenz };

/** Ort (wie gesprochen) → Schlüssel für Akten. */
const ORT_SCHLUESSEL = [
  [/\barea ?51\b|\bgroom lake\b|\bhomey airport\b/, "area51"],
  [/\bworld trade center\b|\bwtc\b|\btwin towers\b|\bzwillingst(ü|ue)rme\b|\bground zero\b|\b9\/11 memorial\b/, "wtc"],
  [/\bpentagon\b/, "pentagon"],
  [/\bcamp david\b/, "campdavid"],
  [/\bfort knox\b|\bbullion depository\b/, "fortknox"],
];
export const ortSchluessel = (text) => { const t = String(text || "").toLowerCase(); for (const [re, k] of ORT_SCHLUESSEL) if (re.test(t)) return k; return null; };
/** Echte Akten zu einem Ort: [{ id, kurz, titel, quelle, wort }]. */
export function aktenZumOrt(text) {
  const k = ortSchluessel(text);
  if (!k) return [];
  return KATALOG.filter((d) => d.orte?.[k]).map((d) => ({ id: d.id, kurz: d.kurz, titel: d.titel, quelle: quelleVon(d).name, wort: d.orte[k], info: d.info || "" }));
}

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

async function holeBytes(url, max = 40 * 1024 * 1024) {
  const r = await fetchFn(url, { signal: AbortSignal.timeout(60000), headers: { "User-Agent": "F.R.Ai.D.A.Y/5.9 (privater Assistent; nur oeffentliche Daten)" } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const b = new Uint8Array(await r.arrayBuffer());
  if (b.length > max) throw new Error("Datei zu groß");
  return b;
}

/** PDF → Abschnitte (eine Seite = ein Abschnitt). Text wörtlich aus der PDF-Textebene. */
export async function parsePdf(bytes) {
  const { getDocumentProxy, extractText } = await import("unpdf");
  const pdf = await getDocumentProxy(bytes);
  const { text } = await extractText(pdf, { mergePages: false });
  return text.map((seite, i) => ({ nr: `Seite ${i + 1}`, titel: "", gliederung: "", text: pdfAbsaetze(seite) })).filter((a) => a.text.length);
}
export function pdfAbsaetze(roh) {
  const zeilen = String(roh || "").replace(/-\n(?=\p{Ll})/gu, "").split(/\n/).map((z) => z.replace(/\s+/g, " ").trim());
  const absaetze = [];
  let akt = "";
  for (const z of zeilen) {
    if (!z) { if (akt) { absaetze.push(akt); akt = ""; } continue; }
    akt = akt ? `${akt} ${z}` : z;
    if (akt.length > 650 && /[.!?:;]["”)]?$/.test(z)) { absaetze.push(akt); akt = ""; }
  }
  if (akt) absaetze.push(akt);
  return absaetze.filter((a) => a.length > 1);
}

/** Allgemeine HTML-Seite → Abschnitte (Überschriften, Absätze, Listen, Tabellenzeilen). */
export function parseHtml(html) {
  const sauber = String(html)
    .replace(/<(script|style|noscript|svg|nav|header|footer|form)[\s\S]*?<\/\1>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "");
  const abschnitte = [];
  let akt = { nr: "", titel: "", gliederung: "", text: [] };
  const re = /<(h[1-4])[^>]*>([\s\S]*?)<\/\1>|<p[^>]*>([\s\S]*?)<\/p>|<li[^>]*>([\s\S]*?)<\/li>|<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  for (const m of sauber.matchAll(re)) {
    if (m[1]) {
      if (akt.text.length || akt.nr) abschnitte.push(akt);
      akt = { nr: reinText(m[2]), titel: "", gliederung: "", text: [] };
    } else if (m[5] != null) {
      const zellen = [...m[5].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((z) => reinText(z[1])).filter(Boolean);
      if (zellen.length) akt.text.push(zellen.join(" · "));
    } else {
      const t = reinText(m[3] ?? m[4]);
      if (t && t.length > 1 && !/^(share this page|go to top|skip to)/i.test(t)) akt.text.push(t);
    }
  }
  if (akt.text.length) abschnitte.push(akt);
  return abschnitte.filter((a) => a.text.length);
}

/** Neuester Goldbericht des US-Finanzministeriums (Seite JJ-MM), sonst Februar 2021 (geprüft). */
async function ladeGoldbericht(basis) {
  const jetzt = new Date();
  const versuche = [];
  for (let i = 0; i < 6; i++) { const d = new Date(Date.UTC(jetzt.getUTCFullYear(), jetzt.getUTCMonth() - i, 1)); versuche.push(`${String(d.getUTCFullYear()).slice(2)}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`); }
  versuche.push("21-02");
  for (const v of versuche) {
    try {
      const abschnitte = parseHtml(await holeText(basis + v));
      if (abschnitte.some((a) => a.text.some((t) => /fort knox/i.test(t)))) return { url: basis + v, abschnitte };
    } catch { /* nächster Monat */ }
  }
  throw new Error("Goldbericht nicht erreichbar");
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
  } else if (k.art === "pdf") {
    url = k.url;
    abschnitte = await parsePdf(await holeBytes(url));
  } else if (k.art === "html") {
    url = k.url;
    abschnitte = parseHtml(await holeText(url));
  } else if (k.art === "gold") {
    ({ url, abschnitte } = await ladeGoldbericht(k.url));
  } else {
    const api = `https://${k.wiki}.wikisource.org/w/api.php?action=parse&page=${encodeURIComponent(k.seite.replace(/ /g, "_"))}&prop=text&format=json&formatversion=2&redirects=1`;
    const j = JSON.parse(await holeText(api));
    if (j.error) throw new Error(j.error.info || "Seite fehlt");
    url = `https://${k.wiki}.wikisource.org/wiki/${encodeURIComponent(k.seite.replace(/ /g, "_"))}`;
    abschnitte = parseWikisource(j.parse?.text || "");
  }
  if (!abschnitte.length) throw new Error("Das Dokument war leer");
  const d = { id, titel: k.titel, kurz: k.kurz, quelle: quelleVon(k).name, lizenz: quelleVon(k).lizenz, url, abgerufen: new Date().toISOString(), abschnitte };
  speicher.set(id, d);
  try { fs.mkdirSync(ORDNER, { recursive: true }); fs.writeFileSync(datei(id), JSON.stringify(d)); } catch { /* nur Zwischenspeicher */ }
  return d;
}

// ---------------------------------------------------------------- Suchen
const ROEM = [["M", 1000], ["CM", 900], ["D", 500], ["CD", 400], ["C", 100], ["XC", 90], ["L", 50], ["XL", 40], ["X", 10], ["IX", 9], ["V", 5], ["IV", 4], ["I", 1]];
export const roemisch = (n) => { let s = ""; for (const [r, v] of ROEM) while (n >= v) { s += r; n -= v; } return s; };
const ZAHLWORT = { eins: 1, ein: 1, erste: 1, ersten: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, fuenf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12, zwoelf: 12, dreizehn: 13, vierzehn: 14, fünfzehn: 15, fuenfzehn: 15, sechzehn: 16, siebzehn: 17, achtzehn: 18, neunzehn: 19, zwanzig: 20, dreißig: 30, dreissig: 30 };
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

const UEBERSETZ = /^(bitte )?((kannst du |könntest du |koenntest du )?(mir )?(das |es |die seite |diese seite |den text |das dokument )?(übersetz|uebersetz)\w*( mir| uns)?( das| es| die seite| diese seite| den text| das dokument| die akte| alles)?( bitte| mal)?( (auf|ins|in) deutsch(e)?)?|(auf|ins) deutsch(e)?( bitte)?|(zeig|mach)( mir)? (das|es|die seite) (auf|in) deutsch)( bitte)?$/;
const UEBERSETZ_IMMER = /^(bitte )?((zeig|übersetz|uebersetz|übersetze|uebersetze)( mir)? (die )?(dokumente|akten|alles) )?(immer|ab jetzt|grundsätzlich|grundsaetzlich|standardmäßig|standardmaessig)( nur)? (auf|in|ins) deutsch(e)?( bitte)?$/;
const UEBERSETZ_IMMER_AUS = /^(bitte )?(nicht mehr (immer )?(auf|in|ins) deutsch(e)?|(zeig|zeige)( mir)? (dokumente|akten) (wieder )?im original|immer im original)( bitte)?$/;
// v5.10.2: selbst springen – „zeig mir Seite 6“, „Seite neun“, „nächste Seite“, „eine Seite zurück“, „letzte Seite“.
const SEITE_NR = /^(bitte )?((zeig|zeige|geh|gehe|spring|springe|blätter|blaetter|schlag|öffne|oeffne)( mir| bitte)? )?(auf |zu |zur )?(die )?seite (\d{1,4}|[a-zäöüß]+)( auf| an)?( bitte)?$/;
const SEITE_VOR = /^(bitte )?((die )?nächste seite|(die )?naechste seite|eine seite (weiter|vor)|(blätter|blaetter|blättere|blaettere|geh|weiter)( mal)? (weiter|um|eine seite weiter|vor)|umblättern|umblaettern|weiterblättern|weiterblaettern|seite weiter)( bitte)?$/;
const SEITE_ZURUECK = /^(bitte )?((die )?vorherige seite|(die )?letzte seite zurück|eine seite zurück|eine seite zurueck|(blätter|blaetter|blättere|blaettere|geh)( mal)? (eine seite )?zurück|(blätter|blaetter|blättere|blaettere|geh)( mal)? (eine seite )?zurueck|seite zurück|seite zurueck|zurückblättern|zurueckblaettern)( bitte)?$/;
const AKTE_VOR = /^(bitte )?((zeig|zeige|öffne|oeffne|nimm|hol)( mir)? )?(die )?(nächste|naechste|andere|weitere|folgende) (akte|dokument|unterlage)( bitte)?$|^(akte|dokument) (weiter|wechseln)( bitte)?$|^(wechsel|wechsle|wechsele) (die )?(akte|das dokument)( bitte)?$/;
const AKTE_ZURUECK = /^(bitte )?((zeig|zeige|öffne|oeffne|nimm|hol)( mir)? )?(die )?(vorherige|letzte|vorige) (akte|dokument)( bitte)?$|^(akte|dokument) zurück( bitte)?$|^(akte|dokument) zurueck( bitte)?$/;
const AKTE_NR = /^(?:bitte )?(?:(?:zeig|zeige|öffne|oeffne|nimm|hol)(?: mir)? )?(?:die )?(?:akte|dokument) (\d|eins|zwei|drei|vier|fünf|fuenf)(?: bitte)?$|^(?:bitte )?(?:(?:zeig|zeige|öffne|oeffne|nimm|hol)(?: mir)? )?die (erste|zweite|dritte|vierte|fünfte|fuenfte) (?:akte|dokument)(?: bitte)?$/;
const ORDNUNG = { erste: 1, zweite: 2, dritte: 3, vierte: 4, "fünfte": 5, fuenfte: 5 };
const SEITE_ENDE = /^(bitte )?((zeig|geh|spring)( mir)? (auf |zur |zu )?)?(die )?(erste|letzte) seite( bitte)?$/;
const OFFEN_MS = 60 * 60 * 1000; // so lange gelten Seiten-/Übersetzungsbefehle nach dem letzten Dokument
const ORIGINAL = /^(bitte )?(zeig|zeige)( mir)? (wieder )?(das|im) original( bitte)?$|^original( bitte)?$/;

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
  // „Dokumente zur Area 51“ → Ort + Akten im Globus (globus-fokus.js), nicht hier.
  if (/\b(dokumente?|akten?|unterlagen|berichte?|papiere) (zu|zur|zum|über|ueber|von|vom|aus) /.test(t) && !dokAusText(t)) return null;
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
  // v5.10.2: Übersetzen – „übersetz mir das“, „auf Deutsch bitte“, „immer auf Deutsch“, „zeig das Original“.
  if (UEBERSETZ_IMMER_AUS.test(t)) return { answer: "Okay, ab jetzt zeige ich Dokumente im Original.", actions: ["dok:deutsch:aus"] };
  if (UEBERSETZ_IMMER.test(t)) return { answer: "Okay Boss, Dokumente zeige ich ab jetzt immer auf Deutsch. Das Original bleibt einen Tipp entfernt.", actions: ["dok:deutsch:immer"] };
  // Dokument noch offen (bis 60 Min. nach dem letzten Befehl) → Übersetzen und Blättern.
  const dokDa = st && st.doc && Date.now() < (st.seit || st.bis) + OFFEN_MS;
  const da = aktiv || dokDa;
  const lebt = () => { if (st) { st.bis = Math.max(st.bis, Date.now() + WARTE_MS); st.seit = Date.now(); } };
  if (dokDa) {
    const sn = t.match(SEITE_NR), se = t.match(SEITE_ENDE);
    if (sn) { const n = zahl(sn[7]); if (n) { lebt(); return { answer: pick([`Seite ${n}.`, `Ich blättere auf Seite ${n}.`]), actions: [`dok:seite:${n}`] }; } }
    if (se) { lebt(); return { answer: se[7] === "erste" ? "Erste Seite." : "Letzte Seite.", actions: [`dok:seite:${se[7] === "erste" ? 1 : "ende"}`] }; }
    if (SEITE_VOR.test(t)) { lebt(); return { answer: pick(["Nächste Seite.", "Weiter geht's."]), actions: ["dok:seite:+1"] }; }
    if (SEITE_ZURUECK.test(t)) { lebt(); return { answer: "Eine Seite zurück.", actions: ["dok:seite:-1"] }; }
    // v9.5.0: Akten wechseln, wenn Friday mehrere Akten zu einem Ort aufgeschlagen hat (Area 51, Pentagon …).
    if (st.akten > 1) {
      if (AKTE_VOR.test(t)) { lebt(); return { answer: "", actions: ["dok:akte:+1"] }; }
      if (AKTE_ZURUECK.test(t)) { lebt(); return { answer: "", actions: ["dok:akte:-1"] }; }
      const an = t.match(AKTE_NR);
      const n = an ? (zahl(an[1] || an[2]) ?? ORDNUNG[an[1] || an[2]]) : null;
      if (n) { lebt(); return { answer: "", actions: [`dok:akte:${n}`] }; }
    }
  }
  if (UEBERSETZ.test(t) && da && (lebt(), true)) return { answer: pick(["Ich übersetze dir die Seite ins Deutsche.", "Kommt sofort auf Deutsch."]), actions: ["dok:uebersetzen"] };
  if (ORIGINAL.test(t) && da) return { answer: "Hier ist wieder das Original.", actions: ["dok:original"] };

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
  catch (e) { return { answer: `Das ${findeEintrag(id).kurz} bekomme ich gerade nicht von ${quelleVon(findeEintrag(id)).name}. (${e.message})`, actions: [] }; }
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

// ---------------------------------------------------------------- Übersetzen (v5.10.2)
// Kevin: „Friday, übersetz mir das“ → die gezeigte Seite auf Deutsch. Maschinelle Übersetzung (Claude), klar
// so beschriftet; das Original bleibt ein Tipp entfernt. Zwischenspeicher pro Absatz, damit nichts doppelt kostet.
let kiFn = null;
/** Nur für Tests. */
export function setzeUebersetzer(fn) { kiFn = fn; uebersetzt.clear(); }
const uebersetzt = new Map(); // Originaltext → Deutsch
const UEBERSETZ_DATEI = () => path.join(ORDNER, "_uebersetzt.json");
let uebersetztGeladen = false;
function ladeUebersetzt() {
  if (uebersetztGeladen) return; uebersetztGeladen = true;
  try { for (const [k, v] of Object.entries(JSON.parse(fs.readFileSync(UEBERSETZ_DATEI(), "utf8")))) uebersetzt.set(k, v); } catch { /* neu */ }
}
function speichereUebersetzt() {
  try {
    fs.mkdirSync(ORDNER, { recursive: true });
    const eintraege = [...uebersetzt.entries()].slice(-4000);
    fs.writeFileSync(UEBERSETZ_DATEI(), JSON.stringify(Object.fromEntries(eintraege)));
  } catch { /* nur Zwischenspeicher */ }
}
const sprichtDeutsch = (t) => /\b(der|die|das|und|nicht|ist|wird|eine?n?|auf|für|mit|dem|den)\b/gi.test(t) && (String(t).match(/\b(der|die|das|und|nicht|ist|wird|für|mit)\b/gi) || []).length >= Math.max(2, String(t).split(/\s+/).length / 25);

async function kiUebersetze(texte) {
  if (kiFn) return kiFn(texte);
  const client = kiClient();
  const model = brainModel("claude-haiku-5-5");
  const nummeriert = texte.map((t, i) => `[[${i + 1}]] ${t}`).join("\n\n");
  let r;
  try {
    r = await client.messages.create({
      model, max_tokens: 8000,
      system: "Du übersetzt amtliche Dokumente wörtlich und vollständig ins Deutsche. Nichts weglassen, nichts hinzufügen, nichts erklären. Eigennamen, Zahlen, Uhrzeiten und Daten bleiben exakt. Behalte die Nummern [[n]] am Anfang jedes Absatzes bei und gib nur die übersetzten Absätze zurück.",
      messages: [{ role: "user", content: nummeriert }],
    });
  } catch (e) { if (isCreditError?.(e)) markEmpty?.(); throw e; }
  recordUsage(r.model || model, r.usage, "dokument-uebersetzung");
  const text = (r.content || []).filter((b) => b.type === "text").map((b) => b.text).join("\n");
  const aus = new Array(texte.length).fill(null);
  for (const m of text.matchAll(/\[\[(\d+)\]\]\s*([\s\S]*?)(?=\n*\[\[\d+\]\]|$)/g)) {
    const i = Number(m[1]) - 1;
    if (i >= 0 && i < aus.length) aus[i] = m[2].trim();
  }
  return aus;
}

/** Übersetzt Absätze ins Deutsche (bereits deutsche bleiben, wie sie sind). */
export async function uebersetze(texte) {
  ladeUebersetzt();
  const liste = (Array.isArray(texte) ? texte : []).map((t) => String(t || "").slice(0, 4000)).slice(0, 80);
  const offenIdx = liste.map((t, i) => (t && !uebersetzt.has(t) && !sprichtDeutsch(t) ? i : -1)).filter((i) => i >= 0);
  if (offenIdx.length) {
    const neu = await kiUebersetze(offenIdx.map((i) => liste[i]));
    offenIdx.forEach((i, k) => { if (neu[k]) uebersetzt.set(liste[i], neu[k]); });
    speichereUebersetzt();
  }
  return liste.map((t) => uebersetzt.get(t) || t);
}

/** Ein Dokument ist offen (z. B. Akten zu einem Ort aus globus-fokus.js) → Folgebefehle wie „übersetz mir das“ gelten. */
export function merkeOffen(kanal, id, akten = 1) { offen.set(kanal, { doc: id, bis: Date.now() + WARTE_MS, seit: Date.now(), akten: Number(akten) || 1 }); }

/** Nur für Tests. */
export function vergiss() { offen.clear(); }

export function amtsdokumenteRouten(app, asyncRoute) {
  app.get("/api/amtsdokumente", (req, res) => res.json({ katalog: KATALOG.map((k) => ({ id: k.id, titel: k.titel, kurz: k.kurz, quelle: quelleVon(k).name })) }));
  app.post("/api/amtsdokumente/uebersetzen", asyncRoute(async (req, res) => {
    try { res.json({ texte: await uebersetze(req.body?.texte), hinweis: "Maschinell übersetzt (Friday, KI). Verbindlich ist das Original." }); }
    catch (e) { res.status(502).json({ error: `Übersetzen gerade nicht möglich (${e.message})` }); }
  }));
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
