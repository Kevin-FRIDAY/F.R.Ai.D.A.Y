// Anlagen-Planer: freie Flächen an Land suchen (Solarpark, Batteriespeicher).
// Ein Gebiet (z. B. 10 × 10 km) wird in 100-m-Felder geteilt. Für jedes Feld wird aus OpenStreetMap geprüft:
//   geeignet: Acker, Wiese, Grünland, Brachfläche
//   ausgeschlossen: Wohn-/Gewerbegebiet (+ 150 m Abstand), Wald, Wasser, Feuchtgebiet, Naturschutzgebiet,
//                   Schutzgebiete Klasse 1–4, Friedhof, Militär, bestehende Kraftwerke
//   Gelände: Höhe/Neigung/Hangrichtung aus den freien Höhenkacheln (Terrarium, ~30 m)
//   Lage: Abstand zu Autobahn und Bahnstrecke (EEG 2023: 500-m-Randstreifen sind förderfähig), Abstand zum Umspannwerk
import { lokal, innen, ringeVon, mitteVon, hoehe, overpass, klemm } from "./kern.js";

export const GUT = ["farmland", "meadow", "grass", "greenfield", "brownfield"];
const WOHN = /^(residential|industrial|commercial|retail|farmyard|construction|garages)$/;

function bbox(lat, lon, halbM) {
  const dLat = halbM / 110574, dLon = halbM / (111320 * Math.cos(lat * Math.PI / 180));
  return [lat - dLat, lon - dLon, lat + dLat, lon + dLon];
}
const bbStr = (b) => b.map((x) => x.toFixed(5)).join(",");

/** OSM-Abfrage für das Gebiet (eine Anfrage, sieben Gruppen). */
export async function osmGebiet(lat, lon, halbM, weitM = 25000) {
  const bb = bbStr(bbox(lat, lon, halbM)), bg = bbStr(bbox(lat, lon, weitM));
  const q = `(way["landuse"~"^(${GUT.join("|")})$"](${bb});relation["landuse"~"^(farmland|meadow|grass)$"](${bb}););out geom;`
    + `(way["landuse"~"^(residential|industrial|commercial|retail|forest|cemetery|military|allotments|quarry|landfill|farmyard|construction|recreation_ground|garages)$"](${bb});`
    + `relation["landuse"~"^(residential|industrial|commercial|forest|military)$"](${bb});way["natural"~"^(wood|water|wetland|scrub|heath)$"](${bb});relation["natural"~"^(wood|water|wetland)$"](${bb});`
    + `way["leisure"~"^(nature_reserve|park|golf_course)$"](${bb});relation["leisure"="nature_reserve"](${bb});relation["boundary"~"^(protected_area|national_park)$"]["protect_class"~"^(1|1a|1b|2|3|4)$"](${bb});way["power"="plant"](${bb}););out geom;`
    + `(way["highway"~"^(motorway|trunk)$"](${bb});way["railway"="rail"]["service"!~"."](${bb}););out geom;`
    + `(node["power"="substation"](${bg});way["power"="substation"](${bg}););out center tags;`
    + `(way["power"="plant"]["plant:source"="solar"](${bg});relation["power"="plant"]["plant:source"="solar"](${bg});way["power"="plant"]["plant:source"="battery"](${bg});node["power"="plant"]["plant:source"="battery"](${bg}););out center tags;`;
  const r = await overpass(q, { maxAlterMs: 14 * 864e5, timeout: 40000 });
  return r.daten.elements || [];
}

function art(e) {
  const t = e.tags || {};
  if (t.power === "substation") return "umspann";
  if (t.power === "plant" && (e.center || Number.isFinite(e.lat))) return "kraftwerk";
  if (t.highway || t.railway) return "linie";
  if (t.landuse && GUT.includes(t.landuse)) return "gut";
  if (t.landuse && WOHN.test(t.landuse)) return "wohn";
  if (t.leisure === "nature_reserve" || t.boundary) return "schutz";
  if (t.natural === "water" || t.natural === "wetland" || t.waterway) return "wasser";
  if (t.landuse === "forest" || t.natural === "wood" || t.natural === "scrub" || t.natural === "heath") return "wald";
  return "sonst";
}

/** Zahl aus OSM-Leistungsangabe („12 MW“, „750 kWp“, „5000“) in MW. */
export function leistungMW(s) {
  const m = String(s || "").replace(",", ".").match(/([\d.]+)\s*(gw|mw|kw)?/i);
  if (!m) return 0;
  const v = parseFloat(m[1]), e = (m[2] || "").toLowerCase();
  return e === "gw" ? v * 1000 : e === "kw" ? v / 1000 : e === "mw" ? v : v > 1000 ? v / 1000 : v;
}
export function spannungKV(s) { const v = String(s || "").split(";").map((x) => parseInt(x, 10)).filter(Number.isFinite); return v.length ? Math.max(...v) / 1000 : 0; }

// Chamfer-Abstandskarte (Meter) zu allen Feldern mit quelle[i] = true
function abstandsKarte(quelle, n, zelle) {
  const d = new Float32Array(n * n).fill(1e9);
  for (let i = 0; i < n * n; i++) if (quelle[i]) d[i] = 0;
  const a = zelle, b = zelle * Math.SQRT2;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x; let v = d[i];
    if (x) v = Math.min(v, d[i - 1] + a);
    if (y) { v = Math.min(v, d[i - n] + a); if (x) v = Math.min(v, d[i - n - 1] + b); if (x < n - 1) v = Math.min(v, d[i - n + 1] + b); }
    d[i] = v;
  }
  for (let y = n - 1; y >= 0; y--) for (let x = n - 1; x >= 0; x--) {
    const i = y * n + x; let v = d[i];
    if (x < n - 1) v = Math.min(v, d[i + 1] + a);
    if (y < n - 1) { v = Math.min(v, d[i + n] + a); if (x < n - 1) v = Math.min(v, d[i + n + 1] + b); if (x) v = Math.min(v, d[i + n - 1] + b); }
    d[i] = v;
  }
  return d;
}

/**
 * Raster bauen. → { n, zelle, L, bbox, klasse (Uint8: 0 unbekannt, 1 geeignet, 2 Wohnen, 3 Wald, 4 Wasser, 5 Schutz, 6 sonst belegt, 7 zu steil),
 *   hoehe, neigung, richtung, abstWohn, abstTrasse, umspann[], kraftwerke[], osm (bool) }
 */
export async function landRaster(lat, lon, { halbM = 5000, zelle = 100, weitM = 25000 } = {}) {
  const n = Math.round((2 * halbM) / zelle), L = lokal(lat, lon);
  let elemente = [], osm = true;
  try { elemente = await osmGebiet(lat, lon, halbM, weitM); } catch { osm = false; }
  const klasse = new Uint8Array(n * n), wohn = new Uint8Array(n * n), trasse = new Uint8Array(n * n);
  const zuIdx = (x, y) => { const cx = Math.floor((x + halbM) / zelle), cy = Math.floor((halbM - y) / zelle); return cx < 0 || cy < 0 || cx >= n || cy >= n ? -1 : cy * n + cx; };
  const zellMitte = (i) => [-halbM + ((i % n) + 0.5) * zelle, halbM - (Math.floor(i / n) + 0.5) * zelle];
  const markiere = (ring, fn) => {
    const P = ring.map(L.hin);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const cx0 = klemm(Math.floor((x0 + halbM) / zelle), 0, n - 1), cx1 = klemm(Math.floor((x1 + halbM) / zelle), 0, n - 1);
    const cy0 = klemm(Math.floor((halbM - y1) / zelle), 0, n - 1), cy1 = klemm(Math.floor((halbM - y0) / zelle), 0, n - 1);
    if (x1 < -halbM || x0 > halbM || y1 < -halbM || y0 > halbM) return;
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) { const i = cy * n + cx; if (innen(zellMitte(i), P)) fn(i); }
  };
  const umspann = [], kraftwerke = [];
  const RANG = { gut: 1, wohn: 2, wald: 3, wasser: 4, schutz: 5, sonst: 6 };
  for (const e of elemente) {
    const a = art(e);
    if (a === "umspann") { const m = mitteVon(e); if (m) umspann.push({ lat: m[0], lon: m[1], kv: spannungKV(e.tags.voltage), name: e.tags.name || e.tags.operator || "" }); continue; }
    if (a === "kraftwerk") { const m = mitteVon(e); if (m) kraftwerke.push({ lat: m[0], lon: m[1], mw: leistungMW(e.tags["plant:output:electricity"]), quelle: e.tags["plant:source"], name: e.tags.name || "" }); continue; }
    if (a === "linie") {
      const g = (e.geometry || []).map((q) => L.hin([q.lat, q.lon]));
      for (let k = 1; k < g.length; k++) {
        const [ax, ay] = g[k - 1], [bx, by] = g[k], len = Math.hypot(bx - ax, by - ay), st = Math.max(1, Math.ceil(len / 25));
        for (let s = 0; s <= st; s++) { const i = zuIdx(ax + (bx - ax) * s / st, ay + (by - ay) * s / st); if (i >= 0) trasse[i] = 1; }
      }
      continue;
    }
    for (const ring of ringeVon(e)) markiere(ring, (i) => {
      if (a === "wohn") wohn[i] = 1;
      // Belegt schlägt geeignet (Wald im Acker-Umriss bleibt Wald)
      if (!klasse[i] || (RANG[a] > 1 && klasse[i] === 1) || (a !== "gut" && RANG[a] > klasse[i])) klasse[i] = RANG[a];
    });
    if (a === "kraftwerk" || (e.tags?.power === "plant")) for (const ring of ringeVon(e)) markiere(ring, (i) => { klasse[i] = 6; });
  }
  // Gelände: Höhe je Feld (Kacheln werden zwischengespeichert), Neigung aus den Nachbarfeldern
  const h = new Float32Array(n * n);
  let gelaende = true;
  try {
    await Promise.all(Array.from({ length: n * n }, (_, i) => { const [la, lo] = L.zurueck(zellMitte(i)); return hoehe(la, lo, 12).then((v) => { h[i] = v; }); }));
  } catch { gelaende = false; h.fill(0); }
  const neigung = new Float32Array(n * n), richtung = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x;
    const gx = (h[y * n + Math.min(n - 1, x + 1)] - h[y * n + Math.max(0, x - 1)]) / ((Math.min(n - 1, x + 1) - Math.max(0, x - 1)) * zelle);
    const gy = (h[Math.max(0, y - 1) * n + x] - h[Math.min(n - 1, y + 1) * n + x]) / ((Math.min(n - 1, y + 1) - Math.max(0, y - 1)) * zelle); // nach Norden
    neigung[i] = Math.atan(Math.hypot(gx, gy)) * 180 / Math.PI;
    richtung[i] = ((Math.atan2(-gx, -gy) * 180 / Math.PI) + 360) % 360;
    if (h[i] < 0.5 && gelaende && klasse[i] !== 1) klasse[i] = klasse[i] || 4; // Meer/unter Null ohne Acker
    if (klasse[i] === 1 && neigung[i] > 10) klasse[i] = 7;
  }
  if (!osm) for (let i = 0; i < n * n; i++) if (!klasse[i] && !(gelaende && h[i] < 0.5)) klasse[i] = neigung[i] > 10 ? 7 : 1; // ohne OSM: nur Gelände
  const abstWohn = abstandsKarte(wohn, n, zelle), abstTrasse = abstandsKarte(trasse, n, zelle);
  return { n, zelle, halbM, L, mitte: [lat, lon], klasse, hoehe: h, neigung, richtung, abstWohn, abstTrasse, umspann, kraftwerke, osm, gelaende, zellMitte, zuIdx };
}

/** Zusammenhängende Fläche aus geeigneten Feldern wachsen lassen (beste zuerst). */
export function wachsen(R, start, ziel, wert) {
  const { n } = R, drin = new Uint8Array(n * n), rand = new Map();
  const nimm = (i) => { drin[i] = 1; rand.delete(i); const x = i % n, y = (i / n) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue; const j = yy * n + xx; if (!drin[j] && wert[j] > -1e8) rand.set(j, wert[j] - 0.002 * Math.hypot(xx - (start % n), yy - ((start / n) | 0))); } };
  const felder = [start]; nimm(start);
  while (felder.length < ziel && rand.size) {
    let best = -1, bw = -Infinity; for (const [j, w] of rand) if (w > bw) { bw = w; best = j; }
    felder.push(best); nimm(best);
  }
  return felder;
}
