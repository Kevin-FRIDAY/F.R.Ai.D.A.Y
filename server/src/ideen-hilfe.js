// v13.5.0: Gemeinsame Helfer für die Ideen aus dem Ideen-Tresor (Regenradar, Müll, Öffnungszeiten …).
// Netz-Abrufe laufen über holeJson(), damit Tests ohne Internet einen Ersatz einsetzen können (setzeFetch).
import { config } from "./config.js";

let abruf = null;
export function setzeFetch(fn) { abruf = fn; }
export async function holeJson(url, { ms = 12000, text = false, ...opt } = {}) {
  if (abruf) return abruf(url, { text, ...opt });
  const r = await fetch(url, { headers: { "user-agent": "Friday-Assistent/1.0", ...(opt.headers || {}) }, signal: AbortSignal.timeout(ms), ...opt });
  if (!r.ok) throw new Error(`Dienst antwortet mit ${r.status}`);
  return text ? r.text() : r.json();
}

/** Wo ist „hier“? Erst Zuhause aus dem Routen-Fenster, sonst die Stadt aus dem Profil. Tests: setzeOrt(). */
let festOrt = null;
export function setzeOrt(o) { festOrt = o; }
export async function meinOrt() {
  if (festOrt) return festOrt;
  try {
    const R = await import("./routen.js");
    const h = await R.heimOrt();
    if (h?.lat) return { lat: h.lat, lon: h.lon, name: h.name || h.label || "Zuhause" };
  } catch { /* weiter mit Stadt */ }
  const stadt = config.city || "Berlin";
  const g = await holeJson(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=de&name=${encodeURIComponent(stadt)}`);
  const p = g?.results?.[0];
  if (!p) throw new Error(`Ich finde „${stadt}“ nicht auf der Karte.`);
  return { lat: p.latitude, lon: p.longitude, name: p.name };
}

export const name = () => config.userName || "Boss";
export const minutenText = (m) => (m <= 1 ? "einer Minute" : m < 60 ? `${Math.round(m)} Minuten` : m < 90 ? "einer Stunde" : `${Math.round(m / 60)} Stunden`);
export const uhr = (d) => d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: config.timezone || "Europe/Berlin" });
export function km(m) { return m < 1000 ? `${Math.round(m / 10) * 10} Meter` : `${(m / 1000).toFixed(1).replace(".", ",")} Kilometer`; }
export function abstand(a, b) {
  const R = 6371000, r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
