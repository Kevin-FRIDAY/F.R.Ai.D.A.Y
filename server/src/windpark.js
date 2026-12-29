// F.R.Ai.D.A.Y Windpark-Planer (v12.10.0) – aus Kevins Video: „Friday, bau mir in Deutschland einen Windpark.“
// Ablauf (jeder Schritt wird angesagt und im Dashboard gezeigt, dashboard/windpark.js):
//   1. Wie viele Windräder gibt es schon? (OpenStreetMap über Overpass, live; sonst letzter bekannter Stand)
//   2. Freie Fläche: seit v13.0.0 selbst gesucht (flaechensuche.js: Felder, OSM-Ausschlüsse, Tiefe, Wind, Strompreis);
//      eine genannte Fläche aus dem Flächenentwicklungsplan (BSH, z. B. N-10.1) wird direkt genommen
//   3. Fläche vermessen: Peil-Linien des Vermessungsschiffs (Abstand nach Fächerlot-Breite bei der echten Wassertiefe)
//   4. Bohrungen: Stellen gleichmäßig über die Fläche, Bodenschichten bis 80 m (typischer Aufbau der Deutschen Bucht)
//   5. Aufstellung: fast 12.000 Varianten (Drehung × Abstände × Versatz) durchrechnen, die besten mit Nachlauf-Modell
//      (Jensen/Park) und einem echten Windjahr (Open-Meteo, ERA5 in 100 m) bewerten → beste Aufstellung
//   6. Kosten und Strompreis (Investition je Bauteil, Betrieb, Annuität), Haushalte
// Rechnet ohne Claude. Wassertiefen aus den freien Höhen-/Tiefenkacheln (AWS Terrain Tiles, GEBCO/ETOPO).
import zlib from "node:zlib";
import { freieFlaeche } from "./flaechensuche.js";
import { ANLAGE_LAND, leistung, pruefeGebiet, regionenAusSatz, regionInfo, region as regionVon } from "./windsuche.js";

const UA = { "User-Agent": "F.R.Ai.D.A.Y/1.0 (privater Assistent)" };
let holen = (...a) => fetch(...a);
/** Nur für Tests. */
export function _setzeFetch(f) { holen = f || ((...a) => fetch(...a)); }

const norm = (t) => String(t || "").toLowerCase().replace(/[„“"!?.,:;()]/g, " ").replace(/-/g, " ").replace(/\s+/g, " ").trim();
const RAD = Math.PI / 180;
const de = (n, d = 0) => Number(n).toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d });

// ---------------------------------------------------------------- Flächen in der deutschen Nordsee (AWZ)
// Lage und Leistung nach Flächenentwicklungsplan 2023 (BSH), Umrisse vereinfacht nachgezeichnet.
// stand: frei = noch ohne Zuschlag, vergeben = bezuschlagt/im Bau, betrieb = Windparks in Betrieb
export const FLAECHEN = [
  { id: "N-10.1", mw: 2000, stand: "frei", poly: [[54.925, 5.86], [54.945, 6.25], [54.985, 6.26], [54.99, 6.08], [55.04, 6.065], [55.05, 5.87]] },
  { id: "N-10.2", mw: 2000, stand: "frei", poly: [[54.80, 5.96], [54.82, 6.42], [54.895, 6.43], [54.88, 5.97]] },
  { id: "N-9.4", mw: 1000, stand: "frei", poly: [[54.62, 6.05], [54.63, 6.30], [54.70, 6.30], [54.69, 6.05]] },
  { id: "N-9.1", mw: 2000, stand: "vergeben", poly: [[54.55, 6.50], [54.57, 6.85], [54.66, 6.86], [54.65, 6.52]] },
  { id: "N-9.2", mw: 2000, stand: "vergeben", poly: [[54.68, 6.55], [54.70, 6.95], [54.79, 6.95], [54.78, 6.58]] },
  { id: "N-9.3", mw: 1500, stand: "vergeben", poly: [[54.79, 6.62], [54.80, 6.95], [54.87, 6.95], [54.86, 6.64]] },
  { id: "N-11.1", mw: 2000, stand: "vergeben", poly: [[55.12, 5.55], [55.13, 6.00], [55.22, 6.00], [55.21, 5.56]] },
  { id: "N-12.1", mw: 2000, stand: "vergeben", poly: [[55.25, 5.20], [55.27, 5.62], [55.36, 5.62], [55.35, 5.22]] },
];
// Windparks in Betrieb (Mittelpunkte, öffentlich bekannt)
export const IN_BETRIEB = [
  ["alpha ventus", 54.01, 6.60], ["BARD Offshore 1", 54.36, 5.98], ["Global Tech I", 54.50, 6.36], ["Hohe See", 54.43, 6.33], ["Albatros", 54.47, 6.42],
  ["Veja Mate", 54.32, 5.87], ["Deutsche Bucht", 54.31, 5.80], ["Trianel Borkum", 54.04, 6.47], ["Merkur", 54.04, 6.55], ["Borkum Riffgrund", 53.97, 6.55],
  ["Nordsee One", 53.98, 6.82], ["Gode Wind", 54.05, 7.00], ["Amrumbank West", 54.52, 7.70], ["Meerwind", 54.39, 7.69], ["Nordsee Ost", 54.44, 7.68],
  ["Kaskasi", 54.49, 7.70], ["Butendiek", 55.02, 7.77], ["DanTysk", 55.14, 7.20], ["Sandbank", 55.19, 6.86], ["Riffgat", 53.69, 6.48],
];

// ---------------------------------------------------------------- Anlage (15-MW-Klasse)
export const ANLAGE = { mw: 15, rotor: 236, nabe: 150, blatt: 115.5, ct: 0.78, schnitt: 3, nenn: 10.8, ab: 30 };
const leistungMW = (v, A = ANLAGE) => leistung(v, A);

// ---------------------------------------------------------------- Erkennen
export function erkenne(text) {
  const t = norm(text);
  if (!/\bwind ?parks?\b|\boffshore ?(wind)?park\b|\bwind ?(kraft|energie) ?parks?\b|\bwindfarm\b/.test(t)) return null;
  if (!/\b(bau|baue|bauen|plan|plane|planen|errichte|errichten|stell|stelle|leg|lege|mach|mache|machen|zeig|zeige|wo)\b/.test(t)) return null;
  if (/\b(einzeln\w*|ein windrad|einen windrad|eine windkraftanlage)\b/.test(t) && !/\bpark\b/.test(t)) return null;
  return { ok: true };
}

// ---------------------------------------------------------------- Geometrie (lokal, Meter)
function lokal(poly) {
  const lat0 = poly.reduce((s, p) => s + p[0], 0) / poly.length, lon0 = poly.reduce((s, p) => s + p[1], 0) / poly.length;
  const mx = 111320 * Math.cos(lat0 * RAD), my = 110574;
  const hin = ([la, lo]) => [(lo - lon0) * mx, (la - lat0) * my];
  const zurueck = ([x, y]) => [lat0 + y / my, lon0 + x / mx];
  return { hin, zurueck, lat0, lon0 };
}
function innen([x, y], P) {
  let a = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [xi, yi] = P[i], [xj, yj] = P[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) a = !a;
  }
  return a;
}
function randAbstand([x, y], P) {
  let m = Infinity;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [ax, ay] = P[j], [bx, by] = P[i], dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    m = Math.min(m, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  }
  return m;
}
function flaecheM2(P) { let a = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) a += (P[j][0] + P[i][0]) * (P[j][1] - P[i][1]); return Math.abs(a / 2); }
// Pseudo-Zufall (immer gleiche Ergebnisse für dieselbe Fläche)
function zufall(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// ---------------------------------------------------------------- Wassertiefe aus Terrarium-Kacheln (PNG selbst lesen)
const kachelCache = new Map();
function pngLesen(buf) {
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
  const bpp = typ === 6 ? 4 : 3, roh = zlib.inflateSync(Buffer.concat(idat)), zeile = w * bpp;
  const px = Buffer.alloc(h * zeile);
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
async function kachel(z, x, y) {
  const key = `${z}/${x}/${y}`;
  if (kachelCache.has(key)) return kachelCache.get(key);
  const p = (async () => {
    const r = await holen(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${key}.png`, { headers: UA, signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`Höhendaten ${r.status}`);
    return pngLesen(Buffer.from(await r.arrayBuffer()));
  })();
  kachelCache.set(key, p);
  p.catch(() => kachelCache.delete(key));
  if (kachelCache.size > 64) kachelCache.delete(kachelCache.keys().next().value);
  return p;
}
export async function hoehe(lat, lon, z = 10) {
  const n = 2 ** z, xf = ((lon + 180) / 360) * n, yf = ((1 - Math.log(Math.tan(lat * RAD) + 1 / Math.cos(lat * RAD)) / Math.PI) / 2) * n;
  const k = await kachel(z, Math.floor(xf), Math.floor(yf));
  const px = Math.min(k.w - 1, Math.floor((xf % 1) * k.w)), py = Math.min(k.h - 1, Math.floor((yf % 1) * k.h)), i = (py * k.w + px) * k.bpp;
  return k.px[i] * 256 + k.px[i + 1] + k.px[i + 2] / 256 - 32768;
}

// ---------------------------------------------------------------- Bestand (Windräder in Deutschland)
const BESTAND_STAND = { an_land: 28800, auf_see: 1650, quelle: "Stand Ende 2025 (Bundesnetzagentur/Deutsche WindGuard)" };
let bestandCache = null;
async function bestand() {
  if (bestandCache && Date.now() - bestandCache.t < 864e5) return bestandCache.d;
  try {
    const q = `[out:json][timeout:40];area["ISO3166-1"="DE"][admin_level=2]->.a;node["generator:source"="wind"](area.a);out count;`;
    const r = await holen("https://overpass-api.de/api/interpreter", { method: "POST", headers: { ...UA, "Content-Type": "application/x-www-form-urlencoded" }, body: "data=" + encodeURIComponent(q), signal: AbortSignal.timeout(20000) });
    const j = await r.json();
    const n = Number(j?.elements?.[0]?.tags?.nodes || j?.elements?.[0]?.tags?.total);
    if (n > 5000) {
      const d = { gesamt: n, an_land: Math.max(0, n - BESTAND_STAND.auf_see), auf_see: BESTAND_STAND.auf_see, quelle: "OpenStreetMap, gerade gezählt" };
      bestandCache = { t: Date.now(), d };
      return d;
    }
  } catch { /* Overpass langsam → bekannter Stand */ }
  return { gesamt: BESTAND_STAND.an_land + BESTAND_STAND.auf_see, ...BESTAND_STAND };
}

// ---------------------------------------------------------------- Windjahr (Open-Meteo ERA5, 100 m)
// Windrose der Deutschen Bucht (12 Sektoren ab Nord, Anteil) – nur wenn das Windjahr nicht zu holen ist.
const ROSE = [0.06, 0.05, 0.05, 0.06, 0.06, 0.06, 0.08, 0.11, 0.14, 0.13, 0.10, 0.10];
async function windjahr(lat, lon, A = ANLAGE, land = false) {
  try {
    const u = `https://archive-api.open-meteo.com/v1/archive?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&start_date=2024-01-01&end_date=2024-12-31&hourly=wind_speed_100m,wind_direction_100m&wind_speed_unit=ms`;
    const r = await holen(u, { headers: UA, signal: AbortSignal.timeout(15000) });
    const j = await r.json();
    const v = j?.hourly?.wind_speed_100m, d = j?.hourly?.wind_direction_100m;
    if (Array.isArray(v) && v.length > 8000) {
      const hoch = (A.nabe / 100) ** (land ? 0.2 : 0.11); // auf Nabenhöhe (Potenzgesetz, über See α ≈ 0,11, über Land ≈ 0,2)
      const stunden = [];
      for (let i = 0; i < v.length; i++) if (Number.isFinite(v[i]) && Number.isFinite(d[i])) stunden.push([v[i] * hoch, d[i]]);
      return { stunden, quelle: `Open-Meteo (ERA5), Windjahr 2024, auf ${A.nabe} m Nabenhöhe hochgerechnet` };
    }
  } catch { /* ohne Netz: Weibull */ }
  // Ersatz: Weibull (A = 10,6 m/s, k = 2,2 in 150 m) × Windrose
  const stunden = [], rnd = zufall(7);
  for (let i = 0; i < 8760; i++) {
    const u = rnd(), sp = (land ? 7.9 : 10.6) * (-Math.log(1 - u)) ** (1 / 2.2);
    let s = rnd(), sek = 0; while (sek < 11 && (s -= ROSE[sek]) > 0) sek++;
    stunden.push([sp, sek * 30 + rnd() * 30 - 15]);
  }
  return { stunden, quelle: land ? "Weibull-Verteilung Norddeutschland an Land (A 7,9 m/s, k 2,2)" : "Weibull-Verteilung der Deutschen Bucht (A 10,6 m/s, k 2,2)" };
}

// Größter Stundenwind je Monat (Nabenhöhe) – daraus rechnet das Windrad den 50-Jahres-Sturm (Gumbel)
function monatsMaxima(stunden) {
  const m = [];
  const proMonat = Math.floor(stunden.length / 12);
  for (let i = 0; i < 12; i++) { let x = 0; for (let h = i * proMonat; h < (i + 1) * proMonat && h < stunden.length; h++) x = Math.max(x, stunden[h][0]); m.push(Math.round(x * 10) / 10); }
  return m;
}

// ---------------------------------------------------------------- Aufstellung suchen
function rasterAufstellung(P, winkel, a, b, versatz, sx, sy, rand) {
  const c = Math.cos(winkel), s = Math.sin(winkel);
  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
  for (const [x, y] of P) { const u = x * c + y * s, v = -x * s + y * c; minU = Math.min(minU, u); maxU = Math.max(maxU, u); minV = Math.min(minV, v); maxV = Math.max(maxV, v); }
  const punkte = [];
  let reihe = 0;
  for (let v = minV + sy * b; v <= maxV; v += b, reihe++) {
    const off = (reihe % 2) * versatz * a;
    for (let u = minU + sx * a + off; u <= maxU; u += a) {
      const x = u * c - v * s, y = u * s + v * c;
      if (innen([x, y], P) && randAbstand([x, y], P) >= rand) punkte.push([x, y]);
    }
  }
  return punkte;
}
// Nachlauf-Faktoren je Sektor (Jensen/Park-Modell, k = 0,04 über See, Überlagerung als Wurzel der Quadratsumme)
function nachlauf(pkt, A = ANLAGE) {
  const D = A.rotor, k = A.land ? 0.075 : 0.04, tief = 1 - Math.sqrt(1 - A.ct), n = pkt.length;
  const fak = [];
  for (let sek = 0; sek < 12; sek++) {
    const w = (sek * 30) * RAD; // Wind KOMMT aus dieser Richtung → weht nach (−sin, −cos)
    const ex = -Math.sin(w), ey = -Math.cos(w);
    const f = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let summe = 0;
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const dx = pkt[i][0] - pkt[j][0], dy = pkt[i][1] - pkt[j][1];
        const lang = dx * ex + dy * ey; // wie weit i hinter j liegt
        if (lang <= 0) continue;
        const quer = Math.abs(dx * ey - dy * ex), rW = D / 2 + k * lang;
        if (quer > rW + D / 2) continue;
        const d = tief / (1 + (2 * k * lang) / D) ** 2 * Math.min(1, (rW + D / 2 - quer) / D);
        summe += d * d;
      }
      f[i] = 1 - Math.sqrt(summe);
    }
    fak.push(f);
  }
  return fak;
}
function jahresErtrag(pkt, wind, fak, A = ANLAGE) {
  let brutto = 0, netto = 0;
  const stunden = wind.stunden, schritt = Math.max(1, Math.floor(stunden.length / 2200)); // 2.200 Stunden reichen zum Vergleichen
  let gez = 0;
  for (let h = 0; h < stunden.length; h += schritt) {
    const [v, dir] = stunden[h];
    const sek = Math.round((((dir % 360) + 360) % 360) / 30) % 12;
    const f = fak[sek];
    brutto += leistungMW(v, A) * pkt.length;
    for (let i = 0; i < pkt.length; i++) netto += leistungMW(v * f[i], A);
    gez++;
  }
  const hFaktor = 8760 / gez;
  return { bruttoMWh: brutto * hFaktor, nettoMWh: netto * hFaktor };
}
function suchen(P, anzahl, wind, rnd, A = ANLAGE) {
  const D = A.rotor, rand = A.land ? 120 : 250;
  const kandidaten = [];
  let gerechnet = 0;
  // 36 Drehungen × 9 Abstände in der Reihe × 9 Reihenabstände × 2 Versatz × 2 Verschiebungen ≈ 11.664 Varianten
  for (let wi = 0; wi < 36; wi++) for (let ai = 0; ai < 9; ai++) for (let bi = 0; bi < 9; bi++) for (const vs of [0, 0.5]) for (const sh of [0.15, 0.6]) {
    gerechnet++;
    const a = D * ((A.land ? 3 : 4) + ai * 0.5), b = D * ((A.land ? 4.5 : 5) + bi * 0.75);
    const pkt = rasterAufstellung(P, wi * 5 * RAD, a, b, vs, sh, 1 - sh, rand);
    if (pkt.length < anzahl) continue;
    kandidaten.push({ wi, a, b, vs, sh, n: pkt.length, flaeche: a * b, pkt });
  }
  // Vorauswahl: größte Abstände (weniger Nachlauf), dann mit echtem Windjahr + Nachlauf bewerten
  kandidaten.sort((x, y) => y.flaeche - x.flaeche);
  const top = kandidaten.slice(0, 24);
  let best = null;
  for (const k of top) {
    // Übrige Plätze: die innersten zuerst streichen (außen weniger Nachlauf)
    const cx = k.pkt.reduce((s, p) => s + p[0], 0) / k.pkt.length, cy = k.pkt.reduce((s, p) => s + p[1], 0) / k.pkt.length;
    const pkt = k.pkt.map((p) => [p[0], p[1], Math.hypot(p[0] - cx, p[1] - cy)]).sort((x, y) => y[2] - x[2]).slice(0, anzahl).map(([x, y]) => [x, y]);
    const fak = nachlauf(pkt, A);
    const e = jahresErtrag(pkt, wind, fak, A);
    if (!best || e.nettoMWh > best.e.nettoMWh) best = { ...k, pkt, e, fak };
  }
  void rnd;
  return { gerechnet, passend: kandidaten.length, bewertet: top.length, best };
}

// Parkinterne Kabel: kürzestes Netz (Prim) vom Umspannwerk in der Mitte
function kabelnetz(pkt, um) {
  const alle = [um, ...pkt], n = alle.length, drin = new Array(n).fill(false), d = new Array(n).fill(Infinity), von = new Array(n).fill(-1);
  d[0] = 0; let laenge = 0; const kanten = [];
  for (let r = 0; r < n; r++) {
    let m = -1; for (let i = 0; i < n; i++) if (!drin[i] && (m < 0 || d[i] < d[m])) m = i;
    drin[m] = true; if (von[m] >= 0) { laenge += d[m]; kanten.push([von[m] - 1, m - 1]); }
    for (let i = 0; i < n; i++) if (!drin[i]) { const x = Math.hypot(alle[i][0] - alle[m][0], alle[i][1] - alle[m][1]); if (x < d[i]) { d[i] = x; von[i] = m; } }
  }
  return { laenge, kanten }; // Index −1 = Umspannwerk
}

// ---------------------------------------------------------------- Boden (Deutsche Bucht, typischer Schichtaufbau)
const SCHICHTEN = [
  { name: "Feinsand (Holozän)", farbe: "#e8cf8a", von: 0, bis: 6 },
  { name: "dichter Sand (Weichsel)", farbe: "#d9b36a", von: 6, bis: 24 },
  { name: "Ton/Schluff (Eem)", farbe: "#8a7a9a", von: 24, bis: 31 },
  { name: "Sand mit Kies (Saale)", farbe: "#c9a25a", von: 31, bis: 54 },
  { name: "Geschiebemergel (Elster)", farbe: "#7d6a55", von: 54, bis: 80 },
];

// Norddeutsches Tiefland an Land (typischer Aufbau aus der Eiszeit), Bohrungen bis 40 m
const SCHICHTEN_LAND = [
  { name: "Mutterboden", farbe: "#5a4630", von: 0, bis: 1 },
  { name: "Geschiebelehm", farbe: "#a8875a", von: 1, bis: 7 },
  { name: "Schmelzwassersand", farbe: "#dcc27a", von: 7, bis: 19 },
  { name: "Geschiebemergel (Weichsel)", farbe: "#7d6a55", von: 19, bis: 31 },
  { name: "Beckenton", farbe: "#8a7a9a", von: 31, bis: 40 },
];

// ---------------------------------------------------------------- Plan
const plaene = new Map();
export function holePlan(id) { return plaene.get(String(id)) || null; }
/** Letzter geplanter Park (für das einzelne Windrad: Wassertiefe, Boden, Anzahl). */
/** v17.5.0: Letzter Park überhaupt (See oder Land) – für die Bauanleitung auf Nachfrage. */
export function letzterPark() { let p = null; for (const v of plaene.values()) p = v; return p; }
export function letzterPlan() { let p = null; for (const v of plaene.values()) if (!v.land) p = v; return p; } // nur See: das Einzel-Windrad ist eine Offshore-Anlage

export async function planen(gebietId = "suche", mwWunsch = 2000, { flaeche = null } = {}) {
  // v13.0.0: Standard ist die eigene Suche nach freiem Platz (flaechensuche.js); eine genannte FEP-Fläche geht weiter.
  // v15.6.0: Der Suchlauf (mehrere Gebiete) gibt die gewählte Fläche fertig mit (flaeche), inkl. Gebiet See/Land.
  let g = flaeche || FLAECHEN.find((f) => f.id === gebietId);
  if (!g) {
    try {
      g = await freieFlaeche(mwWunsch, { holen, UA, hoehe, leistungMW, anlage: ANLAGE, vergeben: FLAECHEN.filter((f) => f.stand !== "frei"), inBetrieb: IN_BETRIEB });
    } catch { g = FLAECHEN[0]; }
  }
  const reg = g.region || regionInfo(regionVon("nordsee"));
  const land = reg.typ === "land";
  const A = land ? ANLAGE_LAND : ANLAGE;
  const L = lokal(g.poly), P = g.poly.map(L.hin);
  const rnd = zufall(g.id.split("").reduce((s, c) => s * 31 + c.charCodeAt(0), 7));
  const anzahl = Math.max(3, Math.floor((g.suche ? mwWunsch : g.mw) / A.mw));
  const [bst, wind] = await Promise.all([reg.id === "nordsee" ? bestand() : Promise.resolve(null), windjahr(L.lat0, L.lon0, A, land)]);
  const bestandGebiet = reg.id === "nordsee" ? bst : { gesamt: g.suche?.anlagenGezaehlt || 0, gebiet: true, quelle: g.suche?.quellen?.ausschluss || "OpenStreetMap" };

  // Höhe an einem Punkt: See → Wassertiefe (positiv), Land → Geländehöhe über dem Meer
  const messe = async (lat, lon, ersatz) => {
    try { const h = await hoehe(lat, lon, land ? 12 : 10); return land ? Math.round(h) : Math.max(10, Math.round(-h)); } catch { return ersatz; }
  };
  // Vermessung: See → Fächerlot (Streifen ≈ 3,5 × Wassertiefe, 20 % Überlappung); Land → Drohne mit Laserscanner (Lidar), Bahnen 150 m
  const tiefeMitte = land ? 0 : Math.max(15, await messe(L.lat0, L.lon0, 40));
  const hoeheMitte = land ? await messe(L.lat0, L.lon0, 40) : 0;
  const breiteFaecher = land ? 150 : tiefeMitte * 3.5 * 0.8;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [x, y] of P) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  const linien = [];
  for (let x = minX + breiteFaecher / 2; x < maxX; x += breiteFaecher) {
    // Schnitt der senkrechten Linie mit der Fläche (Abschnitte innen)
    const schnitte = [];
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const [ax, ay] = P[j], [bx, by] = P[i];
      if ((ax <= x) !== (bx <= x)) schnitte.push(ay + ((x - ax) / (bx - ax)) * (by - ay));
    }
    schnitte.sort((a, b) => a - b);
    for (let i = 0; i + 1 < schnitte.length; i += 2) linien.push([L.zurueck([x, schnitte[i]]), L.zurueck([x, schnitte[i + 1]])]);
  }
  const linienKm = linien.reduce((s, [a, b]) => s + Math.hypot((a[0] - b[0]) * 110.574, (a[1] - b[1]) * 111.32 * Math.cos(L.lat0 * RAD)), 0);

  // Bohrungen: Raster über die Fläche (See bis 80 m unter Meeresgrund, Land bis 40 m)
  const bohrTiefe = land ? 40 : 80, SCH = land ? SCHICHTEN_LAND : SCHICHTEN;
  const bohr = [];
  const abst = Math.sqrt(flaecheM2(P) / (land ? 16 : 36));
  for (let y = minY + abst / 2; y < maxY; y += abst) for (let x = minX + abst / 2; x < maxX; x += abst) {
    const p = [x + (rnd() - 0.5) * abst * 0.3, y + (rnd() - 0.5) * abst * 0.3];
    if (innen(p, P) && randAbstand(p, P) > (land ? 100 : 300)) bohr.push(p);
  }
  const bohrungen = [];
  for (const p of bohr) {
    const [lat, lon] = L.zurueck(p);
    const t = await messe(lat, lon, land ? hoeheMitte : tiefeMitte);
    const j = (rnd() - 0.5) * 2;
    bohrungen.push({ lat, lon, wasser: land ? 0 : t, gelaende: land ? t : null, tiefe: bohrTiefe,
      schichten: SCH.map((s, i) => ({ ...s, von: i ? Math.round(s.von + j * (land ? 1 : 2)) : 0, bis: i === SCH.length - 1 ? bohrTiefe : Math.round(s.bis + j * (land ? 1 : 2)) })) });
  }

  // Aufstellung: tausende Varianten simulieren, Rotoren berühren sich nie (Mindestabstand 3–4 Rotordurchmesser)
  const s = suchen(P, anzahl, wind, rnd, A);
  if (!s.best) throw new Error("Die Fläche ist zu klein für die Anlagen.");
  const b = s.best;
  const anlagen = [];
  for (const p of b.pkt) {
    const [lat, lon] = L.zurueck(p);
    const t = await messe(lat, lon, land ? hoeheMitte : tiefeMitte);
    anlagen.push(land ? { lat, lon, hoehe: t } : { lat, lon, tiefe: t });
  }
  let minAbstand = Infinity;
  for (let i = 0; i < b.pkt.length; i++) for (let j = i + 1; j < b.pkt.length; j++) minAbstand = Math.min(minAbstand, Math.hypot(b.pkt[i][0] - b.pkt[j][0], b.pkt[i][1] - b.pkt[j][1]));
  const cx = b.pkt.reduce((q, p) => q + p[0], 0) / b.pkt.length, cy = b.pkt.reduce((q, p) => q + p[1], 0) / b.pkt.length;
  const kabel = kabelnetz(b.pkt, [cx, cy]);
  const umspann = L.zurueck([cx, cy]);
  const mittelTiefe = land ? 0 : anlagen.reduce((q, a) => q + a.tiefe, 0) / anlagen.length;
  const spanne = land ? [Math.min(...anlagen.map((a) => a.hoehe)), Math.max(...anlagen.map((a) => a.hoehe))] : [Math.min(...anlagen.map((a) => a.tiefe)), Math.max(...anlagen.map((a) => a.tiefe))];

  // Kosten (Mio. €) – Richtwerte 2024/25: Offshore (deutsche Projekte), an Land (Fachagentur Wind an Land, Kostenstudien)
  const mw = anzahl * A.mw;
  const netzKm = g.suche?.kueste || 0;
  const kosten = land ? {
    anlagen: mw * 1.05,
    fundamente: mw * 0.11,
    installation: mw * 0.07,
    kabel: (kabel.laenge / 1000) * 0.12 + netzKm * 0.35,
    umspannwerk: 6 + mw * 0.03,
    planung: mw * 0.12,
  } : {
    anlagen: mw * 1.3,
    fundamente: mw * (0.52 + 0.006 * Math.max(0, mittelTiefe - 30)),
    installation: mw * 0.42,
    kabel: (kabel.laenge / 1000) * 0.65,
    umspannwerk: Math.min(380, 60 + mw * 0.17),
    planung: mw * 0.3,
  };
  const invest = Object.values(kosten).reduce((q, x) => q + x, 0);
  const verluste = 0.12; // Verfügbarkeit, Leitungen/Umspannung, Abregelung und Vereisung
  const ertragMWh = b.e.nettoMWh * (1 - verluste);
  const wacc = land ? 0.05 : 0.06, jahre = land ? 20 : 25, ann = (wacc * (1 + wacc) ** jahre) / ((1 + wacc) ** jahre - 1);
  const betrieb = mw * (land ? 0.045 : 0.075); // Mio. €/Jahr
  const ctKWh = ((invest * ann + betrieb) * 1e6) / (ertragMWh * 1000) * 100;
  const haushalte = (ertragMWh * 1000) / 3500;
  const nachlaufVerlust = 1 - b.e.nettoMWh / b.e.bruttoMWh;
  const auslastung = ertragMWh / (mw * 8760);
  const windMittel = wind.stunden.reduce((q, x) => q + x[0], 0) / wind.stunden.length;

  const id = Math.random().toString(36).slice(2, 10);
  const plan = {
    id, gebiet: g.id, mw, mwFlaeche: g.mw, anzahl, anlage: A, flaeche: { poly: g.poly, km2: flaecheM2(P) / 1e6 },
    region: reg, land,
    andere: reg.id === "nordsee" ? FLAECHEN.filter((f) => f.id !== g.id).map((f) => ({ id: f.id, stand: f.stand, mw: f.mw, poly: f.poly }))
      : (regionVon(reg.id)?.vergeben || []).map((f) => ({ id: f.id, stand: "vergeben", poly: f.poly })),
    betrieb: (reg.id === "nordsee" ? IN_BETRIEB : regionVon(reg.id)?.inBetrieb || []).map(([name, lat, lon]) => ({ name, lat, lon })),
    bestand: bestandGebiet, vermessung: { linien, anzahl: linien.length, km: linienKm, faecher: breiteFaecher, tiefe: Math.round(tiefeMitte), hoehe: hoeheMitte, art: land ? "drohne" : "schiff" },
    bohrungen, bohrTiefe,
    suche: { gerechnet: s.gerechnet, passend: s.passend, bewertet: s.bewertet, winkel: b.wi * 5, abstandReihe: Math.round(b.a), abstandReihen: Math.round(b.b), minAbstand: Math.round(minAbstand), minAbstandD: minAbstand / A.rotor },
    anlagen, spanne, umspann, kabel: { km: kabel.laenge / 1000, kanten: kabel.kanten }, netzKm,
    wind: { mittel: windMittel, quelle: wind.quelle, monatsMax: monatsMaxima(wind.stunden), mitte: [L.lat0, L.lon0] },
    ertrag: { twh: ertragMWh / 1e6, nachlauf: nachlaufVerlust, auslastung },
    kosten: { teile: kosten, gesamt: invest, jeAnlage: invest / anzahl, ct: ctKWh, betrieb, wacc, jahre }, haushalte,
    mittelTiefe, freisuche: g.suche || null,
  };
  plan.erstellt = Date.now(); // v17.5.0: für „zeig mir, wie du so ein Windrad gebaut hast“ (bauanleitung.js)
  plaene.set(id, plan);
  if (plaene.size > 10) plaene.delete(plaene.keys().next().value);
  return plan;
}

const zahlSprech = (n) => de(n >= 1000 ? Math.round(n / 100) * 100 : n >= 100 ? Math.round(n / 10) * 10 : n);
const koord = (poly) => { const la = poly.reduce((s, p) => s + p[0], 0) / poly.length, lo = poly.reduce((s, p) => s + p[1], 0) / poly.length; return `${de(Math.abs(la), 1)} Grad ${la >= 0 ? "Nord" : "Süd"}, ${de(Math.abs(lo), 1)} Grad ${lo >= 0 ? "Ost" : "West"}`; };

// Ansage in Schritten – jeder Satz gehört zu einem Bild im Dashboard (Schlüsselwort = Anfang des Satzes)
// suchlauf: true → Friday hat vorher schon erzählt, wo sie gesucht hat; dann ohne „Okay Boss“ und mit dem gewählten Gebiet.
export function ansage(p, { suchlauf = false } = {}) {
  const mrd = p.kosten.gesamt / 1000;
  const r = p.region || { id: "nordsee", wo: "in der Nordsee", name: "Nordsee" };
  const land = p.land;
  const geld = mrd >= 1 ? `${de(mrd, 1)} Milliarden Euro` : `${de(p.kosten.gesamt)} Millionen Euro`;
  const bestandSatz = r.id === "nordsee" && p.bestand?.an_land != null
    ? (suchlauf ? `Zur Einordnung: In Deutschland drehen sich schon rund ${de(Math.round(p.bestand.gesamt / 100) * 100)} Windräder, davon etwa ${de(Math.round(p.bestand.auf_see / 10) * 10)} auf See.`
      : `Okay Boss. In Deutschland drehen sich schon rund ${de(Math.round(p.bestand.gesamt / 100) * 100)} Windräder, davon etwa ${de(Math.round(p.bestand.auf_see / 10) * 10)} auf See.`)
    : p.bestand?.gesamt ? `${r.wo[0].toUpperCase()}${r.wo.slice(1)} stehen im Suchgebiet schon ${zahlSprech(p.bestand.gesamt)} Windräder, zu denen halte ich Abstand.` : `${r.wo[0].toUpperCase()}${r.wo.slice(1)} ist im Suchgebiet noch Platz, ich halte Abstand zu allem, was schon steht.`;
  const fs = p.freisuche;
  const flaecheSatz = suchlauf && fs
    ? `Ich nehme das Feld bei ${koord(p.flaeche.poly)}: ${de(p.flaeche.km2)} Quadratkilometer, ${de(fs.wind, 1)} Meter pro Sekunde Wind, ${land ? `${de(fs.hoehe || 0)} Meter über dem Meer` : `${de(fs.tiefe || 0)} Meter Wasser`} und ${de(fs.kueste)} Kilometer bis zum Netz.`
    : fs
      ? `Ich habe die deutsche Nordsee in ${de(fs.zaehl.felder)} Felder geteilt und jedes geprüft: ${de(fs.zaehl.parks)} liegen in Windparks, ${de(fs.zaehl.schifffahrt)} in Schifffahrtswegen, ${de(fs.zaehl.schutz)} in Schutzgebieten, ${de(fs.zaehl.flach + fs.zaehl.tief)} sind zu flach oder zu tief. Frei sind ${de(fs.zaehl.frei)}. Am günstigsten ist ein Feld mit ${de(p.flaeche.km2)} Quadratkilometern, ${de(fs.wind, 1)} Meter pro Sekunde Wind und ${de(fs.kueste)} Kilometer bis zum Netzanschluss.`
      : `In der Nordsee ist noch was frei: die Fläche ${p.gebiet.replace("-", " ").replace(".", " Punkt ")} mit ${de(p.flaeche.km2)} Quadratkilometern, vorgesehen für ${de(p.mwFlaeche)} Megawatt.`;
  const vermessSatz = land
    ? `Die Vermessungsdrohne fliegt ${de(p.vermessung.anzahl)} Bahnen mit dem Laserscanner ab, ${de(p.vermessung.km)} Kilometer. Das Gelände liegt zwischen ${de(p.spanne[0])} und ${de(p.spanne[1])} Metern über dem Meer.`
    : `Das Vermessungsschiff fährt ${de(p.vermessung.anzahl)} Linien ab, ${de(p.vermessung.km)} Kilometer, das Wasser ist dort rund ${p.vermessung.tiefe} Meter tief.`;
  const bohrSatz = land
    ? `An ${p.bohrungen.length} Stellen wird bis ${p.bohrTiefe} Meter tief gebohrt: oben Lehm, darunter Sand, unten fester Geschiebemergel.`
    : `An ${p.bohrungen.length} Stellen wird bis 80 Meter tief gebohrt: oben Sand, darunter eine Tonschicht, unten fester Geschiebemergel.`;
  const schritte = [
    ["bestand", bestandSatz],
    ["flaeche", flaecheSatz],
    ["vermessung", vermessSatz],
    ["bohrung", bohrSatz],
    ["suche", `Jetzt simuliere ich ${de(p.suche.gerechnet)} Aufstellungen und bewerte die besten ${p.suche.bewertet} mit einem ganzen Windjahr und dem Windschatten der Anlagen.`],
    ["anlagen", `Am besten passen ${p.anzahl} Anlagen mit je ${p.anlage.mw} Megawatt. Keine berührt eine andere: der kleinste Abstand ist ${de(p.suche.minAbstand)} Meter, das sind ${de(p.suche.minAbstandD, 1)} Rotordurchmesser. Ich baue los, ${land ? `die Fundamente stehen auf ${de(p.spanne[0])} bis ${de(p.spanne[1])} Metern Höhe` : `die Monopiles stehen in ${de(p.spanne[0])} bis ${de(p.spanne[1])} Metern Wasser`}. Der Windschatten kostet nur ${de(p.ertrag.nachlauf * 100, 1)} Prozent.`],
    ["kosten", `Das kostet ${geld}, ${de(p.kosten.jeAnlage, 1)} Millionen pro Anlage. Der Strom kostet knapp ${de(p.kosten.ct, 1)} Cent pro Kilowattstunde.`],
    ["ertrag", p.haushalte >= 1e6 ? `Der Park liefert ${de(p.ertrag.twh, 1)} Terawattstunden im Jahr, Strom für ${de(p.haushalte / 1e6, 1)} Millionen Haushalte.` : `Der Park liefert ${de(p.ertrag.twh * 1000)} Gigawattstunden im Jahr, Strom für ${zahlSprech(p.haushalte)} Haushalte.`],
  ];
  return { text: schritte.map((s) => s[1]).join(" "), schritte: schritte.map(([art, satz]) => ({ art, start: satz.slice(0, 24) })) };
}

// ---------------------------------------------------------------- Suchlauf über mehrere Gebiete (v15.6.0)
const suchen_ = new Map();
export function holeSuche(id) {
  const j = suchen_.get(String(id));
  if (!j) return null;
  return { id: j.id, status: j.status, meldungen: j.meldungen, plan: j.planId, fehler: j.fehler, gebiete: j.gebiete };
}

function gebietSatz(R, e) {
  const s = e.suche, z = s.zaehl;
  const steht = s.anlagenGezaehlt ? `stehen schon ${zahlSprech(s.anlagenGezaehlt)} Windräder` : s.parksGezaehlt ? `gibt es schon ${s.parksGezaehlt} Windparks` : "steht noch kaum etwas";
  const raus = R.typ === "land"
    ? `${de(z.wohn)} liegen zu nah an Häusern, ${de(z.wald + z.wasser)} in Wald oder Wasser, ${de(z.schutz)} in Schutzgebieten`
    : `${de(z.schifffahrt)} liegen in Schifffahrtswegen, ${de(z.schutz)} in Schutzgebieten, ${de((z.flach || 0) + (z.tief || 0))} sind zu flach oder zu tief`;
  const wo = `${R.wo[0].toUpperCase()}${R.wo.slice(1)}`;
  if (!e.frei) return `${wo} ${steht}. Von ${de(z.felder)} Feldern ist kein Stück mehr groß genug frei.`;
  return `${wo} ${steht}. Ich habe ${de(z.felder)} Felder geprüft: ${raus}. ${de(z.frei)} sind noch frei, der Strom käme dort auf etwa ${de(s.ct, 1)} Cent.`;
}

/** Startet den Suchlauf und kommt sofort zurück; das Dashboard holt die Meldungen über GET /api/windpark/suche/:id. */
export function starteSuchlauf(text) {
  const t = norm(text);
  const ids = regionenAusSatz(t);
  const mwT = t.match(/\b(\d[\d.]*)\s*(megawatt|mw)\b/), anzT = t.match(/\b(\d{1,3})\s*(anlagen|windr(ä|ae)der|windkraftanlagen)\b/), gwT = t.match(/\b(\d+(?:[.,]\d)?)\s*(gigawatt|gw)\b/);
  const id = Math.random().toString(36).slice(2, 10);
  const job = { id, status: "sucht", meldungen: [], planId: null, fehler: null, gebiete: ids.map((g) => regionInfo(regionVon(g))) };
  suchen_.set(id, job);
  if (suchen_.size > 6) suchen_.delete(suchen_.keys().next().value);
  const melde = (art, text, daten = null) => job.meldungen.push({ nr: job.meldungen.length + 1, art, text, ...(daten ? { daten } : {}) });
  (async () => {
    const ergebnisse = [];
    for (const gid of ids) {
      const R = regionVon(gid);
      const Aw = R.typ === "land" ? ANLAGE_LAND : ANLAGE;
      let mw = R.mwStandard || 1000;
      if (mwT) mw = Number(mwT[1].replace(/\./g, "")); else if (gwT) mw = Number(gwT[1].replace(",", ".")) * 1000; else if (anzT) mw = Number(anzT[1]) * Aw.mw;
      mw = R.typ === "land" ? Math.max(30, Math.min(400, mw)) : Math.max(300, Math.min(4000, mw));
      melde("gebiet_start", "", { region: regionInfo(R) });
      let e;
      try {
        if (gid === "nordsee") {
          const g = await freieFlaeche(mw, { holen, UA, hoehe, leistungMW, anlage: ANLAGE, vergeben: FLAECHEN.filter((f) => f.stand !== "frei"), inBetrieb: IN_BETRIEB });
          e = { frei: true, region: regionInfo(R), ...g, suche: { ...g.suche, region: regionInfo(R), anlage: ANLAGE } };
        } else e = await pruefeGebiet(R, mw, { holen, UA, hoehe, anlageSee: ANLAGE });
      } catch (err) {
        e = { frei: false, region: regionInfo(R), suche: { zaehl: { felder: 0 }, zellen: [] }, fehler: String(err?.message || err) };
      }
      e.mwWunsch = mw;
      ergebnisse.push(e);
      melde("gebiet", e.fehler ? `${R.wo[0].toUpperCase()}${R.wo.slice(1)} komme ich gerade nicht an die Daten.` : gebietSatz(R, e), {
        region: regionInfo(R), frei: e.frei, poly: e.poly || null, ct: e.suche?.ct ?? null, zaehl: e.suche?.zaehl || null,
        zellen: e.suche?.zellen || [], raster: e.suche?.raster || null,
      });
    }
    const frei = ergebnisse.filter((e) => e.frei).sort((a, b) => a.suche.ct - b.suche.ct);
    if (!frei.length) { job.status = "fertig"; job.fehler = "nichts frei"; melde("vergleich", "Leider ist in keinem der Gebiete mehr genug Platz frei, Boss."); return; }
    const best = frei[0];
    const nennen = frei.map((e) => `${e.region.wo} für ${de(e.suche.ct, 1)} Cent`);
    const vergleich = frei.length === 1
      ? `Frei ist nur noch etwas ${best.region.wo}. Da baue ich.`
      : `Noch frei wäre etwas ${nennen.slice(0, -1).join(", ")} oder ${nennen[nennen.length - 1]}. Am günstigsten ist es ${best.region.wo}, da baue ich.`;
    melde("vergleich", vergleich, { gewaehlt: best.region.id, regionen: frei.map((e) => ({ region: e.region, ct: e.suche.ct, poly: e.poly })) });
    try {
      const p = await planen("suche", best.mwWunsch, { flaeche: best });
      const a = ansage(p, { suchlauf: true });
      p.schritte = a.schritte;
      job.planId = p.id;
      melde("plan", a.text, { plan: p.id });
      job.status = "fertig";
    } catch (err) {
      job.status = "fertig"; job.fehler = String(err?.message || err);
      melde("vergleich", `Beim Planen ${best.region.wo} hakt es gerade (${job.fehler}).`);
    }
  })().catch((err) => { job.status = "fertig"; job.fehler = String(err?.message || err); });
  return job;
}

/** Schnellbefehl ohne Claude: „lass uns einen Windpark bauen“, „bau mir in der Ostsee einen Windpark“. */
export async function quickCommand(text) {
  if (!erkenne(text)) return null;
  const t = norm(text);
  const gebiet = (t.match(/\bn ?(\d{1,2}) ?(\d)\b/) || [])[0];
  if (gebiet) {
    // Eine genannte Fläche aus dem Flächenentwicklungsplan (z. B. N-10.1) wird wie bisher direkt geplant
    const id = `N-${gebiet.replace(/\D/g, "").replace(/^(\d+)(\d)$/, "$1.$2")}`;
    try {
      const p = await planen(id, 2000);
      const a = ansage(p);
      p.schritte = a.schritte;
      return { answer: a.text, actions: ["weltgeschehen", `windpark:${p.id}`] };
    } catch (e) {
      return { answer: `Den Windpark kann ich gerade nicht planen (${e.message}).`, actions: [] };
    }
  }
  const job = starteSuchlauf(text);
  const eins = job.gebiete.length === 1 ? ` ${job.gebiete[0].wo[0].toUpperCase()}${job.gebiete[0].wo.slice(1)} schaue ich mal, wo noch was frei ist.` : " Ich schaue mal, wo noch was frei ist.";
  return { answer: `Okay Boss, klingt gut, lass mich mal machen.${eins}`, actions: ["weltgeschehen", `windpark-suche:${job.id}`] };
}
