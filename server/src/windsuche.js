// F.R.Ai.D.A.Y Windpark-Suchlauf (v15.6.0) – Kevin: „Friday, lass uns einen Windpark bauen.“
// Friday sagt „Okay Boss, klingt gut, lass mich mal machen“, öffnet den Globus und schaut selbst, wo noch Platz ist:
// mehrere Gebiete (Nordsee, Ostsee, an Land in Mecklenburg-Vorpommern, vor der US-Ostküste) werden mit öffentlichen
// Daten geprüft – bestehende Windräder und Parks, Schifffahrtswege, Schutzgebiete, Kabel (OpenStreetMap), Wassertiefe
// bzw. Gelände (AWS Terrain Tiles aus GEBCO/ETOPO/SRTM), Wind (Open-Meteo, ERA5), an Land zusätzlich Abstand zu
// Wohnhäusern, Wald, Gewässer, Hangneigung und Umspannwerke. Jedes Gebiet meldet, was dort schon steht und was frei ist;
// danach vergleicht Friday die Gebiete nach Strompreis und baut im günstigsten (oder in dem, das Kevin genannt hat).
// Ohne Netz: vereinfachte Seekarten-/Kartenstände je Gebiet, damit der Ablauf trotzdem vollständig läuft.

const RAD = Math.PI / 180;

// ---------------------------------------------------------------- Anlagen
// Offshore: 15-MW-Klasse (wie windpark.js). An Land: 7-MW-Klasse (Rotor 175 m, Nabe 175 m, z. B. Enercon E-175/Nordex N175).
export const ANLAGE_LAND = { mw: 7, rotor: 175, nabe: 175, blatt: 85.5, ct: 0.8, schnitt: 3, nenn: 11, ab: 25, land: true };
export function leistung(v, A) {
  if (v < A.schnitt || v >= A.ab) return 0;
  if (v >= A.nenn) return A.mw;
  return A.mw * ((v ** 3 - A.schnitt ** 3) / (A.nenn ** 3 - A.schnitt ** 3));
}

// ---------------------------------------------------------------- Gebiete
// zone = Suchgebiet (Seegebiet außerhalb der Küstenzone bzw. Landesfläche), vereinfacht nachgezeichnet.
export const REGIONEN = [
  { id: "nordsee", name: "Nordsee", wo: "in der Nordsee", staat: "Deutschland", landId: "276", typ: "see", mitte: [54.85, 5.6], zoom: 27, raster: { la0: 53.8, la1: 56.0, lo0: 3.3, lo1: 8.0, dLat: 0.03, dLon: 0.05 } },
  {
    id: "ostsee", name: "Ostsee", wo: "in der Ostsee", staat: "Deutschland", landId: "276", typ: "see", mitte: [54.72, 13.3], zoom: 30,
    zone: [[54.62, 12.25], [54.95, 12.45], [55.06, 13.0], [55.0, 13.6], [54.92, 14.25], [54.72, 14.38], [54.5, 14.15], [54.62, 13.85], [54.72, 13.4], [54.7, 13.0], [54.6, 12.6]],
    raster: { la0: 54.45, la1: 55.1, lo0: 12.2, lo1: 14.4, dLat: 0.02, dLon: 0.035 },
    tiefe: [18, 50], anschluss: [[54.14, 13.67], [54.11, 12.2]], windErsatz: 9.7, mwStandard: 1000,
    inBetrieb: [["Baltic 1", 54.61, 12.65], ["Baltic 2", 54.97, 13.17], ["Wikinger", 54.83, 14.07], ["Arkona", 54.78, 14.12], ["Baltic Eagle", 54.84, 13.95]],
    vergeben: [{ id: "O-1.3 (vergeben)", poly: [[54.86, 13.78], [54.92, 13.78], [54.92, 13.92], [54.86, 13.92]] }, { id: "O-2.2 (vergeben)", poly: [[54.97, 12.98], [55.04, 12.98], [55.04, 13.15], [54.97, 13.15]] }],
    ersatzSchiff: [{ name: "Kadetrinne – Hauptschifffahrtsweg", linie: [[54.45, 12.05], [54.62, 12.5], [54.85, 13.1], [55.1, 13.8]], breite: 4 }, { name: "Zufahrt Swinemünde", linie: [[54.0, 14.25], [54.45, 14.2], [54.9, 14.35]], breite: 3 }],
    ersatzSchutz: [{ name: "Naturschutzgebiet Pommersche Bucht – Rönnebank", poly: [[54.3, 14.0], [54.72, 14.05], [54.72, 14.5], [54.3, 14.5]] }, { name: "Naturschutzgebiet Kadetrinne", poly: [[54.4, 11.9], [54.62, 12.0], [54.66, 12.5], [54.45, 12.45]] }],
  },
  {
    id: "land", name: "Mecklenburg-Vorpommern", wo: "an Land in Mecklenburg-Vorpommern", staat: "Deutschland", landId: "276", typ: "land", mitte: [53.65, 13.0], zoom: 30,
    zone: [[53.35, 12.2], [53.35, 13.8], [53.95, 13.8], [53.95, 12.2]],
    raster: { la0: 53.35, la1: 53.95, lo0: 12.2, lo1: 13.8, dLat: 0.01, dLon: 0.016 },
    anschluss: [[53.63, 12.98], [53.85, 13.12], [53.48, 12.4]], windErsatz: 7.6, mwStandard: 120,
    inBetrieb: [], vergeben: [], ersatzSchiff: [], ersatzSchutz: [{ name: "Müritz-Nationalpark (Teil)", poly: [[53.35, 12.85], [53.45, 12.85], [53.45, 13.25], [53.35, 13.25]] }],
  },
  {
    id: "usa", name: "US-Ostküste", wo: "vor der US-Ostküste bei New York und New Jersey", staat: "USA", landId: "840", typ: "see", mitte: [39.7, -73.2], zoom: 22,
    zone: [[38.75, -74.55], [39.3, -74.25], [39.8, -73.95], [40.35, -73.78], [40.52, -73.3], [40.62, -72.5], [40.72, -71.95], [40.2, -71.95], [39.2, -72.65], [38.6, -73.6], [38.6, -74.6]],
    raster: { la0: 38.55, la1: 40.8, lo0: -74.65, lo1: -71.9, dLat: 0.03, dLon: 0.04 },
    tiefe: [20, 60], anschluss: [[39.36, -74.43], [40.58, -73.65], [39.8, -74.15]], windErsatz: 9.2, mwStandard: 1000,
    inBetrieb: [],
    vergeben: [
      { id: "Empire Wind (Pacht)", poly: [[40.12, -73.5], [40.32, -73.5], [40.32, -73.12], [40.12, -73.12]] },
      { id: "Atlantic Shores (Pacht)", poly: [[39.15, -74.12], [39.5, -74.02], [39.45, -73.75], [39.1, -73.88]] },
      { id: "Ocean Wind (Pacht)", poly: [[38.9, -74.3], [39.2, -74.15], [39.12, -73.95], [38.85, -74.1]] },
      { id: "NY-Bight-Pachtflächen", poly: [[39.55, -73.1], [40.05, -72.8], [39.9, -72.45], [39.4, -72.75]] },
    ],
    ersatzSchiff: [{ name: "Verkehrstrennungsgebiet New York – Barnegat", linie: [[40.45, -73.82], [40.1, -73.6], [39.75, -73.4]], breite: 4 }, { name: "Verkehrstrennungsgebiet New York – Nantucket", linie: [[40.45, -73.82], [40.4, -73.0], [40.45, -72.0]], breite: 4 }, { name: "Verkehrstrennungsgebiet New York – Hudson Canyon", linie: [[40.45, -73.82], [40.05, -73.05], [39.65, -72.5]], breite: 4 }],
    ersatzSchutz: [],
  },
];

/** Welche Gebiete meint der Satz? Ohne Angabe alle, „in Deutschland“ nur die deutschen. */
export function regionenAusSatz(t) {
  const s = String(t || "").toLowerCase();
  const ids = [];
  if (/nordsee/.test(s)) ids.push("nordsee");
  if (/ostsee/.test(s)) ids.push("ostsee");
  if (/\b(usa|amerika|vereinigten staaten|us ?küste|us ?kueste|new york|new jersey)\b/.test(s)) ids.push("usa");
  if (/\b(an land|onshore|auf dem land|mecklenburg|vorpommern|binnenland)\b/.test(s)) ids.push("land");
  if (ids.length) return ids;
  if (/\bdeutschland\b|\bdeutsch/.test(s)) return /offshore|auf see|im meer/.test(s) ? ["nordsee", "ostsee"] : ["nordsee", "ostsee", "land"];
  if (/offshore|auf see|im meer/.test(s)) return ["nordsee", "ostsee", "usa"];
  return REGIONEN.map((r) => r.id);
}

// ---------------------------------------------------------------- Geometrie
function innen([x, y], P) {
  let a = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [xi, yi] = P[i], [xj, yj] = P[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) a = !a;
  }
  return a;
}
function abstandLinie([x, y], L) {
  let m = Infinity;
  for (let i = 1; i < L.length; i++) {
    const [ax, ay] = L[i - 1], [bx, by] = L[i], dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    m = Math.min(m, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  }
  return m;
}
const bboxVon = (P) => P.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]);

// ---------------------------------------------------------------- Öffentliche Daten
const OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter"];
async function overpassAbruf(holen, UA, q) {
  let letzter = null;
  for (const url of OVERPASS) {
    try {
      const r = await holen(url, { method: "POST", headers: { ...UA, "Content-Type": "application/x-www-form-urlencoded" }, body: "data=" + encodeURIComponent(q), signal: AbortSignal.timeout(50000) });
      if (!r.ok) throw new Error(`Overpass ${r.status}`);
      return await r.json();
    } catch (e) { letzter = e; }
  }
  throw letzter || new Error("Overpass");
}

// See: wie in der Nordsee (Windräder, Parks, Schifffahrt, Schutz, Kabel) mit Umrissen
async function osmSee(R, holen, UA) {
  const r = R.raster, bb = `${r.la0},${r.lo0},${r.la1},${r.lo1}`;
  const q = `[out:json][timeout:60];(
    node["generator:source"="wind"](${bb});
    nwr["power"="plant"]["plant:source"="wind"](${bb});
    way["seamark:type"~"separation_zone|separation_lane|separation_boundary|separation_line|fairway|separation_roundabout"](${bb});
    nwr["boundary"="protected_area"](${bb});
    way["power"="cable"]["location"~"underwater|submarine"](${bb});
    way["submarine"="yes"](${bb});
    way["man_made"="pipeline"]["location"~"underwater|submarine"](${bb});
  );out geom;`;
  const j = await overpassAbruf(holen, UA, q);
  const aus = { anlagen: [], parks: [], schifffahrt: [], schutz: [], kabel: [] };
  const geo = (g) => (g || []).map((p) => [p.lat, p.lon]);
  for (const e of j.elements || []) {
    const t = e.tags || {};
    if (e.type === "node" && t["generator:source"] === "wind") { aus.anlagen.push([e.lat, e.lon]); continue; }
    let polys = [], linie = null;
    if (e.type === "way") { const g = geo(e.geometry); const zu = g.length > 3 && g[0][0] === g[g.length - 1][0] && g[0][1] === g[g.length - 1][1]; if (zu) polys = [g]; else linie = g; }
    else if (e.type === "relation") polys = (e.members || []).filter((m) => m.type === "way" && m.role !== "inner" && m.geometry?.length > 3).map((m) => geo(m.geometry));
    else continue;
    const name = t.name || t["seamark:name"] || "";
    if (t.power === "plant") polys.forEach((p) => aus.parks.push({ name, poly: p }));
    else if (t["seamark:type"]) { polys.forEach((p) => aus.schifffahrt.push({ name, poly: p, breite: 1 })); if (linie) aus.schifffahrt.push({ name, linie, breite: 1.5 }); }
    else if (t.boundary === "protected_area") polys.forEach((p) => aus.schutz.push({ name, poly: p }));
    else if (linie) aus.kabel.push({ name, linie, breite: 0.5 });
  }
  return { ...aus, quelle: "OpenStreetMap (live über Overpass)" };
}

// Land: Wohnbebauung, Orte, Wald, Wasser, Schutzgebiete, Militär (als Begrenzungsrechtecke), Windräder, Umspannwerke
async function osmLand(R, holen, UA) {
  const r = R.raster, bb = `${r.la0},${r.lo0},${r.la1},${r.lo1}`;
  const q = `[out:json][timeout:90];(
    way["landuse"~"^(residential|industrial|commercial|military)$"](${bb});
    way["landuse"="forest"](${bb});way["natural"~"^(wood|water|wetland)$"](${bb});
    relation["natural"="water"](${bb});
    way["leisure"="nature_reserve"](${bb});relation["leisure"="nature_reserve"](${bb});
    relation["boundary"~"^(protected_area|national_park)$"]["protect_class"~"^(1|1a|1b|2|4)$"](${bb});
    way["aeroway"="aerodrome"](${bb});
  );out bb tags;
  node["place"~"^(city|town|village|hamlet|isolated_dwelling)$"](${bb});out;
  node["generator:source"="wind"](${bb});out;
  (node["power"="substation"](${bb});way["power"="substation"](${bb}););out center tags;`;
  const j = await overpassAbruf(holen, UA, q);
  const aus = { anlagen: [], wohn: [], orte: [], wald: [], wasser: [], schutz: [], umspann: [] };
  for (const e of j.elements || []) {
    const t = e.tags || {};
    if (e.type === "node" && t["generator:source"] === "wind") { aus.anlagen.push([e.lat, e.lon]); continue; }
    if (t.power === "substation") { const c = e.center || e; if (Number.isFinite(c.lat)) aus.umspann.push([c.lat, c.lon, parseInt(String(t.voltage || "0").split(";")[0], 10) || 0]); continue; }
    if (e.type === "node" && t.place) { aus.orte.push({ lat: e.lat, lon: e.lon, art: t.place, name: t.name || "" }); continue; }
    const b = e.bounds;
    if (!b) continue;
    const box = [b.minlat, b.minlon, b.maxlat, b.maxlon];
    if (/^(residential|industrial|commercial)$/.test(t.landuse || "")) aus.wohn.push(box);
    else if (t.landuse === "military" || t.aeroway) aus.schutz.push(box);
    else if (t.landuse === "forest" || t.natural === "wood") aus.wald.push(box);
    else if (t.natural === "water" || t.natural === "wetland") aus.wasser.push(box);
    else aus.schutz.push(box);
  }
  if (aus.orte.length < 20) throw new Error("zu wenig Daten");
  return { ...aus, quelle: "OpenStreetMap (live über Overpass)" };
}

// Wind an 12 Stützpunkten im Gebiet (Open-Meteo, ein Aufruf), auf Nabenhöhe hochgerechnet
async function windStuetzen(R, holen, UA, A) {
  const r = R.raster, pkt = [];
  for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) pkt.push([r.la0 + (r.la1 - r.la0) * (i + 0.5) / 4, r.lo0 + (r.lo1 - r.lo0) * (k + 0.5) / 3]);
  const alpha = R.typ === "land" ? 0.2 : 0.11; // Höhenprofil: über Land rauer
  const hoch = (A.nabe / 100) ** alpha;
  try {
    const u = `https://archive-api.open-meteo.com/v1/archive?latitude=${pkt.map((p) => p[0].toFixed(3)).join(",")}&longitude=${pkt.map((p) => p[1].toFixed(3)).join(",")}&start_date=2024-01-01&end_date=2024-12-31&hourly=wind_speed_100m&wind_speed_unit=ms`;
    const res = await holen(u, { headers: UA, signal: AbortSignal.timeout(25000) });
    const j = await res.json();
    const arr = Array.isArray(j) ? j : [j];
    const aus = arr.map((x, i) => {
      const v = (x?.hourly?.wind_speed_100m || []).filter(Number.isFinite);
      return v.length > 8000 ? { lat: pkt[i][0], lon: pkt[i][1], v: (v.reduce((s, a) => s + a, 0) / v.length) * hoch } : null;
    }).filter(Boolean);
    if (aus.length >= 6) return { punkte: aus, quelle: "Open-Meteo (ERA5), Windjahr 2024, 12 Stützpunkte" };
  } catch { /* ohne Netz */ }
  return { punkte: pkt.map(([lat, lon]) => ({ lat, lon, v: R.windErsatz + 0.15 * (lat - R.mitte[0]) })), quelle: "Windatlas-Mittelwert des Gebiets (Ersatz)" };
}

function kapazitaet(vMittel, A) {
  const k = 2.1, Aw = vMittel / 0.8857;
  let e = 0;
  for (let v = 0.25; v < 32; v += 0.5) e += (k / Aw) * (v / Aw) ** (k - 1) * Math.exp(-((v / Aw) ** k)) * 0.5 * leistung(v, A);
  return e / A.mw;
}

// ---------------------------------------------------------------- Ein Gebiet prüfen
const cache = new Map(); // Gebiet → Ergebnis (6 h), Gebiete ändern sich nicht minütlich
/**
 * Prüft ein Gebiet (nicht die Nordsee – die hat ihre eigene, ausführlichere Suche in flaechensuche.js).
 * deps: { holen, UA, hoehe(lat, lon, z), anlageSee }
 */
export async function pruefeGebiet(R, mw, deps) {
  const schluessel = `${R.id}:${mw}`;
  const alt = cache.get(schluessel);
  if (alt && Date.now() - alt.t < 6 * 3600e3) return alt.d;
  const { holen, UA, hoehe } = deps;
  const A = R.typ === "land" ? ANLAGE_LAND : deps.anlageSee;
  const r = R.raster, lat0 = (r.la0 + r.la1) / 2, lon0 = (r.lo0 + r.lo1) / 2;
  const MX = 111.32 * Math.cos(lat0 * RAD), MY = 110.574;
  const km = ([la, lo]) => [(lo - lon0) * MX, (la - lat0) * MY];
  const zone = R.zone.map(km);

  let aus, ersatz = false;
  try { aus = R.typ === "land" ? await osmLand(R, holen, UA) : await osmSee(R, holen, UA); }
  catch {
    ersatz = true;
    aus = R.typ === "land"
      ? { anlagen: [], wohn: [], orte: [], wald: [], wasser: [], schutz: R.ersatzSchutz.map((s) => bboxGrad(s.poly)), umspann: R.anschluss.map(([a, b]) => [a, b, 110000]), quelle: "Kartenstand (vereinfacht), OpenStreetMap gerade nicht erreichbar" }
      : { anlagen: [], parks: R.inBetrieb.map(([name, lat, lon]) => ({ name, punkt: [lat, lon], radius: 4 })), schifffahrt: R.ersatzSchiff, schutz: R.ersatzSchutz, kabel: [], quelle: "Seekarten-Stand (vereinfacht), OpenStreetMap gerade nicht erreichbar" };
  }
  const wind = await windStuetzen(R, holen, UA, A);
  const windAn = (lat, lon) => { let s = 0, g = 0; for (const p of wind.punkte) { const d = Math.hypot((lat - p.lat) * MY, (lon - p.lon) * MX) + 1, w = 1 / d ** 2; s += w * p.v; g += w; } return s / g; };

  const zeilen = Math.round((r.la1 - r.la0) / r.dLat), spalten = Math.round((r.lo1 - r.lo0) / r.dLon);
  const gitter = [], zellen = [];
  const zaehl = R.typ === "land"
    ? { felder: 0, parks: 0, wohn: 0, wald: 0, wasser: 0, schutz: 0, hang: 0, frei: 0 }
    : { felder: 0, flach: 0, tief: 0, parks: 0, schifffahrt: 0, schutz: 0, kabel: 0, frei: 0 };

  if (R.typ === "land") {
    // Abstände: 1.000 m zu Wohngebieten und Orten (Dörfer, Städte), 600 m zu Weilern/Einzelhäusern, 3 Rotordurchmesser zu bestehenden Anlagen
    const imBox = (p, b, randKm) => { const a = km([b[0], b[1]]), c = km([b[2], b[3]]); return p[0] >= a[0] - randKm && p[0] <= c[0] + randKm && p[1] >= a[1] - randKm && p[1] <= c[1] + randKm; };
    const orte = aus.orte.map((o) => ({ p: km([o.lat, o.lon]), r: /^(city|town)$/.test(o.art) ? 2.2 : o.art === "village" ? 1.4 : 0.6 }));
    const anl = aus.anlagen.map(km), abstandAnl = (3 * A.rotor) / 1000;
    for (let zi = 0; zi < zeilen; zi++) {
      const reihe = [];
      for (let si = 0; si < spalten; si++) {
        const lat = r.la0 + (zi + 0.5) * r.dLat, lon = r.lo0 + (si + 0.5) * r.dLon, p = km([lat, lon]);
        if (!innen(p, zone)) { reihe.push(null); continue; }
        zaehl.felder++;
        const z = { lat, lon, zi, si, grund: "" };
        if (anl.some((a) => Math.hypot(a[0] - p[0], a[1] - p[1]) < abstandAnl)) z.grund = "parks";
        else if (aus.wohn.some((b) => imBox(p, b, 1.0)) || orte.some((o) => Math.hypot(o.p[0] - p[0], o.p[1] - p[1]) < o.r)) z.grund = "wohn";
        else if (aus.schutz.some((b) => imBox(p, b, 0.2))) z.grund = "schutz";
        else if (aus.wasser.some((b) => imBox(p, b, 0.05))) z.grund = "wasser";
        else if (aus.wald.some((b) => imBox(p, b, 0))) z.grund = "wald";
        zellen.push(z); reihe.push(z);
      }
      gitter.push(reihe);
    }
  } else {
    const anl = aus.anlagen.map(km);
    const mitBox = (o) => ({ ...o, poly: o.poly.map(km), b: bboxVon(o.poly.map(km)) });
    const parks = [
      ...aus.parks.map((p) => (p.poly ? mitBox({ name: p.name, poly: p.poly }) : { name: p.name, punkt: km(p.punkt), radius: p.radius })),
      ...R.vergeben.map((f) => mitBox({ name: f.id, poly: f.poly })),
    ];
    const schiff = aus.schifffahrt.map((s) => (s.poly ? mitBox(s) : { ...s, linie: s.linie.map(km) }));
    const schutz = aus.schutz.map(mitBox), kabel = aus.kabel.map((k) => ({ ...k, linie: k.linie.map(km) }));
    const inPoly = (p, o, rand = 0) => p[0] >= o.b[0] - rand && p[0] <= o.b[2] + rand && p[1] >= o.b[1] - rand && p[1] <= o.b[3] + rand && (innen(p, o.poly) || (rand > 0 && abstandLinie(p, [...o.poly, o.poly[0]]) < rand));
    for (let zi = 0; zi < zeilen; zi++) {
      const reihe = [];
      for (let si = 0; si < spalten; si++) {
        const lat = r.la0 + (zi + 0.5) * r.dLat, lon = r.lo0 + (si + 0.5) * r.dLon, p = km([lat, lon]);
        if (!innen(p, zone)) { reihe.push(null); continue; }
        zaehl.felder++;
        const z = { lat, lon, zi, si, grund: "" };
        if (anl.some((a) => Math.hypot(a[0] - p[0], a[1] - p[1]) < 2) || parks.some((o) => (o.poly ? inPoly(p, o, 1.2) : Math.hypot(o.punkt[0] - p[0], o.punkt[1] - p[1]) < o.radius))) z.grund = "parks";
        else if (schiff.some((s) => (s.poly ? inPoly(p, s, s.breite) : abstandLinie(p, s.linie) < s.breite))) z.grund = "schifffahrt";
        else if (schutz.some((o) => inPoly(p, o))) z.grund = "schutz";
        else if (kabel.some((k) => abstandLinie(p, k.linie) < k.breite)) z.grund = "kabel";
        zellen.push(z); reihe.push(z);
      }
      gitter.push(reihe);
    }
  }

  // Tiefe bzw. Gelände (echte Höhenkacheln). See: Zoom 8; Land: Zoom 11 mit Hangneigung aus ±400 m.
  let hoeheEcht = 0;
  for (const z of zellen) {
    if (z.grund) continue;
    try {
      if (R.typ === "land") {
        const zz = 11, h = await hoehe(z.lat, z.lon, zz);
        const dLa = 0.4 / 110.574, dLo = 0.4 / (111.32 * Math.cos(z.lat * RAD));
        const [n, s, o, w] = await Promise.all([hoehe(z.lat + dLa, z.lon, zz), hoehe(z.lat - dLa, z.lon, zz), hoehe(z.lat, z.lon + dLo, zz), hoehe(z.lat, z.lon - dLo, zz)]);
        z.hoehe = Math.round(h); z.hang = Math.hypot(n - s, o - w) / 800 * 100; hoeheEcht++;
        if (h < 0.5) z.grund = "wasser"; else if (z.hang > 12) z.grund = "hang";
      } else {
        z.tiefe = Math.round(-(await hoehe(z.lat, z.lon, 8))); hoeheEcht++;
        if (z.tiefe < R.tiefe[0]) z.grund = "flach"; else if (z.tiefe > R.tiefe[1]) z.grund = "tief";
      }
    } catch {
      if (R.typ === "land") { z.hoehe = 40; z.hang = 1; } else z.tiefe = Math.round((R.tiefe[0] + R.tiefe[1]) / 2);
    }
  }
  for (const z of zellen) zaehl[z.grund || "frei"]++;

  // Strompreis je freiem Feld (ct/kWh, vereinfacht: Investition × Annuität + Betrieb, geteilt durch Ertrag)
  const ann = (0.06 * 1.06 ** 25) / (1.06 ** 25 - 1);
  const netz = R.typ === "land" && aus.umspann.length ? aus.umspann.filter((u) => u[2] >= 110000 || !u[2]).map(([a, b]) => [a, b]) : R.anschluss;
  const netzKm = netz.map(km);
  for (const z of zellen) {
    if (z.grund) continue;
    const p = km([z.lat, z.lon]);
    z.wind = windAn(z.lat, z.lon);
    z.cf = kapazitaet(z.wind, A) * 0.88 * 0.92;
    z.netz = Math.min(...netzKm.map((a) => Math.hypot(a[0] - p[0], a[1] - p[1])));
    const capexMW = R.typ === "land" ? 1.55 + 0.0006 * z.netz : 2.94 + 0.006 * Math.max(0, z.tiefe - 30) + 0.0022 * z.netz;
    const opex = R.typ === "land" ? 0.045 : 0.075;
    z.ct = ((capexMW * ann + opex) * 1e6) / (z.cf * 8760 * 1000) * 100;
  }

  // Kompaktes freies Rechteck mit genug Fläche (See 9 MW/km², Land 6 MW/km²)
  const zelleKm2 = r.dLat * MY * r.dLon * MX;
  const dichte = R.typ === "land" ? 6 : 9;
  const noetig = Math.max(4, Math.ceil(mw / dichte / zelleKm2));
  let best = null, rechtecke = 0;
  for (let h = 2; h <= noetig; h++) {
    const w = Math.ceil(noetig / h);
    const seiteA = h * r.dLat * MY, seiteB = w * r.dLon * MX;
    if (Math.max(seiteA, seiteB) / Math.min(seiteA, seiteB) > 2.2) continue;
    for (let zi = 0; zi + h <= zeilen; zi++) for (let si = 0; si + w <= spalten; si++) {
      let summe = 0, ok = true;
      for (let a = 0; a < h && ok; a++) for (let b = 0; b < w; b++) { const z = gitter[zi + a][si + b]; if (!z || z.grund) { ok = false; break; } summe += z.ct; }
      if (!ok) continue;
      rechtecke++;
      const ct = summe / (h * w);
      if (!best || ct < best.ct) best = { zi, si, h, w, ct };
    }
  }
  const grundlage = {
    region: regionInfo(R), anlage: A, ersatz,
    zaehl, rechtecke, anlagenGezaehlt: aus.anlagen.length, parksGezaehlt: (aus.parks || []).length,
    zellen: zellen.map((z) => [Number(z.lat.toFixed(3)), Number(z.lon.toFixed(3)), z.grund || "frei"]),
    raster: r, quellen: { ausschluss: aus.quelle, wind: wind.quelle, hoehe: hoeheEcht ? "AWS Terrain Tiles (GEBCO/ETOPO/SRTM)" : "Ersatz" },
  };
  let d;
  if (!best) d = { frei: false, region: regionInfo(R), suche: grundlage };
  else {
    const la0 = r.la0 + best.zi * r.dLat, lo0 = r.lo0 + best.si * r.dLon, la1 = la0 + best.h * r.dLat, lo1 = lo0 + best.w * r.dLon;
    const gew = [];
    for (let a = 0; a < best.h; a++) for (let b = 0; b < best.w; b++) gew.push(gitter[best.zi + a][best.si + b]);
    const mittel = (f) => gew.reduce((s, z) => s + (z[f] || 0), 0) / gew.length;
    const ns = la0 >= 0 ? "N" : "S", ow = lo0 >= 0 ? "O" : "W";
    d = {
      frei: true, region: regionInfo(R),
      id: `Freifeld ${Math.abs(la0).toFixed(1).replace(".", ",")}° ${ns} ${Math.abs(lo0).toFixed(1).replace(".", ",")}° ${ow}`,
      mw, stand: "frei", poly: [[la0, lo0], [la0, lo1], [la1, lo1], [la1, lo0]],
      suche: { ...grundlage, wind: mittel("wind"), tiefe: R.typ === "land" ? null : mittel("tiefe"), hoehe: R.typ === "land" ? mittel("hoehe") : null, kueste: mittel("netz"), ct: best.ct, km2: gew.length * zelleKm2 },
    };
  }
  cache.set(schluessel, { t: Date.now(), d });
  return d;
}
function bboxGrad(poly) { const la = poly.map((p) => p[0]), lo = poly.map((p) => p[1]); return [Math.min(...la), Math.min(...lo), Math.max(...la), Math.max(...lo)]; }
export function regionInfo(R) { return { id: R.id, name: R.name, wo: R.wo, staat: R.staat, landId: R.landId, typ: R.typ, mitte: R.mitte, zoom: R.zoom, zone: R.zone || null, raster: R.raster || null }; }
export const region = (id) => REGIONEN.find((r) => r.id === id) || null;
/** Nur für Tests. */
export function _leereCache() { cache.clear(); }
