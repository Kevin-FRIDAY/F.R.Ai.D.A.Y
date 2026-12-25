// v10.5.0 Ort aus Google Maps & Co. übernehmen.
// Kevin markiert in Google Maps (normaler Browser-Tab) eine Stelle, z. B. den Retsee in Hönow, und sagt
// „Friday, bau mir da eine Brücke“. Friday nimmt dann genau diese Stelle:
//   1. Koordinaten oder ein Karten-Link direkt im Satz („… bei 52.554284, 13.629089“)
//   2. offener Karten-Tab am Mac (Google Maps, Apple Karten, OpenStreetMap) – über den Mac-Agenten
//   3. ein Karten-Link oder Koordinaten in der Zwischenablage (z. B. aus „Teilen → Link kopieren“)
import * as agentHub from "./agent-hub.js";
import { aktiv as gaesteAktiv } from "./gaeste.js";

let hub = agentHub;
let holen = (...a) => fetch(...a);
export function _setzeHub(h) { hub = h || agentHub; }
export function _setzeFetch(f) { holen = f || ((...a) => fetch(...a)); }

const zahl = (s) => Number(String(s).replace(",", "."));
const gueltig = (lat, lon) => Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0);
const KURZ = /^https?:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps)\//i;
const KARTE = /^https?:\/\/((www\.|maps\.)?google\.[a-z.]+\/maps|maps\.google\.|maps\.apple\.com|(www\.)?openstreetmap\.org)/i;

/** Koordinaten aus einer Karten-Adresse. genau = markierter Ort (Pin), sonst nur Kartenmitte. */
export function ortAusLink(url) {
  const u = String(url || "").trim();
  if (!KARTE.test(u)) return null;
  let d = u;
  try { d = decodeURIComponent(u); } catch { /* roh */ }
  const name = (d.match(/\/maps\/place\/([^/@]+)/) || [])[1]?.replace(/\+/g, " ").trim() || "";
  // Google: !3d<lat>!4d<lon> = der markierte Ort (letzter Treffer gewinnt)
  const pins = [...d.matchAll(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/g)];
  if (pins.length) { const [, a, b] = pins[pins.length - 1]; if (gueltig(+a, +b)) return { lat: +a, lon: +b, genau: true, name: /^[-\d.,°'" NSEOW]+$/.test(name) ? "" : name, quelle: "Google Maps" }; }
  // v11.9.1: Klick auf eine freie Stelle → /maps/place/52°33'15.4"N 13°37'44.7"E/… (Grad, Minuten, Sekunden)
  if (/°/.test(name)) { const o = ortAusText(name); if (o) return { lat: o.lat, lon: o.lon, genau: true, name: "", quelle: "Google Maps" }; }
  // Google: /maps/search/52.55,+13.62 oder /maps/place/52.55,13.62 oder ?q=52.55,13.62 / query= / ll=
  const direkt = d.match(/\/maps\/(?:search|place|dir\/[^/]*)\/(-?\d{1,2}\.\d+),\s*\+?(-?\d{1,3}\.\d+)/) || d.match(/[?&](?:q|query|ll|center|daddr)=(-?\d{1,2}\.\d+),\s*\+?(-?\d{1,3}\.\d+)/);
  if (direkt && gueltig(+direkt[1], +direkt[2])) return { lat: +direkt[1], lon: +direkt[2], genau: true, name: "", quelle: /apple/.test(d) ? "Apple Karten" : "Google Maps" };
  // OpenStreetMap: mlat/mlon = Marker, #map=zoom/lat/lon = Mitte
  const osmPin = d.match(/[?&]mlat=(-?\d+(?:\.\d+)?)&mlon=(-?\d+(?:\.\d+)?)/);
  if (osmPin && gueltig(+osmPin[1], +osmPin[2])) return { lat: +osmPin[1], lon: +osmPin[2], genau: true, name: "", quelle: "OpenStreetMap" };
  const osm = d.match(/#map=\d+(?:\.\d+)?\/(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)/);
  if (osm && gueltig(+osm[1], +osm[2])) return { lat: +osm[1], lon: +osm[2], genau: false, name: "", quelle: "OpenStreetMap" };
  // Google: @lat,lon,zoom = Kartenmitte
  const at = d.match(/@(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?),/);
  if (at && gueltig(+at[1], +at[2])) return { lat: +at[1], lon: +at[2], genau: Boolean(name), name, quelle: "Google Maps" };
  return null;
}

/** Koordinaten im Text: „52.554284, 13.629089“, „52,554284 13,629089“ oder 52°33'15.4"N 13°37'44.7"E */
export function ortAusText(text) {
  const t = String(text || "");
  const link = t.match(/https?:\/\/\S+/);
  if (link) { const o = ortAusLink(link[0].replace(/[),.;]+$/, "")); if (o) return o; }
  const dms = t.match(/(\d{1,2})°\s*(\d{1,2})['′]\s*(\d{1,2}(?:[.,]\d+)?)["″]?\s*([NS])[\s,]+(\d{1,3})°\s*(\d{1,2})['′]\s*(\d{1,2}(?:[.,]\d+)?)["″]?\s*([EOW])/i);
  if (dms) {
    const g = (a, b, c) => +a + +b / 60 + zahl(c) / 3600;
    const lat = g(dms[1], dms[2], dms[3]) * (/s/i.test(dms[4]) ? -1 : 1), lon = g(dms[5], dms[6], dms[7]) * (/w/i.test(dms[8]) ? -1 : 1);
    if (gueltig(lat, lon)) return { lat, lon, genau: true, name: "", quelle: "Koordinaten" };
  }
  const m = t.match(/(-?\d{1,2}[.,]\d{3,})\s*[,;/ ]\s*(-?\d{1,3}[.,]\d{3,})/);
  if (m) { const lat = zahl(m[1]), lon = zahl(m[2]); if (gueltig(lat, lon)) return { lat, lon, genau: true, name: "", quelle: "Koordinaten" }; }
  return null;
}

async function kurzLinkAufloesen(url) {
  let u = url;
  for (let i = 0; i < 4 && KURZ.test(u); i++) {
    try {
      const r = await holen(u, { redirect: "manual", signal: AbortSignal.timeout(6000) });
      const ziel = r.headers?.get?.("location");
      if (!ziel) break;
      u = new URL(ziel, u).toString();
    } catch { break; }
  }
  return u;
}

async function ausAdresse(url) {
  const u = KURZ.test(url) ? await kurzLinkAufloesen(url) : url;
  return ortAusLink(u);
}

/** Stelle aus einem offenen Karten-Tab am Mac oder aus der Zwischenablage. */
export const macOnline = () => { try { return Boolean(hub.isAgentOnline()); } catch { return false; } };

/** v11.8.0: Nach dem Lesen des Google-Maps-Tabs zurück zum Friday-Tab (Kevin musste selbst wechseln). */
export async function fridayNachVorne() {
  if (!hub.isAgentOnline()) return false;
  try { const r = await hub.sendToAgent("friday_vorne", { value: "{}" }, 6000); return Boolean(r?.ok); } catch { return false; }
}

// v13.3.0: Liegt vorne ein Browser, in den Friday nicht hineinschauen kann (Firefox …), und zeigt er eine Karte,
// merkt sich Friday den Namen – geobau sagt dann, woran es liegt, statt einen alten Safari-Tab zu nehmen.
let unlesbar = "";
export const unlesbarerBrowser = () => unlesbar;
const KARTEN_TITEL = /google maps|karten|maps|openstreetmap/i;

export async function ortVomMac({ nurGenau = false } = {}) {
  unlesbar = "";
  if (!hub.isAgentOnline() || gaesteAktiv()) return null; // Gäste-Modus: keine Tabs/Zwischenablage lesen
  let ausschnitt = null; // Tab ohne Pin – erst nehmen, wenn auch die Zwischenablage nichts Genaues hat
  try {
    const r = await hub.sendToAgent("karten_tabs", { value: "{}" }, 8000);
    let tabs = Array.isArray(r?.tabs) ? r.tabs : [];
    if (r?.erster && !tabs.some((x) => x.browser === r.erster) && KARTEN_TITEL.test(String(r.ersterTitel || ""))) { unlesbar = String(r.erster); tabs = []; }
    // vorne liegende Tabs zuerst (im vordersten Browser zuerst), dann der zuletzt geöffnete (letzter in der Liste)
    const vorn = (x) => (r?.erster && x.browser === r.erster ? 0 : 1);
    const reihe = [...tabs.filter((x) => x.vorne).sort((a, b) => vorn(a) - vorn(b)), ...tabs.filter((x) => !x.vorne).reverse()];
    // v11.9.3: Ein Tab mit echtem Pin schlägt jeden Tab, der nur einen Kartenausschnitt zeigt (auch einen alten Tab weiter vorne).
    const treffer = [];
    for (const tab of reihe) {
      const o = await ausAdresse(tab.url);
      if (o) treffer.push({ ...o, name: o.name || String(tab.titel || "").replace(/\s*[–-]\s*Google Maps$/i, "").replace(/^Google Maps$/i, "").trim(), quelle: `${o.quelle} (${tab.browser})` });
    }
    const best = treffer.find((o) => o.genau);
    if (best) return best;
    if (!nurGenau) ausschnitt = treffer[0] || null;
  } catch { /* weiter */ }
  try {
    const r = await hub.sendToAgent("zwischenablage", { value: JSON.stringify({ aktion: "lesen" }) }, 5000);
    const t = String(r?.text || "").trim().slice(0, 2000);
    if (t) {
      const link = t.match(/https?:\/\/\S+/);
      const o = link ? await ausAdresse(link[0]) : ortAusText(t);
      // Rechtsklick → Koordinaten anklicken kopiert sie: das ist genauer als ein Tab ohne Pin.
      if (o && (o.genau || (!nurGenau && !ausschnitt))) return { ...o, quelle: `${o.quelle} (Zwischenablage)` };
    }
  } catch { /* nichts */ }
  return ausschnitt;
}
