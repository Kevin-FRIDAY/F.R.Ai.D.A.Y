// Gebiets-Wache (v3.8.0, aus Beitrag friday-beitraege #13): Kevin legt eigene Gebiete an (Land, Stadt oder
// Kartenausschnitt), Friday prüft regelmäßig ÖFFENTLICHE Ereignisse darin und legt sie in eine Zeitleiste.
// Der Beitrag brachte die Kernlogik (gebietswache-kern.js, gebietswache-geo.js) und die Alarmzentrale-Oberfläche;
// hier ist der „Datenquellen-Orchestrator“: er holt nur Daten, die Friday schon hat (USGS-Beben, NASA EONET/FIRMS,
// GDACS, öffentliche Notfall-Squawks), mit deren eigenem Cache – keine neuen Dienste, kein Dauer-Polling.
// Grenze: nur Naturereignisse, Katastrophen und öffentliche Flug-Notfallcodes. Keine Personen, keine Kameras, keine Konten.
// Gespeichert in server/data/gebietswache.json. Benachrichtigungen nur, wenn Kevin sie ausdrücklich einschaltet.
import * as store from "./store.js";
import { evaluateWatch, buildWatchAlerts, validateWatch } from "./gebietswache-kern.js";
import { findeLand } from "./laenderinfo.js";

const NAME = "gebietswache";
const MAX_GEBIETE = 20;
const MAX_ZEITLEISTE = 400;
const MAX_BEKANNT = 500;
const TAKT_MS = 10 * 60 * 1000; // alle 10 Minuten, die Quellen cachen selbst 1–15 Minuten
const neueId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const jetzt = () => new Date().toISOString();

const LEER = { watches: [], events: [], sourceStatus: [], preferences: { notificationsEnabled: false }, bekannt: {} };
export function lade() {
  const d = store.load(NAME, {});
  return { ...structuredClone(LEER), ...d, preferences: { ...LEER.preferences, ...(d.preferences || {}) }, bekannt: d.bekannt || {} };
}
const speichere = (d) => store.save(NAME, d);

// ---------- Gebiete ----------
/** Kreis um einen Punkt als Polygon (GeoJSON: [Länge, Breite]). */
export function kreisPolygon(lat, lon, radiusKm, punkte = 32) {
  const ring = [];
  const dLat = radiusKm / 111.32;
  const dLon = radiusKm / (111.32 * Math.max(0.05, Math.cos((lat * Math.PI) / 180)));
  for (let i = 0; i < punkte; i++) {
    const w = (i / punkte) * 2 * Math.PI;
    ring.push([Math.max(-180, Math.min(180, +(lon + dLon * Math.cos(w)).toFixed(5))), Math.max(-90, Math.min(90, +(lat + dLat * Math.sin(w)).toFixed(5)))]);
  }
  ring.push(ring[0]);
  return { type: "Polygon", coordinates: [ring] };
}

/** Rechteck aus einem Kartenausschnitt (Süd, West, Nord, Ost). */
export function rechteckPolygon(s, w, n, o) {
  const z = [s, w, n, o].map(Number);
  if (z.some((x) => !Number.isFinite(x)) || z[0] >= z[2] || z[1] >= z[3] || Math.abs(z[0]) > 90 || Math.abs(z[2]) > 90 || Math.abs(z[1]) > 180 || Math.abs(z[3]) > 180) return null;
  return { type: "Polygon", coordinates: [[[z[1], z[0]], [z[3], z[0]], [z[3], z[2]], [z[1], z[2]], [z[1], z[0]]]] };
}

// Grobe Radien für große Länder (sonst 350 km um den Mittelpunkt)
const LAND_RADIUS = { "840": 2200, "124": 2500, "643": 3000, "156": 2000, "076": 2000, "036": 2000, "356": 1500, "032": 1400, "012": 900, "180": 900, "360": 1600, "484": 1200, "682": 900, "364": 900, "304": 1200 };

/** Gebiet anlegen: { name, lat, lon, radiusKm } | { name, bounds: [s,w,n,o] } | { name, geometry }. */
export function gebietAnlegen(eingabe = {}) {
  const d = lade();
  if (d.watches.length >= MAX_GEBIETE) throw new Error(`Höchstens ${MAX_GEBIETE} Gebiete.`);
  const name = String(eingabe.name || "").trim().slice(0, 60);
  let geometry = null;
  if (eingabe.geometry) geometry = eingabe.geometry;
  else if (Array.isArray(eingabe.bounds)) geometry = rechteckPolygon(...eingabe.bounds);
  else if (Number.isFinite(+eingabe.lat) && Number.isFinite(+eingabe.lon)) {
    const r = Math.max(5, Math.min(3000, Number(eingabe.radiusKm) || 100));
    geometry = kreisPolygon(+eingabe.lat, +eingabe.lon, r);
  }
  const watch = {
    id: "g" + neueId(), name: name || "Mein Gebiet", geometry, enabled: true,
    notificationsEnabled: Boolean(eingabe.benachrichtigen),
    categories: Array.isArray(eingabe.categories) ? eingabe.categories.map(String).slice(0, 10) : [],
    mitte: Number.isFinite(+eingabe.lat) ? { lat: +eingabe.lat, lon: +eingabe.lon } : null,
    radiusKm: Number(eingabe.radiusKm) || null, createdAt: jetzt(), lastCheckedAt: null,
  };
  const ok = validateWatch(watch);
  if (!ok.ok) throw new Error(ok.error);
  d.watches.push(watch);
  speichere(d);
  return watch;
}

export function gebietAendern(id, aenderung = {}) {
  const d = lade();
  const w = d.watches.find((x) => x.id === id);
  if (!w) return null;
  if (typeof aenderung.enabled === "boolean") w.enabled = aenderung.enabled;
  if (typeof aenderung.notificationsEnabled === "boolean") w.notificationsEnabled = aenderung.notificationsEnabled;
  if (typeof aenderung.name === "string" && aenderung.name.trim()) w.name = aenderung.name.trim().slice(0, 60);
  speichere(d);
  return w;
}

export function gebietLoeschen(id) {
  const d = lade();
  const vorher = d.watches.length;
  d.watches = d.watches.filter((w) => w.id !== id);
  d.events = d.events.filter((e) => e.watchId !== id);
  delete d.bekannt[id];
  speichere(d);
  return vorher !== d.watches.length;
}

/** Zustand aus der Oberfläche übernehmen: gelesen, Timeline geleert, Einstellungen, Gebiete pausiert. */
export function zustandUebernehmen(neu = {}) {
  const d = lade();
  if (neu.preferences && typeof neu.preferences.notificationsEnabled === "boolean") d.preferences.notificationsEnabled = neu.preferences.notificationsEnabled;
  if (Array.isArray(neu.events)) {
    const gelesen = new Set(neu.events.filter((e) => e?.read).map((e) => String(e.id)));
    const bleiben = new Set(neu.events.map((e) => String(e?.id)));
    d.events = d.events.filter((e) => bleiben.has(e.id)).map((e) => (gelesen.has(e.id) ? { ...e, read: true } : e));
  }
  if (Array.isArray(neu.watches)) {
    for (const nw of neu.watches) {
      const w = d.watches.find((x) => x.id === nw?.id);
      if (w && typeof nw.enabled === "boolean") w.enabled = nw.enabled;
    }
  }
  speichere(d);
  return oeffentlich(d);
}

const oeffentlich = (d) => ({ watches: d.watches, events: d.events, sourceStatus: d.sourceStatus, preferences: d.preferences });
export const zustand = () => oeffentlich(lade());

// ---------- Datenquellen-Orchestrator ----------
// Jede Quelle liefert Ereignisse im Schema des Beitrags: { id, source, sourceUrl, observedAt, fetchedAt, title, category, point:[lon,lat] }.
const EONET_ART = { feuer: "wildfire", vulkane: "volcano", stuerme: "storm", fluten: "flood", erdrutsch: "landslide", staub: "dust", duerre: "drought", eis: "ice" };
const EONET_NAME = { wildfire: "Brand", volcano: "Vulkan", storm: "Sturm", flood: "Flut", landslide: "Erdrutsch", dust: "Staubsturm", drought: "Dürre", ice: "Eis" };
const GDACS_ART = { EQ: "earthquake", TC: "storm", FL: "flood", VO: "volcano", WF: "wildfire", DR: "drought" };

export const QUELLEN = [
  { id: "usgs", name: "USGS Erdbeben", hole: async () => {
    const { getQuakes } = await import("./lagezentrum.js");
    return (await getQuakes()).map((q) => ({
      id: `usgs:${q.zeit}:${q.lon.toFixed(2)}:${q.lat.toFixed(2)}`, source: "USGS", sourceUrl: "https://earthquake.usgs.gov/earthquakes/map/",
      observedAt: q.zeit, title: `Erdbeben M ${String(q.staerke).replace(".", ",")} · ${q.ort}`, category: "earthquake", point: [q.lon, q.lat],
    }));
  } },
  { id: "eonet", name: "NASA EONET / FIRMS", hole: async () => {
    const { getEonet } = await import("./lagezentrum.js");
    const d = await getEonet();
    const out = [];
    for (const [key, liste] of Object.entries(d || {})) {
      const cat = EONET_ART[key] || "nature";
      for (const e of liste || []) {
        if (!Number.isFinite(e.lon) || !Number.isFinite(e.lat)) continue;
        out.push({ id: `eonet:${cat}:${e.titel || ""}:${e.lon.toFixed(1)}:${e.lat.toFixed(1)}`, source: "NASA EONET", sourceUrl: e.link || "https://eonet.gsfc.nasa.gov/",
          observedAt: e.zeit || null, title: e.titel || EONET_NAME[cat] || "Naturereignis", category: cat, point: [e.lon, e.lat] });
      }
    }
    return out;
  } },
  { id: "gdacs", name: "GDACS Katastrophen", hole: async () => {
    const { getAlarm } = await import("./lagezentrum.js");
    const a = await getAlarm();
    return (a?.ereignisse || []).filter((e) => Number.isFinite(e?.lon) && Number.isFinite(e?.lat)).map((e) => ({
      id: `gdacs:${e.typ}:${e.name || e.titel}:${e.von || ""}`, source: "GDACS", sourceUrl: e.bericht || e.link || "https://www.gdacs.org/",
      observedAt: e.von || e.zeit || null, title: `${e.titel || ""}${e.name ? " " + e.name : ""}`.trim() || "Katastrophenmeldung", category: GDACS_ART[e.typ] || "disaster", point: [e.lon, e.lat],
    }));
  } },
  { id: "notflug", name: "Flug-Notfallcodes (adsb.lol)", hole: async () => {
    const { getNotflug } = await import("./lageplus.js");
    const d = await getNotflug();
    return (d?.flugzeuge || []).filter((f) => Number.isFinite(f.lon) && Number.isFinite(f.lat)).map((f) => ({
      id: `notflug:${f.hex}:${f.squawk || ""}`, source: "adsb.lol", sourceUrl: `https://globe.adsb.lol/?icao=${encodeURIComponent(f.hex)}`,
      observedAt: null, title: `Flugzeug meldet Notfall-Code ${f.squawk || ""}${f.rufzeichen ? " · " + f.rufzeichen : ""}`.trim(), category: "flight", point: [f.lon, f.lat],
    }));
  } },
];

/** Holt alle Quellen, nie länger als 20 s je Quelle. Fehler werden als Quellenstatus sichtbar, nicht als „keine Ereignisse“. */
export async function sammle(quellen = QUELLEN) {
  const status = [], events = [];
  await Promise.all(quellen.map(async (q) => {
    const fetchedAt = jetzt();
    try {
      const liste = await Promise.race([q.hole(), new Promise((_, rej) => setTimeout(() => rej(new Error("Zeitüberschreitung")), 20000))]);
      for (const e of liste) events.push({ ...e, fetchedAt });
      status.push({ id: q.id, name: q.name, status: "ok", lastFetchedAt: fetchedAt, anzahl: liste.length, message: `${liste.length} öffentliche Ereignisse` });
    } catch (err) {
      status.push({ id: q.id, name: q.name, status: "gestört", lastFetchedAt: fetchedAt, anzahl: 0, message: String(err?.message || err).slice(0, 140) });
    }
  }));
  return { events, status };
}

let laeuft = false;
/** Alle aktiven Gebiete prüfen. melde(titel, text) bekommt Alarme nur bei doppeltem Opt-in (Gebiet + allgemein). */
export async function pruefen({ quellen, melde } = {}) {
  if (laeuft) return { neu: 0, laeuft: true };
  laeuft = true;
  try {
    let d = lade();
    const aktiv = d.watches.filter((w) => w.enabled !== false);
    if (!aktiv.length) return { neu: 0, gebiete: 0 };
    const { events, status } = await sammle(quellen);
    d = lade(); // inzwischen geänderte Gebiete nicht überschreiben
    d.sourceStatus = status;
    let neu = 0;
    const alarme = [];
    for (const w of d.watches) {
      if (w.enabled === false) continue;
      const bekannt = d.bekannt[w.id] || [];
      const r = evaluateWatch(w, events, bekannt);
      w.lastCheckedAt = jetzt();
      for (const { id, event } of r.newMatches) {
        d.events.push({ id: `${w.id}:${id}`, eventId: id, watchId: w.id, watchName: w.name, title: event.title, category: event.category, source: event.source,
          sourceUrl: event.sourceUrl, observedAt: event.observedAt, fetchedAt: event.fetchedAt, point: event.point, status: "neu", read: false });
        neu++;
      }
      // Beim allerersten Prüfen eines Gebiets keine Alarm-Flut: alles Bestehende landet nur in der Zeitleiste.
      if (w.erstPruefung !== false) w.erstPruefung = false;
      else if (d.preferences.notificationsEnabled) alarme.push(...buildWatchAlerts(w, r));
      d.bekannt[w.id] = [...new Set([...bekannt, ...r.matched.map((m) => m.id)])].slice(-MAX_BEKANNT);
    }
    d.events = d.events.slice(-MAX_ZEITLEISTE);
    speichere(d);
    if (alarme.length && melde) {
      const kurz = alarme.slice(0, 5).map((a) => `• ${a.watchName}: ${a.title} (${a.source})`).join("\n");
      try { await melde("Gebiets-Wache", alarme.length > 5 ? `${kurz}\n… und ${alarme.length - 5} weitere` : kurz); } catch (err) { console.error("Gebiets-Wache melden:", err.message); }
    }
    return { neu, gebiete: aktiv.length, alarme: alarme.length };
  } finally { laeuft = false; }
}

let takt = null;
export function starteGebietswache(melde) {
  clearInterval(takt);
  const lauf = () => pruefen({ melde }).catch((err) => console.error("Gebiets-Wache:", err.message));
  setTimeout(lauf, 90 * 1000).unref?.();
  takt = setInterval(lauf, TAKT_MS);
  takt.unref?.();
}

// ---------- Sprache ----------
const norm = (t) => String(t || "").toLowerCase().replace(/[„“"!?.,]/g, " ").replace(/\s+/g, " ").trim()
  .replace(/^(hey |hallo |ok |okay )?(friday|freitag) /, "").replace(/\bgebiets?[- ]?wache\b/g, "gebietswache");
// „Gebietswache für Japan“, „richte eine Gebietswache um Hamburg ein“, „beobachte die Gegend um Kiel“ → jeder Ort.
const ANLEGEN = /^(?:bitte )?(?:(?:starte|richte|leg|lege|mach|erstelle)(?: mir)? (?:eine |die )?gebietswache(?: ein| an)? (?:für|fuer|um|in|über|ueber) |gebietswache (?:für|fuer|um|in|über|ueber) |(?:behalte|beobachte|bewache) (?:das gebiet|die gegend|die region) (?:um |in |rund um )?)(?:den |die |das |der )?(.{2,40}?)(?: ein| an)?(?: im auge| für mich| fuer mich)?$/;
// „Behalte Japan im Auge“ → nur bei Ländern (sonst gehört „behalte Bitcoin im Auge“ dem Dauer-Wächter).
const ANLEGEN_LAND = /^(?:bitte )?(?:behalte|beobachte|bewache) (?:den |die |das |der )?(.{2,40}?)(?: im auge| für mich| fuer mich)?$/;
const OEFFNEN = /^(?:bitte )?(?:(?:öffne|oeffne|zeig(?:e)?(?: mir)?|starte?) (?:die |mir die )?)?(?:gebietswache|alarmzentrale)(?: öffnen| oeffnen| an| zeigen)?$/;
// v4.5.0: „Was passiert gerade in meiner Umgebung?“ → Wache und Lageinformationen am Globus.
const BERICHT = /^(?:was (?:gibt(?:'s| es)|ist) (?:neues |los )?in meinen gebieten|was meldet die gebietswache|gebietswache (?:bericht|status|lage)|(?:gibt es|gibt's) (?:was )?neues in meinen gebieten|was passiert(?:e|t)?(?: gerade| aktuell)? in (?:meiner )?umgebung)$/;

const PERSON = /^(mich|ihn|sie|mein(?:e|en)? (?:frau|mann|kind|kinder|freundin|freund|nachbar\w*|ex\w*|chef\w*|kolleg\w*)|personen?|leute|menschen)\b/;

/** finde(text) → { lat, lon, label } (Ortssuche aus routen.js, für Tests austauschbar). */
export async function quickCommand(text, { finde } = {}) {
  const t = norm(text);
  if (!t || t.length > 90 || !/gebietswache|alarmzentrale|meinen gebieten|behalte|beobachte|bewache|umgebung/.test(t)) return null;
  if (OEFFNEN.test(t)) return { answer: "Hier ist die Gebiets-Wache, Boss.", actions: ["ueberwachung_zentrale", "welt_reiter:wache"] };
  if (BERICHT.test(t)) {
    const d = lade();
    if (!d.watches.length) return { answer: "Du hast noch kein Gebiet. Sag zum Beispiel: Gebietswache für Japan.", actions: ["ueberwachung_zentrale", "welt_reiter:wache"] };
    const offen = d.events.filter((e) => !e.read);
    const teile = offen.slice(-3).reverse().map((e) => `${e.watchName}: ${e.title}`);
    return { answer: offen.length ? `${offen.length === 1 ? "Eine neue Meldung" : `${offen.length} neue Meldungen`} in deinen Gebieten. ${teile.join(". ")}.` : `${d.watches.length === 1 ? "In deinem Gebiet" : `In deinen ${d.watches.length} Gebieten`} ist nichts Neues gemeldet. Ich schaue weiter.`, actions: ["ueberwachung_zentrale", "welt_reiter:wache"] };
  }
  let m = t.match(ANLEGEN);
  if (!m) { m = t.match(ANLEGEN_LAND); if (!m || (!findeLand(m[1].trim()) && !PERSON.test(m[1].trim()))) return null; }
  const ziel = m[1].trim();
  if (PERSON.test(ziel)) {
    return { answer: "Personen beobachte ich nicht, Boss. Die Gebiets-Wache ist nur für Orte und öffentliche Ereignisse wie Beben, Brände oder Stürme.", actions: [] };
  }
  let ort = null, radiusKm = 100;
  const land = findeLand(ziel);
  if (land) { ort = { lat: land.lat, lon: land.lon, label: land.name }; radiusKm = LAND_RADIUS[land.id] || 350; }
  else if (finde) { try { const o = await finde(ziel); if (o) ort = { lat: o.lat, lon: o.lon, label: o.name || o.label || ziel }; } catch { /* unten */ } }
  if (!ort) return { answer: `${ziel.replace(/(^|[\s-])\p{L}/gu, (x) => x.toUpperCase())} finde ich gerade nicht auf der Karte.`, actions: [] };
  let w;
  try { w = gebietAnlegen({ name: ort.label, lat: ort.lat, lon: ort.lon, radiusKm }); }
  catch (err) { return { answer: `Das Gebiet kann ich nicht anlegen: ${err.message}`, actions: [] }; }
  pruefen().catch(() => {});
  return {
    answer: `Okay Boss, ich behalte ${ort.label} im Auge, ${radiusKm} Kilometer rundherum. Beben, Brände, Stürme und Katastrophen landen in der Zeitleiste.`,
    actions: ["ueberwachung_zentrale", "welt_reiter:wache", `gebietswache_zeige:${w.id}`],
  };
}

// ---------- API ----------
export function gebietswacheRouten(app, asyncRoute, { melde } = {}) {
  app.get("/api/gebietswache", (req, res) => res.json(zustand()));
  app.post("/api/gebietswache/gebiet", (req, res) => {
    try { res.json({ ok: true, gebiet: gebietAnlegen(req.body || {}), zustand: zustand() }); }
    catch (err) { res.status(400).json({ error: err.message }); }
  });
  app.post("/api/gebietswache/gebiet/:id", (req, res) => {
    const w = gebietAendern(String(req.params.id), req.body || {});
    if (!w) return res.status(404).json({ error: "Gebiet nicht gefunden" });
    res.json({ ok: true, gebiet: w, zustand: zustand() });
  });
  app.delete("/api/gebietswache/gebiet/:id", (req, res) => res.json({ ok: gebietLoeschen(String(req.params.id)), zustand: zustand() }));
  app.post("/api/gebietswache/zustand", (req, res) => res.json(zustandUebernehmen(req.body || {})));
  app.post("/api/gebietswache/pruefen", asyncRoute(async (req, res) => { const r = await pruefen({ melde }); res.json({ ...r, zustand: zustand() }); }));
}
