// v13.9.0 (Teil 5) Ideen-Tresor: Licht folgt der Sonne. Hue-Lampen, die an sind, passen Farbe und Helligkeit dem
// Sonnenstand an (morgens kühl und hell, abends warm und gedimmt). Zum Sonnenuntergang gehen sie auf Wunsch an.
// Sonnenstand wird ausgerechnet (NOAA-Formel), dafür braucht es kein Internet.
import * as store from "./store.js";
import { meinOrt } from "./ideen-hilfe.js";

const DATEI = "sonnenlicht";
const lade = () => store.load(DATEI, { an: false, abendsAn: true, gemeldet: "" });
const rad = Math.PI / 180;

/** Sonnenhöhe in Grad für Ort und Zeit. */
export function sonnenhoehe(lat, lon, d = new Date()) {
  const jd = d.getTime() / 864e5 + 2440587.5, n = jd - 2451545;
  const L = (280.46 + 0.9856474 * n) % 360, g = ((357.528 + 0.9856003 * n) % 360) * rad;
  const lambda = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad, eps = (23.439 - 4e-7 * n) * rad;
  const dekl = Math.asin(Math.sin(eps) * Math.sin(lambda));
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda));
  const gmst = (18.697374558 + 24.06570982441908 * n) % 24;
  const ha = ((gmst * 15 + lon) * rad - ra);
  return Math.asin(Math.sin(lat * rad) * Math.sin(dekl) + Math.cos(lat * rad) * Math.cos(dekl) * Math.cos(ha)) / rad;
}
/** Sonnenauf- und -untergang (Höhe −0,833°) durch Suchen im 5-Minuten-Raster. */
export function sonnenzeiten(lat, lon, tag = new Date()) {
  const start = new Date(tag); start.setHours(0, 0, 0, 0);
  let auf = null, unter = null, vorher = sonnenhoehe(lat, lon, start);
  for (let m = 5; m <= 1440; m += 5) {
    const t = new Date(start.getTime() + m * 60_000), h = sonnenhoehe(lat, lon, t);
    if (vorher < -0.833 && h >= -0.833 && !auf) auf = t;
    if (vorher >= -0.833 && h < -0.833 && auf && !unter) unter = t;
    vorher = h;
  }
  return { auf, unter };
}
/** Lichtzustand aus der Sonnenhöhe: Farbtemperatur in Mired (153 = 6500 K kühl, 454 = 2200 K warm) und Helligkeit 1–254. */
export function lichtFuer(hoehe) {
  const x = Math.max(0, Math.min(1, (hoehe + 6) / 36)); // −6° (Dämmerung) … 30°
  return { ct: Math.round(454 - x * (454 - 200)), bri: Math.round(110 + x * 144) };
}
async function hue() { return import("./hue.js"); }
export async function anpassen(jetzt = new Date()) {
  const d = lade();
  if (!d.an) return { ok: true, text: "aus" };
  const H = await hue();
  if (!H.hueBereit()) return { ok: true, text: "Hue nicht verbunden" };
  const o = await meinOrt();
  const h = sonnenhoehe(o.lat, o.lon, jetzt);
  const st = lichtFuer(h);
  const { unter } = sonnenzeiten(o.lat, o.lon, jetzt);
  const tagKey = jetzt.toISOString().slice(0, 10);
  let an = false;
  if (d.abendsAn && unter && jetzt >= unter && jetzt - unter < 30 * 60_000 && d.gemeldet !== tagKey) { an = true; d.gemeldet = tagKey; store.save(DATEI, d); }
  const r = await H.licht("alle", { ...st, transitiontime: 600, ...(an ? { on: true } : {}) }, (n) => n);
  return { ok: r.ok !== false, text: `${an ? "Sonnenuntergang: Licht an, " : ""}${Math.round(1e6 / st.ct)} K, Helligkeit ${Math.round((st.bri / 254) * 100)} %` };
}
export async function quickCommand(t) {
  if (!/\b(licht|lampen?|beleuchtung)\b.*\b(nach der sonne|sonnenstand|tageslicht|wie die sonne|der sonne folgen)\b|\b(sonnenlicht|tageslicht)[- ]?modus\b/.test(t)) return null; // Sonnenzeiten selbst beantwortet offline-extra.js
  const d = lade();
  const H = await hue();
  if (/\b(aus|stopp|beenden|nicht mehr)\b/.test(t)) { d.an = false; store.save(DATEI, d); return { answer: "Licht nach der Sonne ist aus. Die Lampen bleiben, wie sie gerade sind.", actions: [] }; }
  if (!H.hueBereit()) return { answer: "Dafür brauche ich Philips Hue. Verbinde Hue im Fenster Verbindungen, dann folgt das Licht der Sonne.", actions: [] };
  d.an = true; store.save(DATEI, d);
  const r = await anpassen().catch((e) => ({ text: e.message }));
  return { answer: `Licht folgt jetzt der Sonne: morgens kühl und hell, abends warm und gedimmt, zum Sonnenuntergang geht es an. Gerade: ${r.text}.`, actions: [] };
}
