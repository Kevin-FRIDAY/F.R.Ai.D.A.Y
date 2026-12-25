// v13.5.0: Gemeinsame Helfer für die Ideen aus dem Ideen-Tresor (Regenradar, Müll, Öffnungszeiten …).
// Netz-Abrufe laufen über holeJson(), damit Tests ohne Internet einen Ersatz einsetzen können (setzeFetch).
import { config } from "./config.js";

let abruf = null;
export function setzeFetch(fn) { abruf = fn; }
export async function holeJson(url, { ms = 12000, text = false, headers = {}, ...opt } = {}) {
  if (abruf) return abruf(url, { text, headers, ...opt });
  const r = await fetch(url, { ...opt, headers: { "user-agent": "Friday-Assistent/1.0", ...headers }, signal: AbortSignal.timeout(ms) });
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

// ---------- Datum aus einem Satz (für Zeitkapsel, Ausweise, Verträge …) ----------
const MONATE = { januar: 1, jan: 1, jänner: 1, februar: 2, feb: 2, märz: 3, maerz: 3, mär: 3, april: 4, apr: 4, mai: 5, juni: 6, jun: 6, juli: 7, jul: 7, august: 8, aug: 8, september: 9, sep: 9, sept: 9, oktober: 10, okt: 10, november: 11, nov: 11, dezember: 12, dez: 12 };
const ZAHLW = { einem: 1, einen: 1, ein: 1, eins: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, fuenf: 5, sechs: 6, zehn: 10 };
const key = (y, m, d) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const gueltig = (y, m, d) => { const x = new Date(Date.UTC(y, m - 1, d)); return x.getUTCFullYear() === y && x.getUTCMonth() === m - 1 && x.getUTCDate() === d; };
/** → { tag: "JJJJ-MM-TT", match } oder null. zukunft=true: ohne Jahr und schon vorbei → nächstes Jahr. */
export function datumAus(text, { jetzt = new Date(), zukunft = true } = {}) {
  const t = String(text || "").toLowerCase();
  const heute = { y: jetzt.getFullYear(), m: jetzt.getMonth() + 1, d: jetzt.getDate() };
  const fertig = (y, m, d, match, ohneJahr) => {
    if (y < 100) y += 2000;
    if (!gueltig(y, m, d)) return null;
    if (ohneJahr && zukunft && key(y, m, d) <= key(heute.y, heute.m, heute.d)) y++;
    return { tag: key(y, m, d), match };
  };
  let m = t.match(/\b(\d{1,2})\.\s?(\d{1,2})\.(?:\s?(\d{2,4}))?/);
  if (m) return fertig(m[3] ? Number(m[3]) : heute.y, Number(m[2]), Number(m[1]), m[0], !m[3]);
  m = t.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (m) return fertig(Number(m[1]), Number(m[2]), Number(m[3]), m[0], false);
  m = t.match(/\b(\d{1,2})\.?\s+(januar|jänner|jan|februar|feb|märz|maerz|mär|april|apr|mai|juni|jun|juli|jul|august|aug|september|sept|sep|oktober|okt|november|nov|dezember|dez)\b\.?(?:\s+(\d{4}))?/);
  if (m) return fertig(m[3] ? Number(m[3]) : heute.y, MONATE[m[2]], Number(m[1]), m[0], !m[3]);
  m = t.match(/\b(januar|februar|märz|maerz|april|mai|juni|juli|august|september|oktober|november|dezember)\s+(\d{4})\b/);
  if (m) return fertig(Number(m[2]), MONATE[m[1]], 1, m[0], false);
  m = t.match(/\bin (\d+|einem|einen|ein|zwei|drei|vier|fünf|fuenf|sechs|zehn) (jahr|jahren|monat|monaten|woche|wochen|tag|tagen)\b/);
  if (m) {
    const n = /^\d+$/.test(m[1]) ? Number(m[1]) : ZAHLW[m[1]];
    const d = new Date(jetzt);
    if (/^jahr/.test(m[2])) d.setFullYear(d.getFullYear() + n);
    else if (/^monat/.test(m[2])) d.setMonth(d.getMonth() + n);
    else if (/^woche/.test(m[2])) d.setDate(d.getDate() + 7 * n);
    else d.setDate(d.getDate() + n);
    return { tag: key(d.getFullYear(), d.getMonth() + 1, d.getDate()), match: m[0] };
  }
  return null;
}
export const heuteKey = (jetzt = new Date()) => key(jetzt.getFullYear(), jetzt.getMonth() + 1, jetzt.getDate());
export const tageZwischen = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);
export const datumSchoen = (k) => new Date(`${k}T12:00:00Z`).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
export const listeText = (a) => (a.length > 1 ? `${a.slice(0, -1).join(", ")} und ${a.at(-1)}` : a[0] || "");
