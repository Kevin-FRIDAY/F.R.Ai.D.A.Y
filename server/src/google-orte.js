// F.R.Ai.D.A.Y – Gespeicherte und markierte Orte aus Google Maps (v15.5.0)
// Google gibt diese Orte über keine offene Schnittstelle heraus. Der Weg ist Google Takeout
// (takeout.google.com → „Maps (Meine Orte)“ und „Gespeichert“): Die ZIP-Datei (oder einzelne
// Dateien daraus) lädt Kevin im Routen-Fenster hoch. Friday liest daraus:
//  - „Saved Places.json“ / „Gespeicherte Orte.json“ (GeoJSON mit Koordinaten, Adresse, Notiz)
//  - „Labeled places.json“ / „Markierte Orte.json“ (GeoJSON, eigene Namen wie „Oma“)
//  - Listen aus „Saved/…csv“ (Titel, Notiz, URL – Koordinaten nur, wenn sie in der URL stehen)
//  - KML aus Google My Maps
// Gespeichert wird alles nur auf dem Mac in data/google-orte.json.
import zlib from "node:zlib";
import * as store from "./store.js";

const DATEI = "google-orte";
const MAX = 3000;

// ---------- ZIP lesen (ohne Zusatz-Paket) ----------
export function zipDateien(buf) {
  const out = [];
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 70000); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("Die ZIP-Datei ist beschädigt.");
  const anzahl = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < anzahl && p + 46 <= buf.length; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const art = buf.readUInt16LE(p + 10), groesse = buf.readUInt32LE(p + 20);
    const nl = buf.readUInt16LE(p + 28), el = buf.readUInt16LE(p + 30), kl = buf.readUInt16LE(p + 32);
    const lokal = buf.readUInt32LE(p + 42);
    const name = buf.slice(p + 46, p + 46 + nl).toString("utf8");
    p += 46 + nl + el + kl;
    if (name.endsWith("/") || !/\.(json|geojson|csv|kml)$/i.test(name) || groesse > 40e6) continue;
    const lnl = buf.readUInt16LE(lokal + 26), lel = buf.readUInt16LE(lokal + 28);
    const start = lokal + 30 + lnl + lel, roh = buf.slice(start, start + groesse);
    try { out.push({ name, text: (art === 8 ? zlib.inflateRawSync(roh) : roh).toString("utf8") }); } catch { /* Eintrag überspringen */ }
  }
  return out;
}

// ---------- Hilfen ----------
const zahl = (x) => (Number.isFinite(+x) ? +x : null);
const gueltig = (lat, lon) => lat != null && lon != null && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0);
/** Koordinaten aus einer Google-Maps-URL: …@52.5,13.4… oder …!3d52.5!4d13.4… oder ?q=52.5,13.4 */
export function koordAusUrl(url) {
  const u = String(url || "");
  let m = u.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || u.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) || u.match(/[?&](?:q|query|ll)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/);
  if (!m) return null;
  const lat = +m[1], lon = +m[2];
  return gueltig(lat, lon) ? { lat, lon } : null;
}
function listeAusPfad(pfad, fallback) {
  const datei = String(pfad || "").split("/").pop().replace(/\.(json|geojson|csv|kml)$/i, "");
  if (/saved places|gespeicherte orte/i.test(datei)) return "Gespeichert";
  if (/labell?ed places|markierte orte|mit label/i.test(datei)) return "Markiert";
  return datei || fallback;
}
function csvZeilen(text) {
  const zeilen = [];
  let feld = "", zeile = [], inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) { if (c === '"') { if (text[i + 1] === '"') { feld += '"'; i++; } else inQ = false; } else feld += c; }
    else if (c === '"') inQ = true;
    else if (c === ",") { zeile.push(feld); feld = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; zeile.push(feld); zeilen.push(zeile); zeile = []; feld = ""; }
    else feld += c;
  }
  if (feld || zeile.length) { zeile.push(feld); zeilen.push(zeile); }
  return zeilen.filter((z) => z.some((f) => f.trim()));
}
const ent = (s) => String(s || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();

// ---------- Dateien lesen ----------
/** Eine Datei (Name + Text) → Liste von Orten { name, adresse, lat, lon, liste, notiz, url } */
export function leseDatei(name, text) {
  const liste = listeAusPfad(name, "Google Maps");
  const t = String(text || "").replace(/^\uFEFF/, "");
  const orte = [];
  if (/\.kml$/i.test(name) || /^\s*<\?xml|<kml[\s>]/i.test(t)) {
    for (const pm of t.match(/<Placemark[\s\S]*?<\/Placemark>/gi) || []) {
      const k = pm.match(/<coordinates>\s*(-?\d+\.?\d*),(-?\d+\.?\d*)/i);
      if (!k) continue;
      orte.push({ name: ent(pm.match(/<name>([\s\S]*?)<\/name>/i)?.[1]) || "Ort", notiz: ent(pm.match(/<description>([\s\S]*?)<\/description>/i)?.[1]).slice(0, 300), lat: +k[2], lon: +k[1], liste });
    }
    return orte;
  }
  if (/^\s*[{[]/.test(t)) {
    let j; try { j = JSON.parse(t); } catch { return orte; }
    const features = Array.isArray(j) ? j : j.features || [];
    for (const f of features) {
      const p = f.properties || f;
      const loc = p.location || p.Location || {};
      let [lon, lat] = f.geometry?.coordinates || [];
      lat = zahl(lat); lon = zahl(lon);
      if (!gueltig(lat, lon)) { lat = zahl(loc.latitude ?? loc["Geo Coordinates"]?.Latitude); lon = zahl(loc.longitude ?? loc["Geo Coordinates"]?.Longitude); }
      const url = p.google_maps_url || p["Google Maps URL"] || "";
      if (!gueltig(lat, lon)) { const k = koordAusUrl(url); if (k) ({ lat, lon } = k); }
      const nm = loc.name || p.name || p.Title || p.title || loc.Name || loc.address || p.address || "";
      if (!nm && !gueltig(lat, lon)) continue;
      orte.push({ name: String(nm || "Markierter Ort").slice(0, 120), adresse: String(loc.address || loc.Address || p.address || "").slice(0, 200), notiz: String(p.Comment || p.comment || p.Note || "").slice(0, 300), url: String(url).slice(0, 400), lat: gueltig(lat, lon) ? lat : null, lon: gueltig(lat, lon) ? lon : null, liste });
    }
    return orte;
  }
  // CSV (Takeout „Gespeichert“: Title,Note,URL[,Tags,Comment])
  const z = csvZeilen(t);
  if (z.length < 2) return orte;
  const kopf = z[0].map((h) => h.trim().toLowerCase());
  const sp = (...namen) => kopf.findIndex((h) => namen.includes(h));
  const iT = sp("title", "titel", "name"), iN = sp("note", "notiz"), iU = sp("url"), iC = sp("comment", "kommentar"), iA = sp("address", "adresse");
  if (iT < 0) return orte;
  for (const r of z.slice(1)) {
    const nm = (r[iT] || "").trim();
    if (!nm) continue;
    const url = iU >= 0 ? r[iU] || "" : "";
    const k = koordAusUrl(url);
    orte.push({ name: nm.slice(0, 120), adresse: iA >= 0 ? (r[iA] || "").slice(0, 200) : "", notiz: [iN >= 0 ? r[iN] : "", iC >= 0 ? r[iC] : ""].filter(Boolean).join(" · ").slice(0, 300), url: url.slice(0, 400), lat: k?.lat ?? null, lon: k?.lon ?? null, liste });
  }
  return orte;
}

/** Hochgeladene Datei (Buffer) → Orte. ZIP wird ausgepackt. */
export function lese(dateiname, buf) {
  const istZip = buf.length > 4 && buf.readUInt32LE(0) === 0x04034b50;
  const dateien = istZip ? zipDateien(buf).filter((d) => /maps|meine orte|your places|saved|gespeichert|places|orte|\.kml$/i.test(d.name)) : [{ name: dateiname || "Orte.json", text: buf.toString("utf8") }];
  const alle = [];
  for (const d of dateien) alle.push(...leseDatei(d.name, d.text));
  return alle;
}

// ---------- Speichern ----------
const schluessel = (o) => `${o.name.toLowerCase()}|${o.lat != null ? o.lat.toFixed(4) : ""}|${o.lon != null ? o.lon.toFixed(4) : ""}`;
export function alle() { return store.load(DATEI, { orte: [] }).orte || []; }
/** Fügt Orte hinzu (Doppelte zusammengefasst). Gibt { neu, gesamt, ohneKoord } zurück. */
export function uebernehmen(neue) {
  const d = store.load(DATEI, { orte: [] });
  const map = new Map((d.orte || []).map((o) => [schluessel(o), o]));
  let neu = 0;
  for (const o of neue) {
    const k = schluessel(o);
    if (map.has(k)) { const alt = map.get(k); if (!alt.liste.includes(o.liste)) alt.liste += `, ${o.liste}`; continue; }
    if (map.size >= MAX) break;
    map.set(k, { ...o, id: `g${Date.now().toString(36)}${map.size}` }); neu++;
  }
  d.orte = [...map.values()];
  d.stand = new Date().toISOString();
  store.save(DATEI, d);
  return { neu, gesamt: d.orte.length, ohneKoord: d.orte.filter((o) => o.lat == null).length };
}
export function loeschen(id) {
  const d = store.load(DATEI, { orte: [] });
  d.orte = id ? (d.orte || []).filter((o) => o.id !== id) : [];
  store.save(DATEI, d);
  return d.orte.length;
}
/** Koordinaten nachtragen (z. B. nachdem ein Ort ohne Koordinaten einmal gesucht wurde). */
export function merkeKoord(id, lat, lon) {
  const d = store.load(DATEI, { orte: [] });
  const o = (d.orte || []).find((x) => x.id === id);
  if (o && gueltig(lat, lon)) { o.lat = lat; o.lon = lon; store.save(DATEI, d); }
}

// ---------- Suchen ----------
const norm = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, " ").trim();
/** Text → gespeicherter Ort (genauer Name zuerst, dann Anfang, dann enthalten). */
export function finde(text, liste = alle()) {
  const q = norm(String(text || "").replace(/^(meine[mnrs]?|unsere[mnrs]?|zu[mr]?|der|die|das|dem|den)\s+/i, "").replace(/^(gespeicherte[nmr]?|markierte[nmr]?)\s+(ort\s+)?/i, ""));
  if (q.length < 3) return null;
  const mitN = liste.map((o) => ({ o, n: norm(o.name) })).filter((x) => x.n);
  // Teil-Treffer nur, wenn der gesagte Text den Namen größtenteils abdeckt –
  // sonst würde „Hamburg“ zum gespeicherten „Hamburg Elbphilharmonie“ führen statt in die Stadt.
  const genug = (x) => q.length >= 5 && q.length / x.n.length >= 0.6;
  return mitN.find((x) => x.n === q)?.o
    || mitN.find((x) => x.n.startsWith(q) && genug(x))?.o
    || mitN.find((x) => x.n.includes(q) && genug(x))?.o
    || null;
}
