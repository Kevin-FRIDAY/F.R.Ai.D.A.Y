// Wissens-Agenten (v2.3.0): zwei Agenten, die von selbst und dauerhaft dazulernen – ganz ohne Claude.
//
//  🛰️ Werkstatt-Scout     Sucht regelmäßig in öffentlichen, freien Quellen nach Verbesserungen und Vorlagen für die
//                        3D-Werkstatt: neue freie 3D-Modelle (Poly Haven CC0, Khronos glTF-Beispiele, Sketchfab CC),
//                        offene Code-Projekte auf GitHub (Three.js, glTF, parametrisches CAD) und neue Three.js-Versionen.
//                        Er sammelt nur VORSCHLÄGE mit Quelle und Lizenz. Er ändert nie selbst Code und lädt nichts herunter –
//                        Kevin entscheidet im Büro mit „Merken“ oder „Verwerfen“.
//  📚 Lexikon-Sammler    Erweitert Fridays Lexikon laufend aus der deutschen Wikipedia: zuerst Fragen, die Friday nicht
//                        beantworten konnte (Wissenslücken), dann den Artikel des Tages, die meistgelesenen Artikel und
//                        ausgezeichnete („exzellente“) Artikel. Jeder Eintrag bekommt Quelle, Link und Lizenz (CC BY-SA 4.0).
//                        Die Einträge liegen in data/lexikon-gelernt.json und werden bei Updates NICHT überschrieben.
//
// Kosten: 0 € Claude-Guthaben (nur öffentliche Schnittstellen). Beide laufen über den Herzschlag mit sparsamen Abständen
// und lassen sich im Büro (oder im Gehirn-Cockpit → Herzschlag) abschalten.
import fs from "node:fs";
import path from "node:path";
import * as store from "./store.js";
import { DATA_DIR } from "./config.js";

const UA = { "User-Agent": "Friday-Assistent/2.3 (privater Sprachassistent; Wissens-Agenten)" };
const DATEI = "wissensagenten";
export const GELERNT_DATEI = path.join(DATA_DIR, "lexikon-gelernt.json");
const MAX_VORSCHLAEGE = 300;
export const MAX_GELERNT = 60000; // v5.7.0: Wissens-Wachstum lernt ~1 %/Tag → Platz für Jahre

const leer = () => ({ scout: { vorschlaege: [], gesehen: [], thema_i: 0, three_tag: "", laeufe: 0 }, lexikon: { versucht: [], thema_i: 0, laeufe: 0 } });
function lade() {
  const d = store.load(DATEI, null);
  const l = leer();
  if (!d || typeof d !== "object") return l;
  return { scout: { ...l.scout, ...(d.scout || {}) }, lexikon: { ...l.lexikon, ...(d.lexikon || {}) } };
}
const sichere = (d) => store.save(DATEI, d);
const kurz = (s, n) => { const t = String(s || "").replace(/\s+/g, " ").trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
const neueId = () => Math.random().toString(36).slice(2, 10);

export async function holeJson(url, { ms = 15000, kopf = {} } = {}) {
  const r = await fetch(url, { headers: { ...UA, Accept: "application/json", ...kopf }, signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error(`${new URL(url).host} antwortet mit ${r.status}`);
  return r.json();
}

// =====================================================================================
// 🛰️ Werkstatt-Scout
// =====================================================================================
// Themen rotieren, damit jeder Lauf etwas anderes sucht (und GitHub nur einmal pro Lauf gefragt wird).
export const SCOUT_THEMEN = [
  { gh: "threejs procedural", sf: "car", wort: "Prozedurale 3D-Modelle" },
  { gh: "gltf viewer pbr", sf: "house", wort: "Realistische Materialien (PBR)" },
  { gh: "parametric cad javascript", sf: "turbine", wort: "Parametrisches CAD" },
  { gh: "threejs car configurator", sf: "sports car", wort: "Auto-Konfiguratoren" },
  { gh: "procedural building generator", sf: "building", wort: "Gebäude-Generatoren" },
  { gh: "cadquery", sf: "engine", wort: "CadQuery-Bauteile" },
  { gh: "threejs postprocessing", sf: "drone", wort: "Licht & Effekte" },
  { gh: "webgl hologram shader", sf: "robot", wort: "Hologramm-Shader" },
  { gh: "openscad library", sf: "machine part", wort: "Maschinenteile" },
  { gh: "threejs physics", sf: "aircraft", wort: "Physik & Bewegung" },
];
const FREIE_LIZENZ = /^(mit|apache-2\.0|bsd-2-clause|bsd-3-clause|isc|mpl-2\.0|unlicense|cc0-1\.0|zlib|lgpl-[23]\.\d|gpl-[23]\.0|agpl-3\.0)$/i;

/** GitHub: offene Projekte zum Thema (nur mit freier Lizenz, aktiv gepflegt, beliebt). */
async function scoutGithub(thema) {
  const seit = new Date(Date.now() - 365 * 86400000).toISOString().slice(0, 10);
  const q = `${thema.gh} stars:>40 pushed:>${seit}`;
  const d = await holeJson(`https://api.github.com/search/repositories?q=${encodeURIComponent(q)}&sort=stars&order=desc&per_page=12`, { kopf: { Accept: "application/vnd.github+json" } });
  return (d.items || [])
    .filter((r) => !r.archived && !r.fork && FREIE_LIZENZ.test(r.license?.spdx_id || ""))
    .map((r) => ({
      art: "code", titel: r.full_name, text: kurz(r.description || "Offenes Projekt ohne Beschreibung.", 220),
      link: r.html_url, lizenz: r.license.spdx_id, quelle: "GitHub", sterne: r.stargazers_count, thema: thema.wort,
      idee: `Idee für die Werkstatt: ${thema.wort} – Aufbau und Technik dieses Projekts anschauen.`,
    }));
}

/** Poly Haven: neueste freie 3D-Modelle (alle CC0, ohne Schlüssel). */
async function scoutPolyHaven() {
  const d = await holeJson("https://api.polyhaven.com/assets?t=models");
  return Object.entries(d || {})
    .map(([id, a]) => ({ id, ...a }))
    .sort((a, b) => (b.date_published || 0) - (a.date_published || 0))
    .slice(0, 12)
    .map((a) => ({
      art: "modell", titel: a.name || a.id, text: kurz(`Freies 3D-Modell${(a.categories || []).length ? ` (${a.categories.slice(0, 3).join(", ")})` : ""} mit fotorealistischen Texturen.`, 220),
      link: `https://polyhaven.com/a/${encodeURIComponent(a.id)}`, lizenz: "CC0", quelle: "Poly Haven", thema: "Freie 3D-Modelle",
      idee: "Kann als glTF in Fridays Modellbibliothek (~/Friday-Modelle) – CC0, also ohne Namensnennung nutzbar.",
    }));
}

/** Khronos: offizielle glTF-Beispielmodelle (Lizenz je Modell, meist CC BY / CC0). */
async function scoutKhronos() {
  const d = await holeJson("https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/model-index.json");
  return (Array.isArray(d) ? d : [])
    .filter((m) => m?.name && (m.variants?.["glTF-Binary"] || m.variants?.glTF) && (m.tags || []).some((t) => t === "showcase" || t === "pbrtest"))
    .map((m) => ({
      art: "vorlage", titel: m.label || m.name, text: kurz(`Offizielles glTF-Beispiel${(m.tags || []).length ? ` (${m.tags.slice(0, 3).join(", ")})` : ""} – gut zum Testen von Materialien und Licht.`, 220),
      link: `https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/${encodeURIComponent(m.name)}`, lizenz: "siehe Modell (meist CC BY 4.0 / CC0)", quelle: "Khronos glTF Sample Assets", thema: "glTF-Vorlagen",
      idee: "Als Vorlage oder Material-Test in der Werkstatt laden.",
    }));
}

const MAX_SCOUT_FLAECHEN = 400000;
/** CC0 oder CC BY (auch BY-SA) – aber nie NonCommercial oder NoDerivs. */
export function freieModellLizenz(label) {
  const l = String(label || "").toLowerCase();
  if (/non-?commercial|no-?deriv|\bnc\b|\bnd\b|-nc|-nd/.test(l)) return false;
  return /cc0|public domain|cc attribution|cc-by|by 4\.0|cc by/.test(l);
}
/** Sketchfab: herunterladbare Modelle mit freier CC-Lizenz zum Thema (Suche ohne Schlüssel). */
async function scoutSketchfab(thema) {
  const d = await holeJson(`https://api.sketchfab.com/v3/search?type=models&downloadable=true&count=12&sort_by=-likeCount&q=${encodeURIComponent(thema.sf)}`);
  return (d.results || [])
    // v12.3.0: Nur wirklich freie Lizenzen (CC0/CC BY, kein NonCommercial/NoDerivs) und nicht zu schwer fürs iPhone.
    .filter((m) => freieModellLizenz(m.license?.label || m.license || "") && !(Number(m.faceCount) > MAX_SCOUT_FLAECHEN))
    .map((m) => ({
      art: "modell", titel: m.name || "3D-Modell", text: kurz(`${m.faceCount ? `${Number(m.faceCount).toLocaleString("de-DE")} Flächen · ` : ""}von ${m.user?.displayName || m.user?.username || "unbekannt"}`, 220),
      link: m.viewerUrl || `https://sketchfab.com/3d-models/${m.uid}`, lizenz: m.license?.label || "CC", quelle: "Sketchfab", thema: thema.wort,
      idee: "Mit kostenlosem Sketchfab-Schlüssel direkt in die Werkstatt laden (Namensnennung beachten).",
    }));
}

/** Three.js: neue Version erschienen? (Friday nutzt r128 – nur ein Hinweis, kein Update.) */
async function scoutThree(d) {
  const r = await holeJson("https://api.github.com/repos/mrdoob/three.js/releases/latest", { kopf: { Accept: "application/vnd.github+json" } });
  const tag = String(r?.tag_name || "");
  if (!tag || tag === d.scout.three_tag) return [];
  d.scout.three_tag = tag;
  return [{
    art: "technik", titel: `Three.js ${tag} ist erschienen`, text: kurz(`Friday nutzt Three.js r128. Neue Versionen bringen bessere Schatten, Glas (Transmission) und schnellere Darstellung – ein Umstieg braucht aber Tests.`, 240),
    link: r.html_url || "https://github.com/mrdoob/three.js/releases", lizenz: "MIT", quelle: "GitHub (mrdoob/three.js)", thema: "Technik",
    idee: "Nur ein Hinweis – ein Umstieg wird nie automatisch gemacht.",
  }];
}

const PUNKTE = { technik: 3, vorlage: 2, modell: 2, code: 1 };
function bewerte(v) {
  let p = PUNKTE[v.art] || 1;
  if (/cc0|mit|apache/i.test(v.lizenz || "")) p += 1;
  if (v.sterne) p += Math.min(3, Math.floor(Math.log10(v.sterne + 1)));
  return p;
}

/** Ein Lauf des Werkstatt-Scouts. Gibt einen fertigen Bericht zurück. */
export async function scoutLauf({ maxNeu = 10 } = {}) {
  const d = lade();
  const thema = SCOUT_THEMEN[d.scout.thema_i % SCOUT_THEMEN.length];
  d.scout.thema_i = (d.scout.thema_i + 1) % SCOUT_THEMEN.length;
  const quellen = [
    ["GitHub", () => scoutGithub(thema)],
    ["Poly Haven", () => scoutPolyHaven()],
    ["Khronos", () => scoutKhronos()],
    ["Sketchfab", () => scoutSketchfab(thema)],
    ["Three.js", () => scoutThree(d)],
  ];
  const ergebnisse = await Promise.all(quellen.map(async ([name, f]) => { try { return { name, liste: await f() }; } catch (e) { return { name, liste: [], fehler: String(e?.message || e).slice(0, 120) }; } }));
  const gesehen = new Set(d.scout.gesehen);
  const neu = [];
  // Je Quelle höchstens 3 neue, damit eine Quelle nicht alles überflutet
  for (const e of ergebnisse) {
    let n = 0;
    for (const v of e.liste) {
      if (!v.link || gesehen.has(v.link) || n >= 3 || neu.length >= maxNeu) continue;
      gesehen.add(v.link);
      neu.push({ id: neueId(), ...v, punkte: bewerte(v), status: "neu", gefunden: new Date().toISOString() });
      n++;
    }
  }
  d.scout.gesehen = [...gesehen].slice(-3000);
  d.scout.vorschlaege = [...neu, ...d.scout.vorschlaege];
  // Aufräumen: Verworfene zuerst weg, Gemerkte bleiben
  if (d.scout.vorschlaege.length > MAX_VORSCHLAEGE) {
    const behalten = d.scout.vorschlaege.filter((v) => v.status === "gemerkt");
    const rest = d.scout.vorschlaege.filter((v) => v.status === "neu").slice(0, MAX_VORSCHLAEGE - behalten.length);
    d.scout.vorschlaege = [...behalten, ...rest].sort((a, b) => String(b.gefunden).localeCompare(String(a.gefunden)));
  }
  d.scout.laeufe += 1;
  d.scout.letzter = { at: new Date().toISOString(), neu: neu.length, thema: thema.wort, quellen: ergebnisse.map((e) => ({ name: e.name, treffer: e.liste.length, fehler: e.fehler || null })) };
  sichere(d);
  const fehler = ergebnisse.filter((e) => e.fehler);
  if (fehler.length === ergebnisse.length) throw new Error("Keine Quelle erreichbar (Internet?)");
  const offen = d.scout.vorschlaege.filter((v) => v.status === "neu").length;
  const text = neu.length
    ? `Ich habe ${neu.length === 1 ? "einen neuen Vorschlag" : `${neu.length} neue Vorschläge`} für die 3D-Werkstatt gefunden, Schwerpunkt ${thema.wort}. Zuerst: ${neu.slice().sort((a, b) => b.punkte - a.punkte)[0].titel}. Insgesamt warten ${offen} Vorschläge auf dich im Büro.`
    : `Nichts Neues für die 3D-Werkstatt (Schwerpunkt ${thema.wort}). ${offen ? `${offen} Vorschläge warten noch auf dich.` : ""}`.trim();
  return {
    titel: neu.length ? `${neu.length} neue Vorschläge (${thema.wort})` : `Nichts Neues (${thema.wort})`, text,
    punkte: [
      ...neu.slice(0, 6).map((v) => `${ART_ICON[v.art] || "•"} ${v.titel} · ${v.quelle} · ${v.lizenz}`),
      ...fehler.map((e) => `⚠ ${e.name} nicht erreichbar`),
    ],
    quelle: ergebnisse.filter((e) => !e.fehler).map((e) => e.name).join(", "),
    neu: neu.length,
  };
}
const ART_ICON = { code: "💻", modell: "🧊", vorlage: "📐", technik: "⚙️" };

export function scoutVorschlaege({ status = "", limit = 60 } = {}) {
  const v = lade().scout.vorschlaege;
  const liste = status ? v.filter((x) => x.status === status) : v.filter((x) => x.status !== "verworfen");
  return liste.slice(0, Math.max(1, Math.min(300, limit)));
}
export function scoutMarkieren(id, status) {
  if (!["neu", "gemerkt", "verworfen"].includes(status)) return { error: "Status: neu, gemerkt oder verworfen." };
  const d = lade();
  const v = d.scout.vorschlaege.find((x) => x.id === id);
  if (!v) return { error: "Diesen Vorschlag gibt es nicht mehr." };
  v.status = status;
  v.geaendert = new Date().toISOString();
  sichere(d);
  return { ok: true, vorschlag: v };
}

// =====================================================================================
// 📚 Lexikon-Sammler
// =====================================================================================
const WIKI = "https://de.wikipedia.org";
const LIZENZ = "CC BY-SA 4.0";

export function gelerntLaden() {
  try {
    const d = JSON.parse(fs.readFileSync(GELERNT_DATEI, "utf8"));
    return Array.isArray(d?.eintraege) ? d : { eintraege: [] };
  } catch { return { eintraege: [] }; }
}
export function gelerntSpeichern(d) {
  fs.mkdirSync(path.dirname(GELERNT_DATEI), { recursive: true });
  const tmp = `${GELERNT_DATEI}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(d, null, 1));
  fs.renameSync(tmp, GELERNT_DATEI);
}

/** Erste 2–3 Sätze eines Wikipedia-Auszugs, höchstens ~420 Zeichen, sauber am Satzende. */
export function kernSaetze(text, max = 420) {
  const t = String(text || "").replace(/\s+/g, " ").trim();
  const saetze = t.match(/[^.!?]+[.!?]+(?=\s|$)/g) || [t];
  let out = "";
  for (const s of saetze) {
    if ((out + s).length > max && out) break;
    out += s;
    if (out.length > 180 && saetze.indexOf(s) >= 1) break;
  }
  return out.trim().slice(0, max + 40);
}

// Unbrauchbar fürs Lexikon: Listen, Begriffsklärungen, Jahres-/Tagesartikel, Spezialseiten.
const UNPASSEND = /^(liste |listen |hauptseite|spezial:|datei:|wikipedia:|portal:|kategorie:|\d{1,4}$|\d{1,2}\. (januar|februar|märz|april|mai|juni|juli|august|september|oktober|november|dezember)$)/i;

async function wikiZusammenfassung(titel) {
  const s = await holeJson(`${WIKI}/api/rest_v1/page/summary/${encodeURIComponent(String(titel).replace(/ /g, "_"))}`);
  if (!s || s.type === "disambiguation" || !s.extract) return null;
  const text = kernSaetze(s.extract);
  if (text.length < 60) return null;
  return { titel: s.title || titel, text, beschreibung: kurz(s.description || "", 90), link: s.content_urls?.desktop?.page || `${WIKI}/wiki/${encodeURIComponent(String(titel).replace(/ /g, "_"))}` };
}

/** Kandidaten-Themen: Wissenslücken → Artikel des Tages → Meistgelesen → Exzellente Artikel. */
async function kandidaten(d) {
  const out = [];
  // 1) Fragen, die Friday nicht beantworten konnte
  try {
    const sl = store.load("selbstlernen", {});
    for (const l of (sl.luecken || []).slice().reverse()) if (l?.thema && String(l.thema).length > 2) out.push({ titel: l.thema, herkunft: "Wissenslücke", suchen: true });
  } catch { /* egal */ }
  // 2) Artikel des Tages + meistgelesen (Wikipedia-Feed)
  try {
    const h = new Date(Date.now() - 86400000); // gestern: der Feed von heute ist früh am Tag oft noch leer
    const f = await holeJson(`${WIKI}/api/rest_v1/feed/featured/${h.getUTCFullYear()}/${String(h.getUTCMonth() + 1).padStart(2, "0")}/${String(h.getUTCDate()).padStart(2, "0")}`);
    if (f?.tfa?.title) out.push({ titel: f.tfa.title, herkunft: "Artikel des Tages" });
    for (const a of (f?.mostread?.articles || []).slice(0, 25)) if (a?.title) out.push({ titel: a.title, herkunft: "Meistgelesen" });
  } catch { /* Feed optional */ }
  // 3) Exzellente Artikel (ausgezeichnete Qualität), immer an einer anderen Stelle
  try {
    const offset = (d.lexikon.thema_i * 7) % 2400;
    const s = await holeJson(`${WIKI}/w/api.php?action=query&list=search&format=json&utf8=1&srnamespace=0&srlimit=12&sroffset=${offset}&srsearch=${encodeURIComponent("incategory:Wikipedia:Exzellent")}`);
    for (const t of s?.query?.search || []) out.push({ titel: t.title, herkunft: "Exzellenter Artikel" });
    d.lexikon.thema_i += 1;
  } catch { /* optional */ }
  return out;
}

/** Ein Lauf des Lexikon-Sammlers. wissensbank wird danach neu geladen. */
export async function lexikonLauf({ maxNeu = 6 } = {}) {
  const wb = await import("./wissensbank.js");
  const d = lade();
  const g = gelerntLaden();
  const versucht = new Set(d.lexikon.versucht.map((x) => String(x).toLowerCase()));
  const vorhanden = new Set(g.eintraege.map((e) => String(e.titel).toLowerCase()));
  const liste = await kandidaten(d);
  if (!liste.length) throw new Error("Wikipedia ist gerade nicht erreichbar (Internet?)");
  const neu = [];
  let geprueft = 0;
  for (const k of liste) {
    if (neu.length >= maxNeu || geprueft >= maxNeu * 4) break;
    const key = String(k.titel).toLowerCase();
    if (versucht.has(key) || vorhanden.has(key) || UNPASSEND.test(k.titel)) continue;
    versucht.add(key);
    // Schon im eingebauten Lexikon? Dann nicht doppelt.
    if (wb.finde(k.titel)) continue;
    geprueft++;
    try {
      let titel = k.titel;
      if (k.suchen) {
        const s = await holeJson(`${WIKI}/w/api.php?action=query&list=search&format=json&utf8=1&srlimit=1&srsearch=${encodeURIComponent(k.titel)}`);
        titel = s?.query?.search?.[0]?.title;
        if (!titel || vorhanden.has(titel.toLowerCase()) || wb.finde(titel)) continue;
      }
      const z = await wikiZusammenfassung(titel);
      if (!z || vorhanden.has(z.titel.toLowerCase())) continue;
      vorhanden.add(z.titel.toLowerCase());
      const e = { id: `g${Date.now().toString(36)}${neueId().slice(0, 4)}`, titel: z.titel, text: z.text, beschreibung: z.beschreibung, link: z.link, quelle: "Wikipedia", lizenz: LIZENZ, herkunft: k.herkunft, frage: k.suchen ? k.titel : undefined, gelernt: new Date().toISOString() };
      neu.push(e);
    } catch { /* nächster Kandidat */ }
  }
  d.lexikon.versucht = [...versucht].slice(-4000);
  d.lexikon.laeufe += 1;
  d.lexikon.letzter = { at: new Date().toISOString(), neu: neu.length, kandidaten: liste.length };
  sichere(d);
  if (neu.length) {
    g.eintraege = [...neu, ...g.eintraege].slice(0, MAX_GELERNT);
    g.stand = new Date().toISOString();
    gelerntSpeichern(g);
    wb.laden(true);
  }
  const gesamt = g.eintraege.length;
  const text = neu.length
    ? `Ich habe ${neu.length === 1 ? "einen neuen Eintrag" : `${neu.length} neue Einträge`} ins Lexikon geschrieben, ${neu.length === 1 ? "nämlich" : "zum Beispiel"} ${neu.slice(0, 3).map((e) => e.titel).join(", ")}. Neu gelernt insgesamt: ${gesamt.toLocaleString("de-DE")}.`
    : `Heute nichts Neues für das Lexikon – die Themen kenne ich schon. Neu gelernt insgesamt: ${gesamt.toLocaleString("de-DE")}.`;
  return {
    titel: neu.length ? `${neu.length} neue Lexikon-Einträge` : "Lexikon aktuell", text,
    punkte: neu.map((e) => `🌱 ${e.titel}${e.beschreibung ? ` – ${e.beschreibung}` : ""} (${e.herkunft})`),
    quelle: `Wikipedia (${LIZENZ})`, link: neu[0]?.link || "", neu: neu.length,
  };
}

export function gelerntListe({ q = "", limit = 60 } = {}) {
  const n = String(q || "").toLowerCase().trim();
  const l = gelerntLaden().eintraege;
  return (n ? l.filter((e) => `${e.titel} ${e.beschreibung} ${e.text}`.toLowerCase().includes(n)) : l).slice(0, Math.max(1, Math.min(500, limit)));
}
export async function gelerntLoeschen(id) {
  const g = gelerntLaden();
  const vorher = g.eintraege.length;
  g.eintraege = g.eintraege.filter((e) => e.id !== id);
  if (g.eintraege.length === vorher) return { error: "Diesen Eintrag gibt es nicht mehr." };
  gelerntSpeichern(g);
  (await import("./wissensbank.js")).laden(true);
  return { ok: true };
}

// =====================================================================================
// Zeitplan (Herzschlag), Übersicht, Routen
// =====================================================================================
export const PLAN = {
  scout: { hz: "werkstatt-scout", name: "Werkstatt-Scout", text: "Sucht in freien Quellen (GitHub, Poly Haven, Khronos, Sketchfab) nach Vorlagen und Verbesserungen für die 3D-Werkstatt. Nur Vorschläge, ändert nie Code. Kostenlos, ohne Claude.", minuten: 720 },
  lexikon: { hz: "lexikon-sammler", name: "Lexikon-Sammler", text: "Schreibt neue Lexikon-Einträge aus der Wikipedia (mit Quelle): erst Wissenslücken, dann Artikel des Tages, Meistgelesenes und exzellente Artikel. Kostenlos, ohne Claude.", minuten: 240 },
};
export const INTERVALLE = [60, 120, 240, 360, 720, 1440];

export async function uebersicht() {
  const d = lade();
  const g = gelerntLaden();
  let hz = [];
  try { hz = (await import("./herzschlag.js")).uebersicht().aufgaben; } catch { /* egal */ }
  const plan = (id) => { const a = hz.find((x) => x.id === PLAN[id].hz); return a ? { an: a.an, minuten: a.minuten, letzte: a.letzte, laeuft: a.laeuft } : { an: false, minuten: PLAN[id].minuten, letzte: null }; };
  const v = d.scout.vorschlaege;
  return {
    kosten: "0 € – ohne Claude, nur öffentliche Quellen",
    intervalle: INTERVALLE,
    scout: { ...plan("scout"), laeufe: d.scout.laeufe, letzter: d.scout.letzter || null, neu: v.filter((x) => x.status === "neu").length, gemerkt: v.filter((x) => x.status === "gemerkt").length, vorschlaege: v.filter((x) => x.status !== "verworfen").slice(0, 40) },
    lexikon: { ...plan("lexikon"), laeufe: d.lexikon.laeufe, letzter: d.lexikon.letzter || null, gesamt: g.eintraege.length, heute: g.eintraege.filter((e) => String(e.gelernt).slice(0, 10) === new Date().toISOString().slice(0, 10)).length, eintraege: g.eintraege.slice(0, 30) },
  };
}

export async function einstellen(id, { an, minuten } = {}) {
  if (!PLAN[id]) return { error: "Diesen Wissens-Agenten gibt es nicht." };
  const hz = await import("./herzschlag.js");
  const r = hz.einstellen(PLAN[id].hz, { an, minuten: minuten !== undefined ? Number(minuten) : undefined });
  if (r?.error) return r;
  return uebersicht();
}

export function wissensagentenRouten(app, asyncRoute) {
  app.get("/api/wissensagenten", asyncRoute(async (req, res) => res.json(await uebersicht())));
  app.post("/api/wissensagenten/:id/einstellen", asyncRoute(async (req, res) => {
    const b = req.body || {};
    const r = await einstellen(String(req.params.id), { an: typeof b.an === "boolean" ? b.an : undefined, minuten: b.minuten });
    res.status(r?.error ? 400 : 200).json(r);
  }));
  app.get("/api/wissensagenten/scout/vorschlaege", (req, res) => res.json({ vorschlaege: scoutVorschlaege({ status: String(req.query.status || ""), limit: Number(req.query.limit) || 60 }) }));
  app.post("/api/wissensagenten/scout/:vid", (req, res) => { const r = scoutMarkieren(String(req.params.vid), String(req.body?.status || "")); res.status(r.error ? 400 : 200).json(r); });
  app.get("/api/wissensagenten/lexikon", (req, res) => res.json({ eintraege: gelerntListe({ q: String(req.query.q || ""), limit: Number(req.query.limit) || 60 }) }));
  app.delete("/api/wissensagenten/lexikon/:eid", asyncRoute(async (req, res) => { const r = await gelerntLoeschen(String(req.params.eid)); res.status(r.error ? 404 : 200).json(r); }));
}

/** Beim Start: beide Agenten beim Herzschlag anmelden. Sie laufen als echter Agenten-Einsatz (Büro, Logbuch, Kontrolle). */
export async function wissensagentenStart() {
  try {
    const hz = await import("./herzschlag.js");
    const { einsetzen } = await import("./agenten-einsatz.js");
    for (const [id, p] of Object.entries(PLAN)) {
      hz.aufgabeRegistrieren(p.hz, { name: p.name, text: p.text, art: "intervall", minuten: p.minuten, standardAn: true, lauf: async () => {
        const b = await einsetzen(id, "", { name: p.name, kanal: "herzschlag" });
        if (!b.ok) throw new Error(b.text);
        return { text: kurz(b.text, 180) };
      } });
    }
  } catch (err) { console.error("Wissens-Agenten:", err.message); }
}

// ---------- Sprachbefehle (ohne Claude) ----------
// „Was hast du neu gelernt?“ · „Was hat der Scout gefunden?“
export function quickCommand(text) {
  const t = String(text || "").toLowerCase().replace(/[„“”"!?.,;:-]/g, " ").replace(/\s+/g, " ").trim()
    .replace(/^(?:hey |hallo |ok |okay )?(?:friday|freitag)\s*/, "");
  if (!t || t.length > 80) return null;
  if (/^was (?:hast du|hat der lexikon ?sammler) (?:heute |zuletzt |gerade )?(?:neu )?gelernt$|^was ist neu im lexikon$|^was gibt es neues im lexikon$/.test(t)) {
    const l = gelerntLaden().eintraege;
    if (!l.length) return { answer: "Der Lexikon-Sammler hat noch nichts Neues eingetragen. Er läuft automatisch alle paar Stunden – oder schick ihn im Büro los.", actions: ["buero:lexikon"] };
    const heute = l.filter((e) => String(e.gelernt).slice(0, 10) === new Date().toISOString().slice(0, 10));
    const zeig = (heute.length ? heute : l).slice(0, 4).map((e) => e.titel);
    return { answer: `${heute.length ? `Heute habe ich ${heute.length === 1 ? "einen Eintrag" : `${heute.length} Einträge`} neu gelernt` : `Zuletzt neu gelernt`}: ${zeig.join(", ")}. Insgesamt ${l.length.toLocaleString("de-DE")} neue Einträge aus der Wikipedia.`, actions: ["buero:lexikon"] };
  }
  if (/^was hat (?:der )?(?:werkstatt ?)?scout (?:neues )?gefunden$|^(?:gibt es |hast du )?(?:neue )?(?:vorschläge|vorlagen) für die (?:3d )?werkstatt$/.test(t)) {
    const v = lade().scout.vorschlaege.filter((x) => x.status === "neu");
    if (!v.length) return { answer: "Der Werkstatt-Scout hat gerade keine offenen Vorschläge. Er sucht automatisch zweimal am Tag weiter.", actions: ["buero:scout"] };
    const top = v.slice().sort((a, b) => (b.punkte || 0) - (a.punkte || 0)).slice(0, 3);
    return { answer: `Der Scout hat ${v.length} Vorschläge für die 3D-Werkstatt gesammelt. Die besten: ${top.map((x) => `${x.titel} von ${x.quelle}`).join(", ")}. Im Büro kannst du sie merken oder verwerfen.`, actions: ["buero:scout"] };
  }
  return null;
}
