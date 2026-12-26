// F.R.Ai.D.A.Y Freie-Flächen-Suche für Offshore-Windparks (v13.0.0) – Kevin: „guck, wo wirklich noch Platz wäre“.
// Die deutsche Nordsee (AWZ, ausschließliche Wirtschaftszone) wird in Felder von etwa 3 × 3 km geteilt. Jedes Feld wird geprüft:
//   • Wassertiefe   – echte Tiefen aus den freien Höhen-/Tiefenkacheln (AWS Terrain Tiles, aus GEBCO/ETOPO); Monopile 20–60 m
//   • Windparks     – bestehende Anlagen und Parks aus OpenStreetMap (live über Overpass) + vergebene Flächen (FEP, BSH)
//   • Schifffahrt   – Verkehrstrennungsgebiete und Fahrwasser aus OpenStreetMap (Seezeichen-Daten, seamark:type)
//   • Schutzgebiete – Natura-2000- und Naturschutzgebiete aus OpenStreetMap (boundary=protected_area)
//   • Kabel/Leitungen – Seekabel und Pipelines aus OpenStreetMap (Abstand 500 m)
//   • Wind          – echtes Windjahr 2024 (Open-Meteo, ERA5, 100 m) an 12 Stützpunkten, dazwischen gewichtet gemittelt
// Danach wird für jedes freie Rechteck aus Feldern, das groß genug ist, der Stromgestehungs-Preis geschätzt
// (Ertrag aus Wind, Kosten aus Tiefe und Kabelweg zur Küste) und das günstigste genommen.
// Ohne Netz: bekannte Parks, vergebene Flächen, vereinfachte Schifffahrtswege und Schutzgebiete aus den Seekarten.

const RAD = Math.PI / 180;
const LAT0 = 54.6, MX = 111.32 * Math.cos(LAT0 * RAD), MY = 110.574; // km je Grad
const km = ([la, lo]) => [(lo - 6) * MX, (la - LAT0) * MY];

// Deutsche AWZ in der Nordsee (vereinfacht, mit „Entenschnabel“), außerhalb der 12-Seemeilen-Zone
export const AWZ_NORDSEE = [[53.83, 6.33], [54.02, 6.02], [54.25, 5.55], [54.62, 4.95], [55.08, 4.3], [55.62, 3.38], [55.9, 3.38], [55.78, 4.55],
  [55.55, 5.25], [55.35, 5.85], [55.2, 6.7], [55.1, 7.45], [54.95, 7.55], [54.72, 7.45], [54.42, 7.35], [54.2, 7.45], [54.0, 7.3], [53.9, 6.95], [53.85, 6.6]];

// Ersatz ohne Netz (Seekarten, stark vereinfacht)
const ERSATZ_SCHIFFFAHRT = [
  { name: "Verkehrstrennungsgebiet Terschelling–German Bight", linie: [[53.82, 5.0], [53.88, 6.0], [53.93, 6.7], [54.0, 7.4]], breite: 4 },
  { name: "Verkehrstrennungsgebiet German Bight Western Approach", linie: [[54.05, 4.6], [54.12, 5.5], [54.18, 6.3], [54.17, 7.2]], breite: 4 },
  { name: "Tiefwasserweg Jade/Elbe", linie: [[54.0, 7.4], [54.1, 7.75], [54.0, 8.1]], breite: 3 },
];
const ERSATZ_SCHUTZ = [
  { name: "Naturschutzgebiet Doggerbank", poly: [[55.4, 3.38], [55.9, 3.38], [55.75, 4.35], [55.45, 4.4]] },
  { name: "Naturschutzgebiet Sylter Außenriff – Östliche Deutsche Bucht", poly: [[54.45, 7.0], [55.3, 6.95], [55.25, 7.9], [54.45, 7.9]] },
  { name: "Naturschutzgebiet Borkum Riffgrund", poly: [[53.85, 6.05], [54.15, 6.1], [54.12, 6.8], [53.88, 6.75]] },
];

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
const bbox = (P) => P.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]);

// Ringe aus den Außen-Wegen einer Relation zusammensetzen
function ringe(wege) {
  const offen = wege.filter((w) => w.length > 1).map((w) => w.slice());
  const fertig = [];
  const gleich = (a, b) => Math.abs(a[0] - b[0]) < 1e-7 && Math.abs(a[1] - b[1]) < 1e-7;
  while (offen.length) {
    let r = offen.shift();
    let weiter = true;
    while (!gleich(r[0], r[r.length - 1]) && weiter) {
      weiter = false;
      for (let i = 0; i < offen.length; i++) {
        const w = offen[i];
        if (gleich(r[r.length - 1], w[0])) r = r.concat(w.slice(1));
        else if (gleich(r[r.length - 1], w[w.length - 1])) r = r.concat(w.slice(0, -1).reverse());
        else continue;
        offen.splice(i, 1); weiter = true; break;
      }
    }
    if (r.length > 3) fertig.push(r);
  }
  return fertig;
}

/** Ausschlüsse aus OpenStreetMap (live). Ergebnis in Grad [lat, lon]. */
async function ausOSM(holen, UA) {
  const bb = "53.6,3.3,56.0,8.2";
  const q = `[out:json][timeout:60];(
    node["generator:source"="wind"](${bb});
    nwr["power"="plant"]["plant:source"="wind"](${bb});
    way["seamark:type"~"separation_zone|separation_lane|separation_boundary|separation_line|fairway|separation_roundabout"](${bb});
    nwr["boundary"="protected_area"](${bb});
    way["power"="cable"]["location"~"underwater|submarine"](${bb});
    way["submarine"="yes"](${bb});
    way["man_made"="pipeline"]["location"~"underwater|submarine"](${bb});
  );out geom;`;
  const r = await holen("https://overpass-api.de/api/interpreter", { method: "POST", headers: { ...UA, "Content-Type": "application/x-www-form-urlencoded" }, body: "data=" + encodeURIComponent(q), signal: AbortSignal.timeout(45000) });
  if (!r.ok) throw new Error(`Overpass ${r.status}`);
  const j = await r.json();
  const aus = { anlagen: [], parks: [], schifffahrt: [], schutz: [], kabel: [] };
  const geo = (g) => (g || []).map((p) => [p.lat, p.lon]);
  for (const e of j.elements || []) {
    const t = e.tags || {};
    if (e.type === "node" && t["generator:source"] === "wind") { aus.anlagen.push([e.lat, e.lon]); continue; }
    let polys = [], linie = null;
    if (e.type === "way") { const g = geo(e.geometry); const zu = g.length > 3 && g[0][0] === g[g.length - 1][0] && g[0][1] === g[g.length - 1][1]; if (zu) polys = [g]; else linie = g; }
    else if (e.type === "relation") polys = ringe((e.members || []).filter((m) => m.type === "way" && m.role !== "inner").map((m) => geo(m.geometry)));
    else continue;
    const name = t.name || t["seamark:name"] || "";
    if (t.power === "plant") polys.forEach((p) => aus.parks.push({ name, poly: p }));
    else if (t["seamark:type"]) { polys.forEach((p) => aus.schifffahrt.push({ name, poly: p, breite: 1 })); if (linie) aus.schifffahrt.push({ name, linie, breite: 1.5 }); }
    else if (t.boundary === "protected_area") polys.forEach((p) => aus.schutz.push({ name, poly: p }));
    else if (linie) aus.kabel.push({ name, linie, breite: 0.5 });
  }
  if (aus.anlagen.length + aus.parks.length < 50) throw new Error("zu wenig Daten");
  return { ...aus, quelle: "OpenStreetMap (live über Overpass)" };
}

function ersatz(inBetrieb) {
  return {
    anlagen: [], parks: inBetrieb.map(([name, lat, lon]) => ({ name, punkt: [lat, lon], radius: 5 })),
    schifffahrt: ERSATZ_SCHIFFFAHRT, schutz: ERSATZ_SCHUTZ, kabel: [],
    quelle: "Seekarten-Stand (vereinfacht), OpenStreetMap gerade nicht erreichbar",
  };
}

/** Wind an 12 Stützpunkten (ein Aufruf bei Open-Meteo für alle). Ergebnis: [{lat, lon, v}] in 150 m. */
async function windStuetzen(holen, UA, nabe) {
  const pkt = [];
  for (const la of [54.0, 54.6, 55.2, 55.8]) for (const lo of [4.0, 5.5, 7.0]) pkt.push([la, lo]);
  const u = `https://archive-api.open-meteo.com/v1/archive?latitude=${pkt.map((p) => p[0]).join(",")}&longitude=${pkt.map((p) => p[1]).join(",")}&start_date=2024-01-01&end_date=2024-12-31&hourly=wind_speed_100m&wind_speed_unit=ms`;
  const hoch = (nabe / 100) ** 0.11;
  try {
    const r = await holen(u, { headers: UA, signal: AbortSignal.timeout(25000) });
    const j = await r.json();
    const arr = Array.isArray(j) ? j : [j];
    const aus = arr.map((x, i) => {
      const v = (x?.hourly?.wind_speed_100m || []).filter(Number.isFinite);
      return v.length > 8000 ? { lat: pkt[i][0], lon: pkt[i][1], v: (v.reduce((s, a) => s + a, 0) / v.length) * hoch } : null;
    }).filter(Boolean);
    if (aus.length >= 6) return { punkte: aus, quelle: "Open-Meteo (ERA5), Windjahr 2024, 12 Stützpunkte" };
  } catch { /* ohne Netz */ }
  // Ersatz: Mittelwerte aus dem Windatlas der Deutschen Bucht (nimmt nach Nordwest zu)
  return { punkte: pkt.map(([lat, lon]) => ({ lat, lon, v: (9.9 + 0.32 * (lat - 54) + 0.12 * (7 - lon)) * hoch })), quelle: "Windatlas-Mittelwerte (Ersatz)" };
}
function windAn(lat, lon, W) {
  let s = 0, g = 0;
  for (const p of W.punkte) { const d = Math.hypot((lat - p.lat) * MY, (lon - p.lon) * MX) + 1; const w = 1 / d ** 2; s += w * p.v; g += w; }
  return s / g;
}

// Kapazitätsfaktor aus mittlerem Wind (Weibull k = 2,2) und Leistungskurve
function kapazitaet(vMittel, leistungMW, mw) {
  const k = 2.2, A = vMittel / 0.8857; // Γ(1 + 1/2,2) ≈ 0,8857
  let e = 0;
  for (let v = 0.25; v < 32; v += 0.5) e += (k / A) * (v / A) ** (k - 1) * Math.exp(-((v / A) ** k)) * 0.5 * leistungMW(v);
  return e / mw;
}
// Netzanschluss-Punkte an der Küste (Konverter/Umspannwerke an Land, öffentlich)
const ANSCHLUSS = [[53.36, 7.2], [53.7, 7.15], [54.03, 8.85], [53.55, 8.1]];

/**
 * Sucht die beste freie Fläche für `mw` Megawatt.
 * deps: { holen, UA, hoehe(lat, lon, z), leistungMW(v), anlage, vergeben: [{id, poly}], inBetrieb: [[name, lat, lon]] }
 */
export async function freieFlaeche(mw, deps) {
  const { holen, UA, hoehe, leistungMW, anlage, vergeben, inBetrieb } = deps;
  const [aus, wind] = await Promise.all([ausOSM(holen, UA).catch(() => ersatz(inBetrieb)), windStuetzen(holen, UA, anlage.nabe)]);
  // alles in km umrechnen
  const AWZ = AWZ_NORDSEE.map(km);
  const anl = aus.anlagen.map(km);
  const parks = [
    ...aus.parks.map((p) => (p.poly ? { name: p.name, poly: p.poly.map(km), b: bbox(p.poly.map(km)) } : { name: p.name, punkt: km(p.punkt), radius: p.radius })),
    ...vergeben.map((f) => ({ name: `Fläche ${f.id} (vergeben)`, poly: f.poly.map(km), b: bbox(f.poly.map(km)) })),
  ];
  const schiff = aus.schifffahrt.map((s) => (s.poly ? { name: s.name, poly: s.poly.map(km), b: bbox(s.poly.map(km)), breite: s.breite } : { name: s.name, linie: s.linie.map(km), breite: s.breite }));
  const schutz = aus.schutz.map((s) => ({ name: s.name, poly: s.poly.map(km), b: bbox(s.poly.map(km)) }));
  const kabel = aus.kabel.map((k) => ({ name: k.name, linie: k.linie.map(km), breite: k.breite }));
  const inPoly = (p, o, rand = 0) => p[0] >= o.b[0] - rand && p[0] <= o.b[2] + rand && p[1] >= o.b[1] - rand && p[1] <= o.b[3] + rand && (innen(p, o.poly) || (rand > 0 && abstandLinie(p, [...o.poly, o.poly[0]]) < rand));

  // Raster
  const dLat = 0.03, dLon = 0.05;
  const zellen = [];
  const zaehl = { felder: 0, flach: 0, tief: 0, parks: 0, schifffahrt: 0, schutz: 0, kabel: 0, frei: 0 };
  const zeilen = Math.round((56.0 - 53.8) / dLat), spalten = Math.round((8.0 - 3.3) / dLon);
  const gitter = [];
  for (let zi = 0; zi < zeilen; zi++) {
    const reihe = [];
    for (let si = 0; si < spalten; si++) {
      const lat = 53.8 + (zi + 0.5) * dLat, lon = 3.3 + (si + 0.5) * dLon, p = km([lat, lon]);
      if (!innen(p, AWZ)) { reihe.push(null); continue; }
      zaehl.felder++;
      const z = { lat, lon, zi, si, grund: "" };
      if (anl.some((a) => Math.hypot(a[0] - p[0], a[1] - p[1]) < 2.5) || parks.some((o) => (o.poly ? inPoly(p, o, 1.5) : Math.hypot(o.punkt[0] - p[0], o.punkt[1] - p[1]) < o.radius))) z.grund = "parks";
      else if (schiff.some((s) => (s.poly ? inPoly(p, s, s.breite) : abstandLinie(p, s.linie) < s.breite))) z.grund = "schifffahrt";
      else if (schutz.some((o) => inPoly(p, o))) z.grund = "schutz";
      else if (kabel.some((k) => abstandLinie(p, k.linie) < k.breite)) z.grund = "kabel";
      zellen.push(z); reihe.push(z);
    }
    gitter.push(reihe);
  }
  // Tiefe (nur für Felder ohne anderen Ausschluss, Kacheln Zoom 8 → wenige Abrufe)
  let tiefeEcht = 0;
  for (const z of zellen) {
    if (z.grund) continue;
    try { z.tiefe = Math.round(-(await hoehe(z.lat, z.lon, 8))); tiefeEcht++; } catch { z.tiefe = Math.round(30 + (z.lat - 54) * 9); }
    if (z.tiefe < 20) z.grund = "flach"; else if (z.tiefe > 60) z.grund = "tief";
  }
  for (const z of zellen) zaehl[z.grund || "frei"]++;

  // Bewertung jedes freien Feldes: Stromgestehungs-Preis (ct/kWh, vereinfacht)
  const ann = (0.06 * 1.06 ** 25) / (1.06 ** 25 - 1);
  for (const z of zellen) {
    if (z.grund) continue;
    z.wind = windAn(z.lat, z.lon, wind);
    z.cf = kapazitaet(z.wind, leistungMW, anlage.mw) * 0.88 * 0.92; // Verluste und Windschatten im Park
    z.kueste = Math.min(...ANSCHLUSS.map((a) => Math.hypot(km(a)[0] - km([z.lat, z.lon])[0], km(a)[1] - km([z.lat, z.lon])[1])));
    const capexMW = 2.94 + 0.006 * Math.max(0, z.tiefe - 30) + 0.0022 * z.kueste; // Mio. €/MW: Anlage+Fundament+Netz anteilig
    z.ct = ((capexMW * ann + 0.075) * 1e6) / (z.cf * 8760 * 1000) * 100;
  }

  // Bestes freies Rechteck mit genug Fläche (9 MW je km², wie im Flächenentwicklungsplan üblich)
  const zelleKm2 = dLat * MY * dLon * MX;
  const noetig = Math.ceil(mw / 9 / zelleKm2);
  let best = null, rechtecke = 0;
  for (let h = 2; h <= noetig; h++) {
    const w = Math.ceil(noetig / h);
    const seiteA = h * dLat * MY, seiteB = w * dLon * MX;
    if (Math.max(seiteA, seiteB) / Math.min(seiteA, seiteB) > 2) continue; // kompakt, kein langer Streifen (kürzere Kabel, Vermessung)
    for (let zi = 0; zi + h <= zeilen; zi++) for (let si = 0; si + w <= spalten; si++) {
      let summe = 0, ok = true;
      for (let a = 0; a < h && ok; a++) for (let b = 0; b < w; b++) { const z = gitter[zi + a][si + b]; if (!z || z.grund) { ok = false; break; } summe += z.ct; }
      if (!ok) continue;
      rechtecke++;
      const ct = summe / (h * w);
      if (!best || ct < best.ct) best = { zi, si, h, w, ct };
    }
  }
  if (!best) throw new Error("In der Nordsee ist kein freies Rechteck mehr groß genug.");
  const la0 = 53.8 + best.zi * dLat, lo0 = 3.3 + best.si * dLon, la1 = la0 + best.h * dLat, lo1 = lo0 + best.w * dLon;
  const gew = [];
  for (let a = 0; a < best.h; a++) for (let b = 0; b < best.w; b++) gew.push(gitter[best.zi + a][best.si + b]);
  const mittel = (f) => gew.reduce((s, z) => s + z[f], 0) / gew.length;
  const name = `Freifeld ${la0.toFixed(1).replace(".", ",")}° N ${lo0.toFixed(1).replace(".", ",")}° O`;
  const nah = (aus.parks.find((p) => p.name) || {}).name;
  void nah;
  return {
    id: name, mw, stand: "frei", poly: [[la0, lo0], [la0, lo1], [la1, lo1], [la1, lo0]],
    suche: {
      zaehl, rechtecke, anlagenGezaehlt: aus.anlagen.length, parksGezaehlt: aus.parks.length,
      raster: { la0: 53.8, la1: 56.0, lo0: 3.3, lo1: 8.0, dLat, dLon }, zellen: zellen.map((z) => [Number(z.lat.toFixed(3)), Number(z.lon.toFixed(3)), z.grund || "frei"]),
      wind: mittel("wind"), tiefe: mittel("tiefe"), kueste: mittel("kueste"), ct: best.ct, km2: gew.length * zelleKm2,
      quellen: { ausschluss: aus.quelle, wind: wind.quelle, tiefe: tiefeEcht ? "AWS Terrain Tiles (GEBCO/ETOPO)" : "Ersatz" },
      linien: [...aus.schifffahrt.filter((s) => s.linie).map((s) => s.linie), ...aus.schifffahrt.filter((s) => s.poly).map((s) => s.poly)].slice(0, 80).map((l) => l.filter((_, i) => i % Math.max(1, Math.floor(l.length / 40)) === 0)),
      schutzFlaechen: aus.schutz.slice(0, 40).map((s) => s.poly.filter((_, i) => i % Math.max(1, Math.floor(s.poly.length / 60)) === 0)),
    },
  };
}
