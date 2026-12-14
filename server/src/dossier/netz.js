// Orts-Dossier (v4.10.0): Netz-Schicht. Alle Abrufe laufen über diese Datei:
// - fester, ehrlicher User-Agent (Nominatim/Wikidata verlangen das), Zeitlimit, Größenbremse
// - Zwischenspeicher auf dem Mac (data/dossiers/cache, Standard 24 Std.), damit öffentliche Dienste geschont werden
// - Nominatim höchstens 1 Anfrage pro Sekunde (deren Nutzungsregel)
// - Overpass mit Wiederholung und Ersatz-Servern (der Hauptserver ist oft ausgelastet)
// Für Tests lässt sich fetch austauschen (setzeFetch).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DATA_DIR } from "../config.js";

export const UA = "F.R.Ai.D.A.Y-Dossier/4.1 (privater Assistent; nur oeffentliche Daten)";
export const CACHE_DIR = path.join(DATA_DIR, "dossiers", "cache");
const MAX_BYTES = 30 * 1024 * 1024;

let fetchFn = (...a) => globalThis.fetch(...a);
let cacheAn = true;
let testModus = false;
/** Nur für Tests: eigenes fetch einsetzen und Zwischenspeicher aus. */
export const istTestModus = () => testModus;
export function setzeFetch(fn, { cache = false } = {}) { fetchFn = fn || ((...a) => globalThis.fetch(...a)); cacheAn = fn ? cache : true; testModus = Boolean(fn); }

const hash = (s) => crypto.createHash("sha1").update(s).digest("hex");
function cachePfad(schluessel, endung = "json") { return path.join(CACHE_DIR, `${hash(schluessel)}.${endung}`); }

function ausCache(schluessel, maxAlterMs, endung) {
  if (!cacheAn || !maxAlterMs) return null;
  try {
    const p = cachePfad(schluessel, endung);
    const st = fs.statSync(p);
    if (Date.now() - st.mtimeMs > maxAlterMs) return null;
    return { inhalt: fs.readFileSync(p), zeit: new Date(st.mtimeMs).toISOString() };
  } catch { return null; }
}
function inCache(schluessel, inhalt, endung) {
  if (!cacheAn) return;
  try {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    const p = cachePfad(schluessel, endung);
    fs.writeFileSync(p + ".tmp", inhalt);
    fs.renameSync(p + ".tmp", p);
  } catch { /* Cache ist nur ein Bonus */ }
}

let nominatimZuletzt = 0;
async function nominatimBremse(url) {
  if (testModus || !/nominatim\.openstreetmap\.org/.test(url)) return;
  const warte = nominatimZuletzt + 1100 - Date.now();
  nominatimZuletzt = Math.max(Date.now(), nominatimZuletzt + 1100);
  if (warte > 0) await new Promise((r) => setTimeout(r, warte));
}

/**
 * Holt eine Adresse. Antwort: { daten, zeit (ISO, wann abgerufen), ausCache }.
 * art: "json" | "text" | "bytes"
 */
export async function hole(url, { art = "json", maxAlterMs = 24 * 3600e3, timeout = 15000, methode = "GET", body = null, headers = {}, schluessel = null } = {}) {
  const key = schluessel || `${methode} ${url} ${body || ""}`;
  const endung = art === "bytes" ? "bin" : art === "text" ? "txt" : "json";
  const c = ausCache(key, maxAlterMs, endung);
  if (c) {
    const daten = art === "bytes" ? c.inhalt : art === "text" ? c.inhalt.toString("utf8") : JSON.parse(c.inhalt.toString("utf8"));
    return { daten, zeit: c.zeit, ausCache: true };
  }
  await nominatimBremse(url);
  const r = await fetchFn(url, {
    method: methode,
    body,
    headers: { "User-Agent": UA, Accept: art === "json" ? "application/json" : "*/*", "Accept-Language": "de,en;q=0.8", ...headers },
    signal: AbortSignal.timeout(timeout),
  });
  if (!r.ok) { const e = new Error(`HTTP ${r.status}`); e.status = r.status; throw e; }
  const len = Number(r.headers?.get?.("content-length") || 0);
  if (len > MAX_BYTES) throw new Error("Antwort zu groß");
  let roh;
  if (art === "bytes") roh = Buffer.from(await r.arrayBuffer());
  else roh = Buffer.from(await r.text(), "utf8");
  if (roh.length > MAX_BYTES) throw new Error("Antwort zu groß");
  const daten = art === "bytes" ? roh : art === "text" ? roh.toString("utf8") : JSON.parse(roh.toString("utf8"));
  if (art !== "text" || !/^overpass /.test(key) || roh.toString("utf8", 0, 1) === "{") inCache(key, roh, endung);
  return { daten, zeit: new Date().toISOString(), ausCache: false };
}

// Overpass: Hauptserver + Ersatz. Antworten sind manchmal HTML-Fehlerseiten trotz 200 → als Fehler werten.
export const OVERPASS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
];
export async function overpass(abfrage, { maxAlterMs = 24 * 3600e3, timeout = 25000 } = {}) {
  const q = `[out:json][timeout:25];${abfrage}`;
  let letzter = null;
  // Einmal alle Server, danach nur noch einmal den Hauptserver (schont die Dienste, Dossier wartet nicht ewig)
  const reihe = [...OVERPASS, null, OVERPASS[0]];
  for (const server of reihe) {
    if (!server) { await new Promise((r) => setTimeout(r, testModus ? 0 : 4000)); continue; }
    try {
      const r = await hole(server, { methode: "POST", body: "data=" + encodeURIComponent(q), headers: { "Content-Type": "application/x-www-form-urlencoded" }, timeout, maxAlterMs, schluessel: `overpass ${q}`, art: "text" });
      const t = String(r.daten).trim();
      if (!t.startsWith("{")) throw new Error("Overpass ausgelastet");
      const d = JSON.parse(t);
      if (d.remark && /error|timed out|runtime/i.test(d.remark) && !(d.elements || []).length) throw new Error("Overpass: " + d.remark.slice(0, 80));
      return { daten: d, zeit: r.zeit, server };
    } catch (e) { letzter = e; }
  }
  throw letzter || new Error("Overpass nicht erreichbar");
}
