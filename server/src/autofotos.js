// v9.7.0 Echte Auto-Fotos für das Auto-Studio.
// Kevin: „Wenn ich auf Porsche gehe, zeigt Friday mir 6 Spielzeug-Autos – nur echte Autos.“
// Fridays selbst gerechnete Autos (dashboard/autostudio.js baueAuto) bleiben stilisiert. Darum zeigt das Studio jetzt
// echte Fotos: freie Bilder von Wikimedia Commons (CC-Lizenzen, Urheber wird angezeigt), Ersatz = Titelbild des
// Wikipedia-Artikels. Friday lädt jedes Foto einmal und hebt es in data/autofotos/ auf (danach auch offline da).
// Ohne Internet: alte Liste aus dem Speicher, sonst leere Liste → das Dashboard zeigt dann Fridays 3D-Modell.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DATA_DIR } from "./config.js";
import { MARKEN } from "./autostudio.js";

const COMMONS = "https://commons.wikimedia.org/w/api.php";
const WIKI = (sprache) => `https://${sprache}.wikipedia.org/w/api.php`;
const UA = { "User-Agent": "F.R.Ai.D.A.Y/9.7 (privater Assistent; Auto-Studio)" };
const ORDNER = () => path.join(DATA_DIR, "autofotos");
const INDEX = () => path.join(ORDNER(), "index.json");
const TAG = 24 * 3600 * 1000;
const MAX_FOTOS = 6;
const MAX_BYTES = 8 * 1024 * 1024;

// Was kein Außenfoto des ganzen Autos ist, fliegt raus (Innenraum, Motor, Logo, Rennwagen, Unfall …).
const RAUS = /interior|innenraum|\binnen|cockpit|dashboard|armaturen|instrument|engine|motorraum|enginebay|badge|logo|emblem|schriftzug|wheel|felge|rim\b|brake|bremse|seat|sitz|steering|lenkrad|kofferraum|trunk|frunk|taillight|ruecklicht|rücklicht|headlight|scheinwerfer|grille|grill\b|detail|schluessel|key\b|chassis|fahrgestell|factory|fabrik|\bwerk\b|\bplant\b|assembly|\bmap\b|\bkarte\b|diagram|\bchart\b|\bsales\b|crash|unfall|wrack|wreck|burn|rennen|racing|race\b|rallye|rally|lemans|nurburgring|nürburgring|cup\b|police|polizei|feuerwehr|taxi|model ?car|modellauto|\blego\b|\btoys?\b|spielzeug|scale ?model|diecast|miniatur|drawing|zeichnung|sketch|render|blueprint|patent|museum ?shop|poster|stamp|briefmarke|screenshot/i;
const squash = (t) => String(t || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss").replace(/[^a-z0-9]/g, "");
const ohneHtml = (t) => String(t || "").replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/\s+/g, " ").trim();

// Markenwörter, von denen eins im Dateinamen stehen muss (Mercedes-AMG heißt auf Fotos oft nur "AMG" oder "Mercedes").
function markenWoerter(marke) {
  const w = squash(marke);
  if (/mercedes/.test(w)) return ["mercedes", "benz", "amg"];
  if (/volkswagen|^vw$/.test(w)) return ["volkswagen", "vw"];
  if (/lamborghini/.test(w)) return ["lamborghini", "lambo"];
  if (/rollsroyce/.test(w)) return ["rollsroyce", "rolls"];
  if (/landrover|rangerover/.test(w)) return ["landrover", "rangerover"];
  return [w];
}

// ---------- Speicher ----------
let index = null;
function ladeIndex() {
  if (index) return index;
  try { index = JSON.parse(fs.readFileSync(INDEX(), "utf8")); } catch { index = {}; }
  index.listen ||= {}; index.bilder ||= {};
  return index;
}
function speichereIndex() {
  try {
    fs.mkdirSync(ORDNER(), { recursive: true });
    const tmp = `${INDEX()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(index));
    fs.renameSync(tmp, INDEX());
  } catch (err) { console.error("Auto-Fotos speichern:", err.message); }
}

async function holeJson(url) {
  const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(12000) });
  if (!res.ok) throw new Error(`Wikimedia ${res.status}`);
  return res.json();
}

// imageinfo → Foto-Eintrag (nur Bilder von upload.wikimedia.org, nur JPEG/PNG/WebP).
function alsFoto(seite) {
  const ii = seite?.imageinfo?.[0];
  if (!ii) return null;
  const url = ii.thumburl || ii.url || "";
  if (!/^https:\/\/upload\.wikimedia\.org\//.test(url)) return null;
  if (ii.mime && !/^image\/(jpeg|png|webp)$/.test(ii.mime)) return null;
  const breite = Number(ii.thumbwidth || ii.width) || 0, hoehe = Number(ii.thumbheight || ii.height) || 0;
  const em = ii.extmetadata || {};
  const titel = String(seite.title || "").replace(/^(File|Datei):/i, "").replace(/\.[a-z]{3,4}$/i, "");
  return {
    id: crypto.createHash("sha1").update(url).digest("hex").slice(0, 16),
    url, breite, hoehe, titel,
    beschreibung: ohneHtml(em.ImageDescription?.value).slice(0, 300),
    autor: ohneHtml(em.Artist?.value).slice(0, 120) || "unbekannt",
    lizenz: ohneHtml(em.LicenseShortName?.value).slice(0, 60) || "freie Lizenz",
    seite: /^https:\/\//.test(ii.descriptionurl || "") ? ii.descriptionurl : "",
    original: Number(ii.width) || breite,
  };
}

const IIPROP = "&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=1600&iiextmetadatafilter=LicenseShortName|Artist|ImageDescription&format=json&formatversion=2";

async function commonsSuche(q) {
  const j = await holeJson(`${COMMONS}?action=query&generator=search&gsrnamespace=6&gsrlimit=40&gsrsearch=${encodeURIComponent(`${q} filetype:bitmap`)}${IIPROP}`);
  return (j?.query?.pages || []).sort((a, b) => (a.index || 0) - (b.index || 0)).map(alsFoto).filter(Boolean);
}
async function commonsDateien(namen) {
  if (!namen.length) return [];
  const titles = namen.map((n) => `File:${String(n).replace(/^(File|Datei):/i, "")}`).join("|");
  const j = await holeJson(`${COMMONS}?action=query&titles=${encodeURIComponent(titles)}${IIPROP}`);
  return (j?.query?.pages || []).map(alsFoto).filter(Boolean);
}
// Wikipedia: Titelbild + (bei Autos ohne Datenbank) kurzer Steckbrief-Text.
async function wikipedia(q, sprache) {
  const j = await holeJson(`${WIKI(sprache)}?action=query&generator=search&gsrlimit=1&gsrsearch=${encodeURIComponent(q)}&prop=extracts|pageimages|info&inprop=url&exintro=1&explaintext=1&exsentences=3&piprop=name&format=json&formatversion=2`);
  const s = j?.query?.pages?.[0];
  if (!s) return null;
  return { titel: s.title || "", text: String(s.extract || "").replace(/\s+/g, " ").trim().slice(0, 600), bild: s.pageimage || "", link: s.fullurl || "" };
}

// ---------- Auswahl ----------
/** Bewertet Fotos: Marke + Modell-Kürzel müssen im Dateinamen stehen, Innenraum & Co. fliegen raus. */
// Kürzel als ganzes Wort: "m2" passt zu "BMW M2 G87", aber nicht zu "M240i"; "rs6" auch zu "RS 6".
const woerter = (t) => ` ${String(t || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, " ").trim()} `;
const kuerzelRe = (k) => {
  const teile = woerter(k).trim().split(" ").filter(Boolean).map((w) => w.replace(/([a-z])(?=\d)|(\d)(?=[a-z])/g, "$1$2 ?"));
  return new RegExp(` ${teile.join(" ?")} `);
};
export function waehleFotos(fotos, { marke, keys = [], ohne = [], aktuell = true, max = MAX_FOTOS } = {}) {
  const mw = markenWoerter(marke);
  const ks = keys.filter((k) => squash(k)).map(kuerzelRe), os = ohne.map(squash).filter(Boolean);
  const gesehen = new Set();
  const bewertet = [];
  fotos.forEach((f, i) => {
    const roh = `${f.titel} ${f.beschreibung || ""}`;
    const s = squash(f.titel), sb = squash(roh);
    if (gesehen.has(f.id) || RAUS.test(f.titel.replace(/[_-]+/g, " "))) return; // nur der Dateiname: Beschreibungen sagen oft "photographed", "engine" …
    if (!mw.some((w) => sb.includes(w))) return;
    const w = woerter(f.titel);
    if (ks.length && !ks.some((k) => k.test(w) || k.test(` ${s} `))) return;
    if (os.some((o) => s.includes(o))) return;
    const ratio = f.breite && f.hoehe ? f.breite / f.hoehe : 1.5;
    if (ratio < 1.15 || ratio > 2.6) return; // hochkant = meist Detail/Innenraum
    if (f.original && f.original < 800) return;
    gesehen.add(f.id);
    let p = 100 - i; // Reihenfolge der Suche zählt
    const jahr = Number((f.titel.match(/\b(19[5-9]\d|20[0-3]\d)\b/) || [])[1] || 0);
    if (aktuell && jahr >= 2019) p += 15;
    if (aktuell && jahr && jahr < 2012) p -= 30;
    if (/front|vorn|frontal|3\/4|three quarter|dreiviertel|\bfl\b|\bvl\b/i.test(roh)) p += 8;
    if (/rear|heck|hinten|back\b|\brr\b|\bhl\b/i.test(roh)) p -= 6;
    if (/\b(iaa|genf|geneva|motor show|autosalon|messe|ausstellung|showroom)\b/i.test(roh)) p -= 4; // Messehallen: oft Leute im Bild
    bewertet.push({ f, p });
  });
  return bewertet.sort((a, b) => b.p - a.p).slice(0, max).map((x) => x.f);
}

/** Suchauftrag aus der Datenbank (id) oder aus einem freien Namen ("Ford Mustang"). */
export function auftrag({ id = "", q = "", gen = "" } = {}) {
  for (const mk of MARKEN) {
    const mo = mk.modelle.find((m) => m.id === id);
    if (!mo) continue;
    const marke = mk.marke;
    const kern = mo.name.split(/\s+/).filter((w) => !/^(limousine|coup[eé]|avant|sportback|shooting|brake|competition|4matic\+?|xdrive\d*|edrive\d*|performance)$/i.test(w));
    const keys = mo.foto || [kern.slice(0, 2).join(" ")];
    const g = gen ? String(gen).replace(/[^\w-]/g, "").slice(0, 12) : "";
    return {
      key: `db:${id}${g ? `:${g}` : ""}`, marke,
      suche: `${marke === "Mercedes-AMG" ? "Mercedes-AMG" : marke} ${mo.name.replace(/\b(Limousine|Coupé|Sportback|Avant|4MATIC\+?|xDrive\d*|eDrive\d*)\b/g, "").replace(/\s+/g, " ").trim()}${g ? ` ${g}` : ""}`,
      keys, locker: mo.locker || [], ohne: mo.ohne || [], aktuell: !g && !/bis 20|20\d\d–|\d{4}–\d{4}/.test(mo.zusatz || ""),
    };
  }
  const text = String(q || "").replace(/[^\p{L}\p{N} .\-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 60);
  if (!text) return null;
  const [m1, ...rest] = text.split(" ");
  const zwei = /^(alfa|aston|land|range|rolls)$/i.test(m1) && rest.length ? `${m1} ${rest.shift()}` : m1;
  const modell = rest.join(" ");
  return { key: `frei:${squash(text)}`, marke: zwei, suche: text, keys: modell ? [modell.split(" ").slice(0, 2).join(" ")] : [], ohne: [], aktuell: true, frei: true };
}

const laeuft = new Map();
/**
 * Fotos (und bei freien Autos ein kurzer Wikipedia-Steckbrief) für das Studio.
 * @returns {Promise<{ok:boolean, fotos:object[], titel?:string, text?:string, link?:string, quelle:string, alt?:boolean}>}
 */
export async function fotosFuer(opt = {}) {
  const a = auftrag(opt);
  if (!a) return { ok: false, fotos: [], quelle: "", text: "Welches Auto, Chef?" };
  const ix = ladeIndex();
  const alt = ix.listen[a.key];
  if (alt && Date.now() - alt.at < (alt.fotos.length ? 30 : 1) * TAG) return antwort(alt);
  if (laeuft.has(a.key)) return laeuft.get(a.key);
  const p = (async () => {
    try {
      const [treffer, wiki] = await Promise.all([
        commonsSuche(a.suche).catch(() => []),
        wikipedia(a.suche, a.frei ? "de" : "en").catch(() => null),
      ]);
      let fotos = waehleFotos(treffer, a);
      // Zu wenig? Lockerer suchen (nur Marke + erstes Kürzel) und das Titelbild des Wikipedia-Artikels dazu.
      if (fotos.length < 3 && a.keys.length && a.locker?.length) fotos = [...fotos, ...waehleFotos(treffer, { ...a, keys: a.locker, max: MAX_FOTOS - fotos.length }).filter((f) => !fotos.some((x) => x.id === f.id))];
      if (fotos.length < 2 && wiki?.bild) {
        const titelbild = await commonsDateien([wiki.bild]).catch(() => []);
        fotos = [...fotos, ...titelbild.filter((f) => !fotos.some((x) => x.id === f.id))];
      }
      if (a.frei && fotos.length < 2) {
        const en = wiki?.bild ? null : await wikipedia(a.suche, "en").catch(() => null);
        if (en?.bild) fotos = [...fotos, ...(await commonsDateien([en.bild]).catch(() => []))];
      }
      fotos = fotos.slice(0, MAX_FOTOS);
      const eintrag = { at: Date.now(), fotos, ...(a.frei && wiki ? { titel: wiki.titel, text: wiki.text, link: wiki.link } : {}) };
      // Bei Netzfehler (nichts gefunden UND Wikipedia nicht erreichbar) den alten Stand behalten.
      if (!fotos.length && !wiki && alt) return antwort(alt, true);
      ix.listen[a.key] = eintrag;
      for (const f of fotos) ix.bilder[f.id] = f.url;
      speichereIndex();
      return antwort(eintrag);
    } finally { laeuft.delete(a.key); }
  })();
  laeuft.set(a.key, p);
  return p;
}
function antwort(e, altStand = false) {
  return {
    ok: e.fotos.length > 0,
    fotos: e.fotos.map(({ url, beschreibung, original, ...f }) => ({ ...f, bild: `/api/autos/bild/${f.id}` })),
    ...(e.titel ? { titel: e.titel } : {}), ...(e.text ? { text: e.text } : {}), ...(e.link ? { link: e.link } : {}),
    quelle: "Wikimedia Commons", ...(altStand ? { alt: true } : {}),
  };
}

/** Ein Foto (aus dem Speicher, sonst einmal von upload.wikimedia.org holen). */
export async function bild(id) {
  if (!/^[a-f0-9]{16}$/.test(String(id || ""))) return null;
  const datei = path.join(ORDNER(), `${id}.jpg`);
  try { const buf = fs.readFileSync(datei); return { buf, typ: typVon(buf.subarray(0, 12)) }; } catch { /* noch nicht da */ }
  const url = ladeIndex().bilder[id];
  if (!/^https:\/\/upload\.wikimedia\.org\//.test(url || "")) return null;
  const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(20000), redirect: "follow" });
  const typ = String(res.headers.get("content-type") || "").split(";")[0].trim();
  if (!res.ok || !/^image\/(jpeg|png|webp)$/.test(typ)) return null;
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 1000 || buf.length > MAX_BYTES) return null;
  try { fs.mkdirSync(ORDNER(), { recursive: true }); fs.writeFileSync(datei, buf); } catch { /* egal, dann eben jedes Mal */ }
  return { buf, typ };
}
function typVon(kopf) {
  if (kopf[0] === 0x89 && kopf[1] === 0x50) return "image/png";
  if (kopf.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return "image/jpeg";
}

/** Nur für Tests: Speicher vergessen. */
export function _zuruecksetzen() { index = null; laeuft.clear(); }
