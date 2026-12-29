// F.R.Ai.D.A.Y Anlagen-Planer – gemeinsamer Kern (Solarpark, Ladepark, Batteriespeicher; Muster: Windpark-Planer).
// Alles, was mehrere Planer brauchen: Ort aus dem Satz, Geometrie in Metern, Höhen aus den freien Terrarium-Kacheln
// (eigener PNG-Leser, kein Zusatzpaket), Sonnenstand, Wind-/Schneelast nach Eurocode, Annuität und Strompreis.
// Alle Abrufe laufen über dossier/netz.js (User-Agent, Zwischenspeicher, Ersatz-Server für Overpass).
import zlib from "node:zlib";
import { hole, overpass } from "../dossier/netz.js";
import { normalize } from "../offline.js";

export { hole, overpass };
export const RAD = Math.PI / 180;
export const de = (n, d = 0) => Number(n).toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d });
export const norm = (t) => normalize(t).toLowerCase().replace(/-/g, " ").replace(/\s+/g, " ").trim();
export const klemm = (x, a, b) => Math.max(a, Math.min(b, x));
/** Pseudo-Zufall: gleiche Eingabe → gleiche Zahlen (Pläne sind wiederholbar). */
export function zufall(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
export const saat = (txt) => String(txt).split("").reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7);

// ---------------------------------------------------------------- Geometrie
/** Lokale Ebene um (lat0, lon0) in Metern: x nach Osten, y nach Norden. */
export function lokal(lat0, lon0) {
  const mx = 111320 * Math.cos(lat0 * RAD), my = 110574;
  return { lat0, lon0, hin: ([la, lo]) => [(lo - lon0) * mx, (la - lat0) * my], zurueck: ([x, y]) => [lat0 + y / my, lon0 + x / mx] };
}
export function abstandM(a, b) {
  const dy = (a[0] - b[0]) * 110574, dx = (a[1] - b[1]) * 111320 * Math.cos(((a[0] + b[0]) / 2) * RAD);
  return Math.hypot(dx, dy);
}
export function innen([x, y], P) {
  let a = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [xi, yi] = P[i], [xj, yj] = P[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) a = !a;
  }
  return a;
}
export function flaecheM2(P) { let a = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) a += (P[j][0] + P[i][0]) * (P[j][1] - P[i][1]); return Math.abs(a / 2); }
/** Abstand Punkt–Linienzug (Meter, lokale Ebene). */
export function linienAbstand([x, y], L) {
  let m = Infinity;
  for (let i = 1; i < L.length; i++) {
    const [ax, ay] = L[i - 1], [bx, by] = L[i], dx = bx - ax, dy = by - ay;
    const t = klemm(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    m = Math.min(m, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  }
  return m;
}
/** Konvexe Hülle (Andrew) für [x, y]-Punkte. */
export function huelle(pkt) {
  const p = [...pkt].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const kreuz = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const u = [], l = [];
  for (const q of p) { while (l.length >= 2 && kreuz(l[l.length - 2], l[l.length - 1], q) <= 0) l.pop(); l.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (u.length >= 2 && kreuz(u[u.length - 2], u[u.length - 1], q) <= 0) u.pop(); u.push(q); }
  return l.slice(0, -1).concat(u.slice(0, -1));
}
/** Kürzestes Leitungsnetz (Prim) über Punkte; Index 0 ist die Wurzel (z. B. Trafo). */
export function kabelnetz(pkt) {
  const n = pkt.length, drin = new Array(n).fill(false), d = new Array(n).fill(Infinity), von = new Array(n).fill(-1);
  d[0] = 0; let laenge = 0; const kanten = [];
  for (let r = 0; r < n; r++) {
    let m = -1; for (let i = 0; i < n; i++) if (!drin[i] && (m < 0 || d[i] < d[m])) m = i;
    drin[m] = true; if (von[m] >= 0) { laenge += d[m]; kanten.push([von[m], m]); }
    for (let i = 0; i < n; i++) if (!drin[i]) { const x = Math.hypot(pkt[i][0] - pkt[m][0], pkt[i][1] - pkt[m][1]); if (x < d[i]) { d[i] = x; von[i] = m; } }
  }
  return { laenge, kanten };
}
/** OSM-Element (out geom / out center) → Mittelpunkt [lat, lon]. */
export function mitteVon(e) {
  if (Number.isFinite(e.lat)) return [e.lat, e.lon];
  if (e.center) return [e.center.lat, e.center.lon];
  const g = e.geometry || (e.members || []).flatMap((m) => m.geometry || []);
  if (!g.length) return null;
  return [g.reduce((s, q) => s + q.lat, 0) / g.length, g.reduce((s, q) => s + q.lon, 0) / g.length];
}
/** OSM-Element → Ringe als [[lat, lon], …] (Wege und äußere Ringe von Relationen). */
export function ringeVon(e) {
  if (e.geometry) return [e.geometry.map((q) => [q.lat, q.lon])];
  if (!e.members) return [];
  // Äußere Wege einer Relation zu geschlossenen Ringen zusammensetzen (Enden aneinanderhängen)
  const teile = e.members.filter((m) => m.geometry?.length > 1 && m.role !== "inner").map((m) => m.geometry.map((q) => [q.lat, q.lon]));
  const gleich = (a, b) => Math.abs(a[0] - b[0]) < 1e-7 && Math.abs(a[1] - b[1]) < 1e-7;
  const ringe = [];
  while (teile.length) {
    let ring = teile.shift();
    for (let runde = 0; runde < 500 && !gleich(ring[0], ring[ring.length - 1]); runde++) {
      const ende = ring[ring.length - 1];
      const i = teile.findIndex((t) => gleich(t[0], ende) || gleich(t[t.length - 1], ende));
      if (i < 0) break;
      const t = teile.splice(i, 1)[0];
      ring = ring.concat((gleich(t[0], ende) ? t : t.reverse()).slice(1));
    }
    if (ring.length > 3) ringe.push(ring);
  }
  return ringe;
}

// ---------------------------------------------------------------- Höhen (AWS Terrain Tiles, Terrarium-PNG)
export function pngLesen(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error("kein PNG");
  let o = 8, w = 0, h = 0, typ = 0, tiefe = 8; const idat = [];
  while (o < buf.length) {
    const len = buf.readUInt32BE(o), art = buf.toString("ascii", o + 4, o + 8), d = buf.subarray(o + 8, o + 8 + len);
    if (art === "IHDR") { w = d.readUInt32BE(0); h = d.readUInt32BE(4); tiefe = d[8]; typ = d[9]; }
    else if (art === "IDAT") idat.push(d);
    else if (art === "IEND") break;
    o += 12 + len;
  }
  if (tiefe !== 8 || (typ !== 2 && typ !== 6)) throw new Error("PNG-Format");
  const bpp = typ === 6 ? 4 : 3, roh = zlib.inflateSync(Buffer.concat(idat)), zeile = w * bpp, px = Buffer.alloc(h * zeile);
  for (let y = 0; y < h; y++) {
    const f = roh[y * (zeile + 1)], q = y * (zeile + 1) + 1, z = y * zeile;
    for (let x = 0; x < zeile; x++) {
      const a = x >= bpp ? px[z + x - bpp] : 0, b = y ? px[z - zeile + x] : 0, c = x >= bpp && y ? px[z - zeile + x - bpp] : 0;
      let v = roh[q + x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      px[z + x] = v & 255;
    }
  }
  return { w, h, bpp, px };
}
const kacheln = new Map();
async function kachel(z, x, y) {
  const key = `${z}/${x}/${y}`;
  if (kacheln.has(key)) return kacheln.get(key);
  const p = hole(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${key}.png`, { art: "bytes", timeout: 8000, maxAlterMs: 30 * 864e5 }).then((r) => pngLesen(r.daten));
  kacheln.set(key, p);
  p.catch(() => kacheln.delete(key));
  if (kacheln.size > 96) kacheln.delete(kacheln.keys().next().value);
  return p;
}
/** Geländehöhe in Metern (unter 0 = Meer). z 12 ≈ 30 m Raster in Mitteleuropa. */
export async function hoehe(lat, lon, z = 12) {
  const n = 2 ** z, xf = ((lon + 180) / 360) * n, yf = ((1 - Math.log(Math.tan(lat * RAD) + 1 / Math.cos(lat * RAD)) / Math.PI) / 2) * n;
  const k = await kachel(z, Math.floor(xf), Math.floor(yf));
  const px = Math.min(k.w - 1, Math.floor((xf % 1) * k.w)), py = Math.min(k.h - 1, Math.floor((yf % 1) * k.h)), i = (py * k.w + px) * k.bpp;
  return k.px[i] * 256 + k.px[i + 1] + k.px[i + 2] / 256 - 32768;
}
/** Neigung (°) und Hangrichtung (° ab Nord, 180 = Süden) an einer Stelle aus vier Nachbarpunkten. */
export async function hang(lat, lon, d = 45) {
  const L = lokal(lat, lon);
  const [n, s, o, w] = await Promise.all([[0, d], [0, -d], [d, 0], [-d, 0]].map((q) => hoehe(...L.zurueck(q))));
  const gx = (o - w) / (2 * d), gy = (n - s) / (2 * d);
  const neigung = Math.atan(Math.hypot(gx, gy)) / RAD;
  const richtung = ((Math.atan2(-gx, -gy) / RAD) + 360) % 360; // Richtung, in die der Hang abfällt
  return { neigung, richtung, hoehe: (n + s + o + w) / 4 };
}

// ---------------------------------------------------------------- Ort aus dem Satz
const BUNDESLAENDER = {
  brandenburg: [52.45, 13.4], bayern: [48.95, 11.4], "baden württemberg": [48.6, 9.0], sachsen: [51.05, 13.35], "sachsen anhalt": [51.95, 11.7],
  thüringen: [50.9, 11.0], thueringen: [50.9, 11.0], hessen: [50.6, 9.0], niedersachsen: [52.75, 9.3], "nordrhein westfalen": [51.45, 7.6], nrw: [51.45, 7.6],
  "rheinland pfalz": [49.9, 7.4], saarland: [49.4, 6.95], "schleswig holstein": [54.2, 9.8], "mecklenburg vorpommern": [53.75, 12.6], mecklenburg: [53.75, 12.6],
  berlin: [52.52, 13.405], hamburg: [53.55, 10.0], bremen: [53.08, 8.8],
};
const PRAEP = new Set(["in", "bei", "um", "nahe", "nähe", "naehe", "neben", "nördlich", "südlich", "östlich", "westlich"]);
const STOP = new Set("bitte mal jetzt doch ein einen eine einer den die das der dem mir uns friday solarpark solarparks solar photovoltaik pv park parks ladepark ladeparks ladestation ladestationen ladesäule ladesäulen ladesaeule ladesaeulen schnellladepark batteriespeicher stromspeicher großspeicher grossspeicher speicher bau baue bauen plane planen plan errichte stell stelle mach mache zeig zeige wo auf für fuer e auto autos elektroauto elektroautos mit und von vom zum zur megawatt mw groß großen kleinen neuen".split(" "));
function ortWorte(t) {
  const w = t.split(" ");
  for (let i = w.length - 2; i >= 0; i--) {
    if (!PRAEP.has(w[i])) continue;
    const name = [];
    for (let k = i + 1; k < w.length && name.length < 4; k++) { if (STOP.has(w[k]) || /^\d/.test(w[k])) break; name.push(w[k]); }
    while (name.length && ["am", "an", "der", "im"].includes(name[name.length - 1])) name.pop();
    if (name.length && name.join(" ").length >= 3) return name.join(" ");
  }
  return "";
}

/**
 * Wo soll gebaut werden? → { name, lat, lon, quelle, deutschland }
 * Reihenfolge: Ort im Satz → „hier“ (Kartenmitte/zuletzt angetippt) → Kevins Zuhause → Ersatz.
 */
export async function ortAusSatz(text, { karte = null, tipp = null, heim = null, finden = null, ersatz = { name: "Deutschland", lat: 51.2, lon: 10.4 } } = {}) {
  const t = norm(text);
  if (/(?:^|\s)(hier|hierhin|da|dort|an dieser stelle|an der stelle)(?:\s|$)/.test(t)) {
    const k = karte && Number.isFinite(+karte.lat) ? karte : tipp;
    if (k && Number.isFinite(+k.lat)) {
      let name = k.name || "";
      if (!name) {
        try { // Ortsname zur Kartenmitte (Photon, OpenStreetMap)
          const r = await hole(`https://photon.komoot.io/reverse?lat=${(+k.lat).toFixed(5)}&lon=${(+k.lon).toFixed(5)}&lang=de&limit=1`, { timeout: 6000, maxAlterMs: 7 * 864e5 });
          const p = r.daten?.features?.[0]?.properties || {};
          name = p.city || p.town || p.village || p.district || p.name || "";
        } catch { /* ohne Namen */ }
      }
      return { name: name || "die Stelle auf der Karte", lat: +k.lat, lon: +k.lon, quelle: "karte" };
    }
  }
  // „in Deutschland“ → Planer sucht selbst die beste Gegend
  if (/\b(in|für|fuer) deutschland\b/.test(t) || /\bdeutschland(weit)?\b/.test(t)) return { ...ersatz, quelle: "deutschland", deutschland: true };
  for (const [name, [lat, lon]] of Object.entries(BUNDESLAENDER)) {
    if (new RegExp(`\\b(in|im|bei|für|fuer) ${name}\\b`).test(t) && !["berlin", "hamburg", "bremen"].includes(name)) {
      return { name: name.replace(/\b\w/g, (c) => c.toUpperCase()), lat, lon, quelle: "land", land: true };
    }
  }
  const roh = ortWorte(t);
  if (roh && roh.length >= 3 && finden) {
    try {
      const o = await finden(roh);
      if (o && Number.isFinite(+o.lat)) return { name: o.name || roh, lat: +o.lat, lon: +o.lon, quelle: "satz" };
    } catch { /* Ortssuche aus → unten ehrlich melden */ }
    // Kevin hat einen Ort genannt, der nicht zu finden ist: nicht stillschweigend woanders planen
    const e = new Error(`${roh.replace(/\b\w/g, (c) => c.toUpperCase())} finde ich gerade nicht auf der Karte`);
    e.ortFehlt = true;
    throw e;
  }
  if (heim && Number.isFinite(+heim.lat)) return { name: heim.name || "bei dir", lat: +heim.lat, lon: +heim.lon, quelle: "heim" };
  return { ...ersatz, quelle: "ersatz", deutschland: ersatz.name === "Deutschland" };
}

// ---------------------------------------------------------------- Wetter-Archiv (Open-Meteo, ERA5)
export async function wetterJahr(lat, lon, felder, jahr = 2024) {
  const u = `https://archive-api.open-meteo.com/v1/archive?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&start_date=${jahr}-01-01&end_date=${jahr}-12-31&hourly=${felder.join(",")}&timezone=UTC`;
  const r = await hole(u, { timeout: 15000, maxAlterMs: 90 * 864e5 });
  const h = r.daten?.hourly;
  if (!h || !Array.isArray(h[felder[0]]) || h[felder[0]].length < 8000) throw new Error("Wetterarchiv leer");
  return h;
}

// ---------------------------------------------------------------- Sonne
/** Sonnenstand (NOAA, vereinfacht): Höhe und Azimut (° ab Nord) für UTC-Zeitpunkt. */
export function sonnenstand(lat, lon, ms) {
  const d = ms / 864e5 + 2440587.5 - 2451545.0;
  const g = (357.529 + 0.98560028 * d) * RAD, q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * RAD, e = (23.439 - 0.00000036 * d) * RAD;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dek = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = (18.697374558 + 24.06570982441908 * d) % 24;
  const ha = ((gmst * 15 + lon) * RAD - ra);
  const la = lat * RAD;
  const hoehe = Math.asin(Math.sin(la) * Math.sin(dek) + Math.cos(la) * Math.cos(dek) * Math.cos(ha));
  const az = Math.atan2(-Math.sin(ha), Math.tan(dek) * Math.cos(la) - Math.sin(la) * Math.cos(ha));
  return { hoehe: hoehe / RAD, azimut: ((az / RAD) + 360) % 360, dek };
}

// ---------------------------------------------------------------- Lasten (Eurocode, deutscher Anhang)
/** Windzone nach DIN EN 1991-1-4/NA (vereinfacht nach Lage): Basisgeschwindigkeit vb0 in m/s. */
export function windzone(lat, lon) {
  const kueste = (lat > 53.4 && lon < 9.2) || (lat > 53.9 && lon < 14.3);
  const zone = lat > 54.4 || (kueste && lat > 53.4) ? 4 : lat > 53.0 ? 3 : lat > 50.8 || lon < 7.2 ? 2 : 1;
  return { zone, vb0: [0, 22.5, 25, 27.5, 30][zone] };
}
/** Schneelast am Boden sk (kN/m²) nach DIN EN 1991-1-3/NA, Zone 2: 0,25 + 1,91·((A+140)/760)² ≥ 0,85. */
export function schneelast(hoeheM) { return Math.max(0.85, 0.25 + 1.91 * ((Math.max(0, hoeheM) + 140) / 760) ** 2); }

// ---------------------------------------------------------------- Geld
export function annuitaet(zins, jahre) { return (zins * (1 + zins) ** jahre) / ((1 + zins) ** jahre - 1); }
/** Stromgestehungskosten in ct/kWh: (Invest × Annuität + Betrieb) ÷ Jahresertrag (mittlerer Ertrag über die Laufzeit). */
export function strompreisCt({ investMio, betriebMio, mwhJahr, zins = 0.055, jahre = 25, abbau = 0 }) {
  const mittel = abbau ? (1 - (1 - abbau) ** jahre) / (abbau * jahre) : 1;
  return ((investMio * annuitaet(zins, jahre) + betriebMio) * 1e6) / (mwhJahr * mittel * 1000) * 100;
}
export const HAUSHALT_KWH = 3500;
export const CO2_G_KWH = 380; // Strommix Deutschland 2024 (UBA, gerundet)

// ---------------------------------------------------------------- Plan-Speicher und Schritte
const plaene = new Map();
/** v17.5.0: Letzter Plan eines Typs (z. B. "solarpark") – für die Bauanleitung auf Nachfrage. */
export function letzterPlanVon(typ) { let p = null; for (const v of plaene.values()) if (v.typ === typ) p = v; return p; }
export function merkePlan(plan) {
  plan.id = Math.random().toString(36).slice(2, 10);
  plan.erstellt = Date.now();
  plaene.set(plan.id, plan);
  if (plaene.size > 12) plaene.delete(plaene.keys().next().value);
  return plan;
}
export const holePlan = (id) => plaene.get(String(id)) || null;

/**
 * Ansage aus Schritten bauen. Jeder Schritt: { art, satz, karte, ansicht, ebenen }.
 * Das Dashboard schaltet weiter, sobald Friday den Satzanfang spricht (start = erste 24 Zeichen).
 */
export function ansageAus(schritte) {
  return { text: schritte.map((s) => s.satz).join(" "), schritte: schritte.map(({ satz, ...r }) => ({ ...r, start: satz.slice(0, 24) })) };
}
/** Karten-Bausteine (das Dashboard zeichnet sie generisch). */
export const karte = (titel, zahl, { zeilen = [], balken = [], quelle = "", seite = "links", rechnung = [], profil = null, test = null } = {}) =>
  ({ titel, zahl, zeilen, balken, quelle, seite, rechnung, profil, test });
