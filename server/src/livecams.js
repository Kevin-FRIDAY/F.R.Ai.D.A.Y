// Live-Kameras auf dem Globus (v5.3.0) – Kevins Wunsch: „nimm den Code Live Kamera aus Mira, erweitere ihn und gib ihn Friday“.
// Grundlage: CODE-LIVE-KAMERA.md aus Kevin-FRIDAY/MiraAI, für Friday neu gebaut (ESM, Express) und erweitert.
//
// Quelle: „Live Environment Streams“ (github.com/william-ricchiuti/Live-Environment-Streams) – öffentliche
// Verkehrs- und Umweltkameras von Straßenbehörden (Caltrans, VDOT, MnDOT, Iowa DOT, Statens vegvesen …).
// Nur öffentliche Behörden-Kameras: keine privaten Kameras, keine Personen-Erkennung, nichts wird aufgenommen.
//
// Sicherheit des Stream-Durchreichers (/livecam/stream):
// • Jede Adresse ist mit SESSION_SECRET signiert und läuft nach 6 Stunden ab. Nur Adressen aus dem Kamera-Datensatz
//   oder aus einer Wiedergabeliste, die Friday selbst geholt hat, bekommen eine Signatur → niemand kann Friday als
//   offenen Durchreicher für beliebige Seiten benutzen (Fix gegenüber Mira: dort konnte eine Liste neue Server freischalten).
// • Nur https, keine Zugangsdaten in der Adresse, keine privaten Netze (Heimnetz, localhost, Tailscale).
// • Die Prüfung passiert beim Verbinden selbst (eigene DNS-Auflösung in https.request) – kein Umweg über
//   DNS-Tricks zwischen Prüfen und Abrufen.
// • Weiterleitungen werden einzeln geprüft (max. 3) statt blind befolgt (zweiter Fix gegenüber Mira).
// • Größen- und Zeitgrenzen, höchstens 16 Abrufe gleichzeitig.
import fs from "node:fs";
import path from "node:path";
import https from "node:https";
import dns from "node:dns";
import net from "node:net";
import crypto from "node:crypto";
import { DATA_DIR, config } from "./config.js";

const QUELLEN = [
  "https://raw.githubusercontent.com/william-ricchiuti/Live-Environment-Streams/main/streams.geojson",
  "https://cdn.jsdelivr.net/gh/william-ricchiuti/Live-Environment-Streams@main/streams.geojson",
];
const QUELLE_NAME = "Live Environment Streams";
const CACHE_DATEI = path.join(DATA_DIR, "livecams.json");
const CACHE_MS = 24 * 60 * 60 * 1000;
export const MAX_GLOBUS = 320;      // so viele Punkte zeigt der Globus (Mira: 250)
export const MIN_PRO_LAND = 8;
const SIGNATUR_MS = 6 * 60 * 60 * 1000;
const MAX_BYTES = 25 * 1024 * 1024;
const MAX_MANIFEST = 2 * 1024 * 1024;
const ZEIT_MS = 20000;
const MAX_GLEICHZEITIG = 16;
const QUALITAET = { premium: 0, high: 1, standard: 2, low: 3 };

// ---------------------------------------------------------------- Daten
let alle = [];            // alle nutzbaren Kameras (normalisiert)
let globus = [];          // ausgewogene Auswahl für den Globus
let stand = null;
let ladeVersprechen = null;

const LAENDER = { US: "USA", ID: "Indonesien", TH: "Thailand", NO: "Norwegen", TW: "Taiwan", DE: "Deutschland", GB: "Großbritannien", FR: "Frankreich", IT: "Italien", ES: "Spanien", JP: "Japan", CA: "Kanada", AU: "Australien" };
export const landName = (code) => LAENDER[code] || code || "unbekannt";

function kurzId(url) { return crypto.createHash("sha1").update(url).digest("base64url").slice(0, 10); }

/** GeoJSON → nur aktive, genau verortete https-Kameras mit HLS oder MP4 (wie in Mira). */
export function normalisiere(geojson) {
  const features = Array.isArray(geojson?.features) ? geojson.features : [];
  const out = [];
  const gesehen = new Set();
  for (const f of features) {
    const p = f?.properties || {};
    const k = f?.geometry?.coordinates;
    if (p.status && p.status !== "active") continue;
    if (p.coordinates_quality && p.coordinates_quality !== "exact") continue;
    if (p.url_type !== "hls" && p.url_type !== "mp4") continue;
    if (!Array.isArray(k) || !Number.isFinite(k[0]) || !Number.isFinite(k[1])) continue;
    if (Math.abs(k[1]) > 90 || Math.abs(k[0]) > 180) continue;
    if (typeof p.url !== "string" || !pruefeAdresse(p.url).ok) continue;
    const id = kurzId(p.url);
    if (gesehen.has(id)) continue;
    gesehen.add(id);
    out.push({
      id,
      name: String(p.name || "Kamera").slice(0, 140),
      ort: String(p.display_name || "").slice(0, 160),
      land: String(p.country_code || "").toUpperCase().slice(0, 2),
      lat: Math.round(k[1] * 1e5) / 1e5,
      lon: Math.round(k[0] * 1e5) / 1e5,
      url: p.url,
      typ: p.url_type,
      aufloesung: p.resolution ? String(p.resolution).slice(0, 20) : null,
      qualitaet: p.quality_tier || null,
      art: p.scene_type || p.environment || null,
      betreiber: p.attribution ? String(p.attribution).slice(0, 120) : null,
    });
  }
  return out;
}

/** Ausgewogene Auswahl: jedes Land bekommt mindestens MIN_PRO_LAND, beste Qualität zuerst, gleichmäßig verteilt. */
export function waehleAus(liste, max = MAX_GLOBUS) {
  const nachLand = new Map();
  for (const k of liste) {
    if (!nachLand.has(k.land)) nachLand.set(k.land, []);
    nachLand.get(k.land).push(k);
  }
  const gesamt = liste.length || 1;
  const wert = (k) => (QUALITAET[k.qualitaet] ?? 9) + (k.typ === "hls" ? 0 : 0.5);
  const out = [];
  for (const [, l] of nachLand) {
    // erst nach Qualität sortieren, dann über die Fläche verteilen (sonst liegen alle Punkte an einer Autobahn)
    const sortiert = [...l].sort((a, b) => wert(a) - wert(b) || a.lat - b.lat);
    const quote = Math.min(sortiert.length, Math.max(MIN_PRO_LAND, Math.round((max * sortiert.length) / gesamt)));
    const besten = sortiert.slice(0, Math.min(sortiert.length, quote * 3)).sort((a, b) => a.lat - b.lat || a.lon - b.lon);
    const schritt = besten.length / quote;
    for (let i = 0; i < quote; i++) out.push(besten[Math.floor(i * schritt)]);
  }
  return out;
}

async function holeText(url, maxBytes) {
  const res = await sichererAbruf(url, { maxBytes });
  if (res.status !== 200) { res.body.destroy(); throw new Error(`HTTP ${res.status}`); }
  return (await sammle(res.body, maxBytes)).toString("utf8");
}

async function ladeVonQuelle() {
  let letzter = null;
  for (const url of QUELLEN) {
    try { return JSON.parse(await holeText(url, 40 * 1024 * 1024)); } catch (err) { letzter = err; }
  }
  throw letzter || new Error("Kameradaten nicht erreichbar");
}

function setze(liste, wann) {
  alle = liste;
  globus = waehleAus(liste);
  stand = wann;
}

/** Lädt die Kameraliste (24 h zwischengespeichert, auch auf der Platte – klappt also auch, wenn GitHub hakt). */
export async function laden({ erzwingen = false } = {}) {
  if (!erzwingen && alle.length && stand && Date.now() - new Date(stand).getTime() < CACHE_MS) return alle;
  if (ladeVersprechen) return ladeVersprechen;
  ladeVersprechen = (async () => {
    if (!alle.length) {
      try {
        const d = JSON.parse(fs.readFileSync(CACHE_DATEI, "utf8"));
        if (Array.isArray(d.kameras) && d.kameras.length) setze(d.kameras, d.stand);
        if (!erzwingen && stand && Date.now() - new Date(stand).getTime() < CACHE_MS) return alle;
      } catch { /* noch kein Zwischenspeicher */ }
    }
    try {
      const liste = normalisiere(await ladeVonQuelle());
      if (!liste.length) throw new Error("Kameraliste ist leer");
      setze(liste, new Date().toISOString());
      try {
        fs.mkdirSync(DATA_DIR, { recursive: true });
        fs.writeFileSync(CACHE_DATEI, JSON.stringify({ stand, quelle: QUELLE_NAME, kameras: alle }));
      } catch { /* Zwischenspeicher ist nur Bonus */ }
    } catch (err) {
      if (!alle.length) throw err;
      console.error("Live-Kameras: Liste nicht erneuert, nutze Zwischenspeicher:", err.message);
    }
    return alle;
  })().finally(() => { ladeVersprechen = null; });
  return ladeVersprechen;
}

/** Nur für Tests. */
export function _setzeDaten(liste) { setze(liste, new Date().toISOString()); }

export const finde = (id) => alle.find((k) => k.id === id) || null;

// ---------------------------------------------------------------- Suche („Live-Kamera in Seattle“)
const LAND_WORTE = [
  [/\b(usa|amerika|vereinigte(n)? staaten|us)\b/, "US"], [/\bindonesien\b/, "ID"], [/\bthailand\b/, "TH"],
  [/\bnorwegen\b/, "NO"], [/\btaiwan\b/, "TW"], [/\bdeutschland\b/, "DE"],
];
// deutsche Namen → wie sie in der Liste stehen
const ORT_WORTE = {
  kalifornien: "california", virginia: "virginia", minnesota: "minnesota", iowa: "iowa", maryland: "maryland",
  louisiana: "louisiana", delaware: "delaware", washington: "washington", "new york": "new york", florida: "florida",
  texas: "texas", georgia: "georgia", oregon: "oregon", "los angeles": "los angeles", "san diego": "san diego",
  "san francisco": "san francisco", seattle: "seattle", bali: "denpasar", denpasar: "denpasar", jogja: "jogja",
  yogyakarta: "jogja", bangkok: "bangkok", oslo: "oslo", bergen: "bergen", taipeh: "taipei", taipei: "taipei",
};
const norm = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");

/** Kameras zu einem Ort/Land. Ergebnis nach Qualität sortiert. */
export function suche(begriff, max = 40) {
  const q = norm(begriff).replace(/[^a-z0-9 -]/g, " ").replace(/\s+/g, " ").trim();
  if (!q || !alle.length) return [];
  let treffer = null;
  for (const [re, code] of LAND_WORTE) if (re.test(q)) { treffer = alle.filter((k) => k.land === code); break; }
  if (!treffer) {
    const wort = ORT_WORTE[q] || q;
    treffer = alle.filter((k) => norm(`${k.ort} ${k.name}`).includes(wort));
    if (!treffer.length && wort.length >= 4) {
      // einzelne Wörter (z. B. „Kamera in Eureka Kalifornien“)
      const teile = q.split(" ").map((w) => ORT_WORTE[w] || w).filter((w) => w.length >= 4);
      treffer = alle.filter((k) => { const t = norm(`${k.ort} ${k.name}`); return teile.length && teile.every((w) => t.includes(w)); });
    }
  }
  const wert = (k) => (QUALITAET[k.qualitaet] ?? 9) + (k.typ === "hls" ? 0 : 0.5);
  return [...treffer].sort((a, b) => wert(a) - wert(b)).slice(0, max);
}

/** v18.7.0: Kameras in der Nähe eines Punkts (Luftlinie in km), die nächsten zuerst. */
export function naheBei(lat, lon, maxKm = 600, max = 6) {
  const R = Math.PI / 180, out = [];
  for (const k of alle) {
    const dLat = (k.lat - lat) * R, dLon = (k.lon - lon) * R;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat * R) * Math.cos(k.lat * R) * Math.sin(dLon / 2) ** 2;
    const km = 12742 * Math.asin(Math.min(1, Math.sqrt(a)));
    if (km <= maxKm) out.push([k, km]);
  }
  const wert = (k) => (QUALITAET[k.qualitaet] ?? 9);
  return out.sort((a, b) => a[1] - b[1] + (wert(a[0]) - wert(b[0])) * 30).slice(0, max).map(([k, km]) => ({ k, km: Math.round(km) }));
}

export function zahlen() {
  const pro = new Map();
  for (const k of alle) pro.set(k.land, (pro.get(k.land) || 0) + 1);
  return { gesamt: alle.length, globus: globus.length, laender: [...pro.entries()].sort((a, b) => b[1] - a[1]).map(([land, anzahl]) => ({ land, name: landName(land), anzahl })) };
}

/** Eine Runde über die Welt: pro Land abwechselnd eine gute Kamera. */
export function runde(anzahl = 12) {
  const proLand = new Map();
  for (const k of globus) { if (!proLand.has(k.land)) proLand.set(k.land, []); proLand.get(k.land).push(k); }
  const listen = [...proLand.values()].map((l) => [...l].sort(() => Math.random() - 0.5));
  const out = [];
  for (let i = 0; out.length < anzahl && i < 50; i++) for (const l of listen) if (l[i] && out.length < anzahl) out.push(l[i]);
  return out;
}

// ---------------------------------------------------------------- Signierte Adressen
function geheimnis() {
  const s = config.sessionSecret || "";
  return crypto.createHash("sha256").update("friday-livecam|" + s).digest();
}
function signatur(url, bis) { return crypto.createHmac("sha256", geheimnis()).update(`${bis}|${url}`).digest("base64url"); }

/** Adresse für den Browser: /livecam/stream?u=…&b=…&s=… */
export function signiere(url, bis = Date.now() + SIGNATUR_MS) {
  const b = Math.floor(bis / 1000);
  return `/livecam/stream?u=${Buffer.from(url).toString("base64url")}&b=${b}&s=${signatur(url, b)}`;
}

export function pruefeSignatur(q = {}) {
  let url;
  try { url = Buffer.from(String(q.u || ""), "base64url").toString("utf8"); } catch { return { fehler: "ungültige Adresse" }; }
  const b = Number(q.b);
  if (!url || !Number.isFinite(b)) return { fehler: "ungültige Adresse" };
  if (b * 1000 < Date.now()) return { fehler: "Adresse abgelaufen", code: 410 };
  const soll = Buffer.from(signatur(url, b));
  const ist = Buffer.from(String(q.s || ""));
  if (soll.length !== ist.length || !crypto.timingSafeEqual(soll, ist)) return { fehler: "Signatur passt nicht", code: 403 };
  const p = pruefeAdresse(url);
  if (!p.ok) return { fehler: p.fehler };
  return { url, bis: b * 1000 };
}

// ---------------------------------------------------------------- Netz-Schutz
export function pruefeAdresse(roh) {
  let u;
  try { u = new URL(roh); } catch { return { ok: false, fehler: "ungültige URL" }; }
  if (u.protocol !== "https:") return { ok: false, fehler: "nur https erlaubt" };
  if (u.username || u.password) return { ok: false, fehler: "Zugangsdaten nicht erlaubt" };
  const h = u.hostname.replace(/^\[|\]$/g, "");
  if (!h || h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal") || h.endsWith(".ts.net")) return { ok: false, fehler: "private Adresse blockiert" };
  if (net.isIP(h) && istPrivateAdresse(h)) return { ok: false, fehler: "private Adresse blockiert" };
  return { ok: true, url: u };
}

export function istPrivateAdresse(adresse) {
  const a4 = String(adresse).match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (a4) {
    const [a, b] = [Number(a4[1]), Number(a4[2])];
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
  }
  if (net.isIPv6(adresse)) {
    const n = String(adresse).toLowerCase();
    const m = n.match(/::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/);
    if (m) return istPrivateAdresse(m[1]);
    const erstes = n.split(":")[0];
    return n === "::" || n === "::1" || erstes.startsWith("fc") || erstes.startsWith("fd") || /^fe[89ab]/.test(erstes) || erstes.startsWith("ff");
  }
  return true; // unbekanntes Format → lieber blockieren
}

/** DNS-Auflösung direkt beim Verbinden: private Ziele werden hier abgelehnt (kein Prüfen-dann-Abrufen-Loch). */
export function sichererLookup(hostname, options, callback) {
  const cb = typeof options === "function" ? options : callback;
  const opts = typeof options === "function" ? {} : { ...(options || {}) };
  dns.lookup(hostname, { ...opts, all: true }, (err, adressen) => {
    if (err) return cb(err);
    const liste = Array.isArray(adressen) ? adressen : [{ address: adressen, family: net.isIP(adressen) }];
    if (!liste.length) return cb(new Error("Host nicht auflösbar"));
    if (liste.some((x) => istPrivateAdresse(x.address))) return cb(Object.assign(new Error("private Adresse blockiert"), { code: "EPRIVAT" }));
    if (opts.all) return cb(null, liste);
    cb(null, liste[0].address, liste[0].family);
  });
}

let laufend = 0;
const warteschlange = [];
async function platz() {
  if (laufend < MAX_GLEICHZEITIG) { laufend++; return; }
  await new Promise((r) => warteschlange.push(r));
  laufend++;
}
function frei() { laufend--; warteschlange.shift()?.(); }

function einAbruf(url) {
  return new Promise((resolve, reject) => {
    const req = https.request(url, {
      method: "GET",
      lookup: sichererLookup,
      timeout: ZEIT_MS,
      headers: { "User-Agent": "Friday-LiveCam/1.0", Accept: "*/*" },
    }, resolve);
    req.on("timeout", () => req.destroy(new Error("Zeitüberschreitung")));
    req.on("error", reject);
    req.end();
  });
}

/** Holt eine Adresse sicher ab. Weiterleitungen werden einzeln geprüft. Gibt { status, headers, body, url } zurück. */
let abrufFn = einAbruf;
/** Nur für Tests: Netz-Abruf ersetzen. */
export function _setzeAbruf(f) { abrufFn = f || einAbruf; }

export async function sichererAbruf(roh, { maxWeiter = 3, abruf = abrufFn } = {}) {
  let url = roh;
  await platz();
  try {
    for (let i = 0; i <= maxWeiter; i++) {
      const p = pruefeAdresse(url);
      if (!p.ok) throw Object.assign(new Error(p.fehler), { status: 403 });
      const res = await abruf(p.url.href);
      const st = res.statusCode || res.status;
      if (st >= 300 && st < 400 && res.headers?.location) {
        res.resume?.();
        url = new URL(res.headers.location, p.url).href;
        continue;
      }
      return { status: st, headers: res.headers || {}, body: res, url: p.url.href };
    }
    throw Object.assign(new Error("zu viele Weiterleitungen"), { status: 502 });
  } finally { frei(); }
}

function sammle(stream, maxBytes) {
  return new Promise((resolve, reject) => {
    const teile = [];
    let n = 0;
    stream.on("data", (c) => { n += c.length; if (n > maxBytes) { stream.destroy(); reject(new Error("zu groß")); } else teile.push(c); });
    stream.on("end", () => resolve(Buffer.concat(teile)));
    stream.on("error", reject);
  });
}

/** HLS-Wiedergabeliste umschreiben: jede Adresse (auch EXT-X-KEY/MAP) wird zur signierten Friday-Adresse. */
export function schreibeM3u8Um(text, basisUrl, bis) {
  const basis = new URL(basisUrl);
  const um = (uri) => {
    if (!uri || uri.startsWith("data:")) return uri;
    let ziel;
    try { ziel = new URL(uri, basis); } catch { return uri; }
    if (!pruefeAdresse(ziel.href).ok) return "#blockiert";
    return signiere(ziel.href, bis);
  };
  return String(text).split(/\r?\n/).map((zeile) => {
    const z = zeile.trim();
    if (!z) return zeile;
    if (z.startsWith("#")) return zeile.replace(/URI="([^"]+)"/g, (_g, u) => `URI="${um(u)}"`).replace(/URI='([^']+)'/g, (_g, u) => `URI='${um(u)}'`);
    const neu = um(z);
    return neu === "#blockiert" ? "" : neu;
  }).join("\n");
}

const ERLAUBTE_TYPEN = /^(application\/(vnd\.apple\.mpegurl|x-mpegurl|octet-stream|mp4)|audio\/(mpegurl|x-mpegurl|aac|mp4)|video\/(mp2t|mp4|iso\.segment|quicktime)|binary\/octet-stream)/i;

/** Express-Handler für /livecam/stream (Anmeldung über die Signatur, damit auch <video> in Safari ihn nutzen kann). */
export async function streamDurchreichen(req, res) {
  const s = pruefeSignatur(req.query);
  if (s.fehler) return res.status(s.code || 400).json({ fehler: s.fehler });
  let r;
  try { r = await sichererAbruf(s.url); } catch (err) {
    return res.status(err.status || 502).json({ fehler: `Kamera nicht erreichbar: ${err.message}` });
  }
  if (r.status !== 200) { r.body.resume?.(); return res.status(502).json({ fehler: `Kamera-Quelle antwortet mit ${r.status}` }); }
  const typ = String(r.headers["content-type"] || "").split(";")[0].trim();
  const pfad = new URL(r.url).pathname.toLowerCase();
  const manifest = pfad.endsWith(".m3u8") || /mpegurl/i.test(typ);
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (manifest) {
    try {
      const text = (await sammle(r.body, MAX_MANIFEST)).toString("utf8");
      if (!text.trimStart().startsWith("#EXTM3U")) return res.status(502).json({ fehler: "keine Wiedergabeliste" });
      res.type("application/vnd.apple.mpegurl").send(schreibeM3u8Um(text, r.url, s.bis));
    } catch (err) { if (!res.headersSent) res.status(502).json({ fehler: err.message }); }
    return;
  }
  // Nur Video-Teile durchreichen, keine Webseiten/Skripte (die könnten sonst unter Fridays Adresse laufen).
  const istSegment = /\.(ts|m4s|mp4|m4v|aac|fmp4|cmfv|cmfa|key)$/.test(pfad) || ERLAUBTE_TYPEN.test(typ);
  if (!istSegment || /html|javascript|xml|svg|json/i.test(typ)) { r.body.resume?.(); return res.status(415).json({ fehler: "kein Videostück" }); }
  res.status(200).type(ERLAUBTE_TYPEN.test(typ) ? typ : "application/octet-stream");
  if (r.headers["content-length"]) {
    if (Number(r.headers["content-length"]) > MAX_BYTES) { r.body.destroy(); return res.status(413).end(); }
    res.setHeader("Content-Length", r.headers["content-length"]);
  }
  res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
  let n = 0;
  r.body.on("data", (c) => { n += c.length; if (n > MAX_BYTES) { r.body.destroy(); res.destroy(); } });
  r.body.on("error", () => res.destroy());
  req.on("close", () => r.body.destroy());
  r.body.pipe(res);
}

// ---------------------------------------------------------------- Für den Browser
export const fuerBrowser = (k, bis) => k && ({
  id: k.id, name: k.name, ort: k.ort, titel: ortText(k), land: k.land, landName: landName(k.land), lat: k.lat, lon: k.lon,
  typ: k.typ, aufloesung: k.aufloesung, betreiber: k.betreiber, art: k.art, stream: signiere(k.url, bis),
});
const punkt = (k) => [k.id, k.lat, k.lon, k.land];

export function livecamsRouten(app, asyncRoute) {
  // Liste für den Globus: nur Punkte (klein), Stream-Adresse holt das Dashboard erst beim Antippen.
  app.get("/api/livecams", asyncRoute(async (_req, res) => {
    await laden();
    res.json({ stand, quelle: QUELLE_NAME, lizenz: "siehe Betreiber je Kamera", punkte: globus.map(punkt), ...zahlen() });
  }));
  app.get("/api/livecams/suche", asyncRoute(async (req, res) => {
    await laden();
    const l = suche(String(req.query.q || "").slice(0, 80), 30);
    res.json({ treffer: l.map((k) => fuerBrowser(k)), punkte: l.map(punkt) });
  }));
  app.get("/api/livecams/runde", asyncRoute(async (_req, res) => {
    await laden();
    res.json({ kameras: runde(12).map((k) => fuerBrowser(k)) });
  }));
  app.get("/api/livecams/kamera/:id", asyncRoute(async (req, res) => {
    await laden();
    const k = finde(String(req.params.id));
    if (!k) return res.status(404).json({ fehler: "Kamera nicht gefunden" });
    // Nachbarn: falls diese Kamera gerade offline ist, nimmt das Dashboard die nächste in der Nähe.
    const nah = alle.filter((x) => x.id !== k.id && x.land === k.land)
      .map((x) => [x, (x.lat - k.lat) ** 2 + (x.lon - k.lon) ** 2]).sort((a, b) => a[1] - b[1]).slice(0, 12).map(([x]) => fuerBrowser(x));
    res.json({ kamera: fuerBrowser(k), nah });
  }));
  // Außerhalb von /api: Anmeldung über die Signatur (Safari spielt HLS selbst ab und kann keine Kopfzeile mitschicken).
  app.get("/livecam/stream", (req, res) => { streamDurchreichen(req, res).catch(() => { if (!res.headersSent) res.status(502).end(); }); });
}

// ---------------------------------------------------------------- Sprache (ohne Claude)
const LIVE = "(live[- ]?kameras?|livekameras?|live[- ]?cams?|webcams?|verkehrskameras?|strassenkameras?|straßenkameras?|autobahnkameras?)";
const LIVE_MEHR = "(live[- ]?kameras|livekameras|live[- ]?cams|webcams|verkehrskameras|strassenkameras|straßenkameras|autobahnkameras|live[- ]?kamera auf dem globus)";
const ZEIG = /^(bitte )?((zeig|zeige|öffne|oeffne|mach|starte?|schalte?|blende?|such|suche|finde|bring)( mir| uns)?( mal)?( bitte)? )?/;
const vorbereiten = (text) => String(text || "").toLowerCase()
  .replace(/[„“”"!?.,;]/g, " ").replace(/\s+/g, " ").trim()
  .replace(/^(hey |hallo |ok |okay )?(friday|freitag)( |$)/, "").trim();

const kontext = new Map(); // Kanal → { ids, i, bis }
const KONTEXT_MS = 15 * 60 * 1000;

function merke(channel, ids) { kontext.set(channel, { ids, i: 0, bis: Date.now() + KONTEXT_MS }); }

/** Lesbarer Ortsname: „Seattle 11th Ave …“ statt „Germany“ oder „Agder, Norway“. */
export function ortText(k) {
  const ort = String(k.ort || "").replace(/,\s*(USA|Indonesia|Thailand|Norway|Taiwan|Germany)$/i, "").trim();
  const name = String(k.name || "").replace(/^(US|USA|NO|DE|TH|TW|ID|Germany|Norway)\s*-\s*/i, "").trim();
  if (!ort || /^(germany|norway|usa|thailand|taiwan|indonesia)$/i.test(ort) || !/[\s-]/.test(ort)) return name || ort || "Kamera";
  return ort;
}

function ansage(k, vorne = "Hier ist") {
  const ort = ortText(k);
  return `${vorne} eine Live-Kamera in ${landName(k.land) === "USA" ? "den USA" : landName(k.land)}: ${ort}.`;
}

export async function quickCommand(text, channel = "web") {
  const t = vorbereiten(text);
  if (!t || t.length > 120) return null;
  const re = (s) => new RegExp(s);
  const hatLive = re(`\\b${LIVE}\\b`).test(t);
  const k = kontext.get(channel);
  const imGespraech = k && Date.now() < k.bis;

  // „nächste Kamera“ / „andere Kamera“ – nur wenn gerade Live-Kameras laufen
  if (imGespraech && /^(die )?(nächste|naechste|andere|weitere|noch eine)( live)?[- ]?(kamera|cam|webcam)?( bitte)?$/.test(t)) {
    try { await laden(); } catch { /* Meldung unten */ }
    k.i = (k.i + 1) % k.ids.length;
    k.bis = Date.now() + KONTEXT_MS;
    const cam = finde(k.ids[k.i]);
    if (!cam) return null;
    return { answer: ansage(cam, "Weiter geht's mit"), actions: ["weltgeschehen", "livecams", `livecam:${cam.id}`] };
  }
  // v13.3.0: „Zeig mir alle nach und nach“, „öffne alle 30 Kameras“ – die Kameras von eben der Reihe nach durchgehen
  if (imGespraech && k.ids.length > 1 && /^((zeig|zeige|öffne|oeffne|spiel|geh|gehe)( mir| uns)?( mal)? )?(sie |die )?alle( \d+)?( (kameras?|cams|webcams))?( (nach und nach|der reihe nach|nacheinander|hintereinander|durch))?( bitte)?$/.test(t) && /\balle\b/.test(t)) {
    k.bis = Date.now() + KONTEXT_MS;
    return { answer: `Okay Boss, ich zeige dir alle ${k.ids.length} Kameras nacheinander. Sag „nächste Kamera“ zum Weiterspringen oder „Live-Kameras aus“ zum Beenden.`, actions: ["weltgeschehen", "livecams", `livecam_runde:${k.ids.slice(0, 40).join(",")}`] };
  }
  if (!hatLive) return null;

  // aus
  if (re(`^(${LIVE} )?(aus|ausblenden|ausschalten|weg|zu|schließen|schliessen|stopp|beenden)$`).test(t) || re(`^(blende|schalte|mach)( die)? ${LIVE} (aus|weg|zu)$`).test(t) || re(`^${LIVE} (aus|ausblenden|ausschalten|weg|beenden)$`).test(t)) {
    kontext.delete(channel);
    return { answer: "Live-Kameras sind aus, Boss.", actions: ["livecams_aus"] };
  }

  try { await laden(); } catch {
    return { answer: "Die Liste der Live-Kameras kann ich gerade nicht laden, Boss. Versuch es gleich nochmal.", actions: [] };
  }

  // wie viele
  if (/\bwie ?viele\b/.test(t)) {
    const z = zahlen();
    const top = z.laender.slice(0, 4).map((l) => `${l.name} ${l.anzahl.toLocaleString("de-DE")}`).join(", ");
    return { answer: `Ich kenne ${z.gesamt.toLocaleString("de-DE")} öffentliche Live-Kameras, vor allem ${top}. Auf dem Globus zeige ich ${z.globus} davon.`, actions: ["weltgeschehen", "livecams"] };
  }

  // Runde
  if (re(`\\b(runde|tour|rundgang|reise|rundreise)\\b`).test(t)) {
    const l = runde(12);
    if (!l.length) return { answer: "Gerade finde ich keine Live-Kameras für eine Runde, Boss.", actions: [] };
    merke(channel, l.map((x) => x.id));
    return { answer: "Okay Boss, ich zeige dir der Reihe nach Live-Kameras aus aller Welt. Sag „nächste Kamera“ zum Weiterspringen oder „Live-Kameras aus“ zum Beenden.", actions: ["weltgeschehen", "livecams", "livecam_runde"] };
  }

  // in/bei/aus <Ort>
  const m = t.match(re(`${LIVE}\\s+(?:in|aus|bei|von|für|fuer|um|rund um|an der|am|auf)\\s+(?:der |dem |den |die )?(?<ort>.{2,50})$`)) ||
    t.match(re(`^(?:zeig|zeige)?(?: mir)?\\s*(?:die |eine )?(?<ort>.{2,40}?)\\s+${LIVE}$`));
  if (m) {
    const ort = (m.groups?.ort || "").replace(/\s+(an|bitte|zeigen|öffnen|oeffnen)$/, "")
      .replace(/^((bitte|zeig|zeige|öffne|oeffne|mach|starte?|mir|uns|mal|die|eine|alle|deine|meine|öffentlichen|oeffentlichen)(\s+|$))+/, "").trim();
    if (ort && !/^(alle|die|eine|ein|der|globus|welt|der welt|aller welt|weltweit|ganzen welt)$/.test(ort)) {
      const l = suche(ort, 30);
      if (!l.length) {
        const z = zahlen();
        return { answer: `In ${ort} kenne ich keine öffentliche Live-Kamera, Boss. Ich habe welche in ${z.laender.slice(0, 6).map((x) => x.name).join(", ")}.`, actions: ["weltgeschehen", "livecams"] };
      }
      merke(channel, l.map((x) => x.id));
      const mehr = l.length > 1 ? ` Ich habe ${l.length} dort. Sag „nächste Kamera“ für die nächste.` : "";
      return { answer: ansage(l[0]) + mehr, actions: ["weltgeschehen", "livecams", `livecam:${l[0].id}`] };
    }
  }

  // „zeig mir eine Live-Kamera“ → irgendeine gute
  if (re(`\\b(eine|irgendeine|zufällige|zufaellige) ${LIVE}`).test(t)) {
    const l = runde(12);
    if (!l.length) return null;
    merke(channel, l.map((x) => x.id));
    return { answer: ansage(l[0]), actions: ["weltgeschehen", "livecams", `livecam:${l[0].id}`] };
  }

  // alle zeigen
  if (re(`^${ZEIG.source.slice(1)}(die |alle |deine |meine )?(öffentlichen |oeffentlichen )?${LIVE_MEHR}( auf dem globus| der welt| weltweit| aus aller welt| an| ein| einblenden| zeigen)*$`).test(t)) {
    const z = zahlen();
    merke(channel, runde(12).map((x) => x.id));
    return { answer: `Hier sind ${z.globus} öffentliche Live-Kameras auf dem Globus, Boss. Sag zum Beispiel „Live-Kamera in Seattle“ oder tipp einen grünen Punkt an.`, actions: ["weltgeschehen", "livecams"] };
  }
  return null;
}

export function _kontextLeeren() { kontext.clear(); }
