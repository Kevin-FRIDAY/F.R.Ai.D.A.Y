/* FRIDAY · ÜBERWACHUNG — Dashboard-Logik (Vanilla JS, keine Pakete, keine Keys)
   Ehrlichkeitsregel: Jede Anzeige trägt Quelle + Zeitstempel. Nicht angebundene
   Datenbereiche (Flugverkehr, Schiffe, Warnungen, Medien) werden nie simuliert. */
"use strict";

const GIBS_BASIS = "https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi";
const GIBS_WMTS = "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/";

const EBENEN = {
  "gibs-satellit": { name: "Satellit (Blue Marble)", globe: "BlueMarble_NextGeneration", wmts: { layer: "BlueMarble_NextGeneration", matrixSet: "GoogleMapsCompatible_Level8", maxZ: 8, zeit: false } },
  "gibs-truecolor": { name: "Satellit historisch (MODIS True Color)", globe: "MODIS_Terra_CorrectedReflectance_TrueColor", wmts: { layer: "MODIS_Terra_CorrectedReflectance_TrueColor", matrixSet: "GoogleMapsCompatible_Level9", maxZ: 9, zeit: true } },
  "gibs-nacht": { name: "Nachtansicht (Black Marble)", globe: "VIIRS_Black_Marble", wmts: { layer: "VIIRS_Black_Marble", matrixSet: "GoogleMapsCompatible_Level8", maxZ: 8, zeit: false } },
  "osm": { name: "Straßenkarte (OSM)", globe: null, wmts: null, kachel: (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`, maxZ: 19 },
  "topo": { name: "Gelände (OpenTopoMap)", globe: null, wmts: null, kachel: (z, x, y) => `https://a.tile.opentopomap.org/${z}/${x}/${y}.png`, maxZ: 17 }
};

const QUELLEN = [
  { name: "USGS Earthquake Hazards Program", status: "ok", url: "https://earthquake.usgs.gov/", bereich: "Erdbeben", hinweis: "offene Regierungdaten, kein Schlüssel" },
  { name: "Open-Meteo", status: "ok", url: "https://open-meteo.com/", bereich: "Wetter", hinweis: "CC-BY 4.0, kein Schlüssel" },
  { name: "NASA GIBS / Worldview", status: "ok", url: "https://worldview.earthdata.nasa.gov/", bereich: "Satellitenbilder", hinweis: "offene NASA-Daten, kein Schlüssel, inkl. historischer Aufnahmen" },
  { name: "OSM Nominatim", status: "ok", url: "https://nominatim.openstreetmap.org/", bereich: "Suche", hinweis: "max. 1 Anfrage/Sekunde einhalten" },
  { name: "OSM Overpass API", status: "ok", url: "https://overpass-api.de/", bereich: "Infrastruktur", hinweis: "öffentlich kartiert, nicht vollständig" },
  { name: "OpenStreetMap Kacheln", status: "ok", url: "https://www.openstreetmap.org/", bereich: "Straßenkarte", hinweis: "Kachelnutzungsregeln beachten" },
  { name: "OpenTopoMap", status: "ok", url: "https://opentopomap.org/", bereich: "Gelände", hinweis: "CC-BY-SA / ODbL" },
  { name: "OpenSky Network (ADS-B Flugverkehr)", status: "key", url: "https://opensky-network.org/", bereich: "Flugverkehr", hinweis: "NICHT angebunden: Konto/Schlüssel + Nutzungsbedingungen nötig. Keine Flugpositionen erfunden." },
  { name: "AIS Schiffsverkehr", status: "key", url: null, bereich: "Schiffe", hinweis: "NICHT angebunden: kein frei nutzbarer Endpunkt verankert. Keine Schiffspositionen erfunden." },
  { name: "NASA FIRMS (Waldbrände)", status: "key", url: "https://firms.modaps.eosdis.nasa.gov/", bereich: "Brände", hinweis: "NICHT angebunden: kostenloser MAP_KEY nötig. Keine Branddaten simuliert." },
  { name: "DWD/NOAA Unwetterwarnungen", status: "key", url: null, bereich: "Warnungen", hinweis: "NICHT angebunden: je Dienst Registrierung/Lizenz nötig. Keine Warnungen simuliert." },
  { name: "Copernicus / Sentinel-2", status: "key", url: null, bereich: "Satellitenbilder", hinweis: "NICHT angebunden: Konto nötig; historische Aufnahmen laufen über GIBS." }
];

const INFRA_KATEGORIEN = [
  { id: "flughaefen", name: "Flughäfen", osm: '["aeroway"="aerodrome"]' },
  { id: "bahnhoefe", name: "Bahnhöfe", osm: '["railway"="station"]' },
  { id: "haefen", name: "Häfen", osm: '["harbour"]' },
  { id: "kraftwerke", name: "Kraftwerke", osm: '["power"="plant"]' },
  { id: "bruecken", name: "Brücken", osm: '["man_made"="bridge"]' },
  { id: "tunnel", name: "Tunnel", osm: '["tunnel"]' }
];

const SPEICHER = "friday_ueberwachung_";
const $ = (id) => document.getElementById(id);
const rad = (d) => d * Math.PI / 180;
const grad = (r) => r * 180 / Math.PI;

function fmtZeit(iso) {
  if (!iso) return "Zeit unbekannt";
  try { return new Date(iso).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" }); }
  catch { return iso; }
}
function heuteGibs() {
  const d = new Date(Date.now() - 24 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
}
function ladeLokal(schluessel, standard) {
  try { const v = localStorage.getItem(SPEICHER + schluessel); return v ? JSON.parse(v) : standard; }
  catch { return standard; }
}
function sichereLokal(schluessel, wert) {
  try { localStorage.setItem(SPEICHER + schluessel, JSON.stringify(wert)); } catch { /* Speicher voll/gesperrt */ }
}
function ladeText(dateiName, inhalt, typ) {
  const blob = new Blob([inhalt], { type: typ });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = dateiName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
async function holeJSON(url, zielStatus) {
  const antwort = await fetch(url, { headers: { "Accept": "application/json" } });
  if (!antwort.ok) throw new Error(`Status ${antwort.status}`);
  const daten = await antwort.json();
  if (zielStatus) setStatusZiel(zielStatus, fmtZeit(new Date().toISOString()));
  return daten;
}
function setStatus(text) { $("statusText").textContent = text; }
function setStatusZiel(ziel, zeit) {
  const feld = $("quellenStand");
  feld.dataset[ziel] = zeit;
  feld.textContent = ["quakes", "wetter", "infra"].map((k) => {
    const namen = { quakes: "USGS", wetter: "Open-Meteo", infra: "OSM" };
    return feld.dataset[k] ? `${namen[k]}: ${feld.dataset[k]}` : null;
  }).filter(Boolean).join(" · ");
}

const zustand = {
  modus: "globus",
  ebene: "gibs-satellit",
  gibsDatum: heuteGibs(),
  lam0: 10, phi0: 30,
  globusZoom: 1,
  karte: { lat: 30, lon: 10, z: 3 },
  auswahl: null,
  quakes: [],
  quakesAn: true,
  infra: [],
  infraAn: true,
  favoriten: ladeLokal("favoriten", []),
  beobachtungen: ladeLokal("beobachtungen", []),
  berichte: ladeLokal("berichte", [])
};

const globus = {
  canvas: $("globus"), ctx: null,
  texturDaten: null, texturName: null, texturOk: false
};

function globusGroesse() {
  const c = globus.canvas;
  const rect = c.parentElement.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const seite = Math.min(rect.width, rect.height, 720);
  c.width = Math.max(200, Math.floor(seite * dpr));
  c.height = c.width;
}
function globusRadius() { return globus.canvas.width * 0.44 * zustand.globusZoom; }

function ladeGlobusTextur(ebeneSchluessel) {
  const ebene = EBENEN[ebeneSchluessel];
  globus.texturOk = false;
  if (!ebene || !ebene.globe) { zeichneGlobus(); return; }
  let url = `${GIBS_BASIS}?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=${encodeURIComponent(ebene.globe)}&STYLES=&CRS=EPSG:4326&BBOX=-90,-180,90,180&WIDTH=2048&HEIGHT=1024&FORMAT=image/jpeg`;
  if (ebene.wmts && ebene.wmts.zeit) url += `&TIME=${zustand.gibsDatum}`;
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.onload = () => {
    const cvs = document.createElement("canvas");
    cvs.width = 1024; cvs.height = 512;
    const cx = cvs.getContext("2d", { willReadFrequently: true });
    cx.drawImage(img, 0, 0, 1024, 512);
    try {
      globus.texturDaten = cx.getImageData(0, 0, 1024, 512).data;
      globus.texturOk = true;
      globus.texturName = ebeneSchluessel;
    } catch {
      globus.texturOk = false;
      zeigeHinweis("Textur konnte nicht gelesen werden (CORS). Rasteransicht aktiv.");
    }
    zeichneGlobus();
  };
  img.onerror = () => {
    globus.texturOk = false;
    zeigeHinweis("NASA GIBS nicht erreichbar – Globus zeigt nur Gitternetz. Keine Ersatzbilder.");
    zeichneGlobus();
  };
  img.src = url;
}

function sonnenposition(jetzt = new Date()) {
  const n = (jetzt - new Date(Date.UTC(jetzt.getUTCFullYear(), 0, 0))) / 86400000;
  const dekl = -23.44 * Math.cos(rad(360 / 365 * (n + 10)));
  const stunden = jetzt.getUTCHours() + jetzt.getUTCMinutes() / 60;
  return { breite: dekl, laenge: 180 - stunden * 15 };
}

function projiziereGlobus(lat, lon) {
  const R = globusRadius();
  const cx = globus.canvas.width / 2, cy = globus.canvas.height / 2;
  const p0 = rad(zustand.phi0), l0 = rad(zustand.lam0);
  const p = rad(lat), l = rad(lon);
  const cosc = Math.sin(p0) * Math.sin(p) + Math.cos(p0) * Math.cos(p) * Math.cos(l - l0);
  if (cosc < 0) return null;
  return { x: cx + R * Math.cos(p) * Math.sin(l - l0), y: cy - R * (Math.cos(p0) * Math.sin(p) - Math.sin(p0) * Math.cos(p) * Math.cos(l - l0)), sichtbar: true };
}

function zeichneGlobus() {
  if (zustand.modus !== "globus") return;
  const c = globus.canvas;
  if (!globus.ctx) globus.ctx = c.getContext("2d");
  const ctx = globus.ctx;
  const W = c.width, H = c.height;
  const R = globusRadius();
  const cx = W / 2, cy = H / 2;
  ctx.fillStyle = "#040404";
  ctx.fillRect(0, 0, W, H);
  const p0 = rad(zustand.phi0), l0 = rad(zustand.lam0);
  const sinp0 = Math.sin(p0), cosp0 = Math.cos(p0);
  const sonne = sonnenposition();

  if (globus.texturOk && globus.texturName === zustand.ebene) {
    const tex = globus.texturDaten, TW = 1024, TH = 512;
    const bild = ctx.createImageData(W, H);
    const daten = bild.data;
    const x0 = Math.max(0, Math.floor(cx - R)), x1 = Math.min(W - 1, Math.ceil(cx + R));
    const y0 = Math.max(0, Math.floor(cy - R)), y1 = Math.min(H - 1, Math.ceil(cy + R));
    for (let py = y0; py <= y1; py++) {
      const dy = (py - cy) / R;
      for (let px = x0; px <= x1; px++) {
        const dx = (px - cx) / R;
        const r2 = dx * dx + dy * dy;
        if (r2 > 1) continue;
        const x = dx, y = -dy, z = Math.sqrt(1 - r2);
        const phi = Math.asin(y * cosp0 + z * sinp0);
        const lam = l0 + Math.atan2(x, z * cosp0 - y * sinp0);
        const lat = grad(phi), lon = grad(lam);
        const zenit = Math.sin(rad(lat)) * Math.sin(rad(sonne.breite)) + Math.cos(rad(lat)) * Math.cos(rad(sonne.breite)) * Math.cos(rad(lon - sonne.laenge));
        const abdunkel = zenit < 0 ? Math.max(0.22, 1 + zenit * 1.4) : 1;
        const u = Math.min(TW - 1, Math.max(0, Math.floor((lon + 180) / 360 * TW)));
        const v = Math.min(TH - 1, Math.max(0, Math.floor((90 - lat) / 180 * TH)));
        const i = (v * TW + u) * 4;
        const o = (py * W + px) * 4;
        daten[o] = tex[i] * abdunkel;
        daten[o + 1] = tex[i + 1] * abdunkel;
        daten[o + 2] = tex[i + 2] * abdunkel;
        daten[o + 3] = 255;
      }
    }
    ctx.putImageData(bild, 0, 0);
  } else {
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.strokeStyle = "#3a3a3a"; ctx.lineWidth = 1; ctx.stroke();
    ctx.strokeStyle = "rgba(255,122,26,0.25)";
    for (let lat = -60; lat <= 60; lat += 30) {
      ctx.beginPath();
      let erst = true;
      for (let lon = -180; lon <= 180; lon += 5) {
        const p = projiziereGlobus(lat, lon);
        if (!p) { erst = true; continue; }
        if (erst) { ctx.moveTo(p.x, p.y); erst = false; } else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }
    for (let lon = -180; lon < 180; lon += 30) {
      ctx.beginPath();
      let erst = true;
      for (let lat = -85; lat <= 85; lat += 5) {
        const p = projiziereGlobus(lat, lon);
        if (!p) { erst = true; continue; }
        if (erst) { ctx.moveTo(p.x, p.y); erst = false; } else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }
  }
  zeichneMarkierungen(ctx, (lat, lon) => projiziereGlobus(lat, lon));
  ctx.fillStyle = "#9a938a";
  ctx.font = `${Math.round(Math.max(10, c.width / 60))}px monospace`;
  const quelleText = EBENEN[zustand.ebene].globe ? `NASA GIBS · ${EBENEN[zustand.ebene].name}` + (EBENEN[zustand.ebene].wmts && EBENEN[zustand.ebene].wmts.zeit ? ` · ${zustand.gibsDatum}` : "") : "";
  ctx.fillText(quelleText, 12, c.height - (globus.texturOk ? 14 : 40));
  if (!globus.texturOk && EBENEN[zustand.ebene].globe) {
    ctx.fillText("Quelle nicht erreichbar – Gitternetz statt Bilddaten", 12, c.height - 14);
  }
}

const karteObj = {
  canvas: $("karte"), ctx: null,
  kachelCache: new Map()
};

function kartenGroesse() {
  const c = karteObj.canvas;
  const rect = c.parentElement.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  c.width = Math.max(200, Math.floor(rect.width * dpr));
  c.height = Math.max(200, Math.floor(rect.height * dpr));
}
function weltPx(z) { return 256 * Math.pow(2, z); }
function lonZuPx(lon, z) { return (lon + 180) / 360 * weltPx(z); }
function latZuPx(lat, z) {
  const s = Math.max(-0.9999, Math.min(0.9999, Math.sin(rad(lat))));
  return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * weltPx(z);
}
function pxZuLon(px, z) { return px / weltPx(z) * 360 - 180; }
function pxZuLat(py, z) {
  const n = Math.PI - 2 * Math.PI * py / weltPx(z);
  return grad(Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))));
}
function kachelUrl(z, x, y) {
  const ebene = EBENEN[zustand.ebene];
  if (ebene.kachel) return ebene.kachel(z, x, y);
  const w = ebene.wmts;
  const zeit = w.zeit ? zustand.gibsDatum : "default";
  return `${GIBS_WMTS}${w.layer}/default/${zeit}/${w.matrixSet}/${z}/${y}/${x}.jpeg`;
}
function ladeKachel(url) {
  if (karteObj.kachelCache.has(url)) return karteObj.kachelCache.get(url);
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.onload = () => { zeichneKarte(); };
  img.onerror = () => { img.fehler = true; zeichneKarte(); };
  img.src = url;
  karteObj.kachelCache.set(url, img);
  if (karteObj.kachelCache.size > 240) {
    const erster = karteObj.kachelCache.keys().next().value;
    karteObj.kachelCache.delete(erster);
  }
  return img;
}
function maxZ() { return EBENEN[zustand.ebene].maxZ; }

function zeichneKarte() {
  if (zustand.modus !== "karte") return;
  const c = karteObj.canvas;
  if (!karteObj.ctx) karteObj.ctx = c.getContext("2d");
  const ctx = karteObj.ctx;
  const W = c.width, H = c.height;
  const z = zustand.karte.z;
  ctx.fillStyle = "#060606";
  ctx.fillRect(0, 0, W, H);
  const mittePx = lonZuPx(zustand.karte.lon, z);
  const mittePy = latZuPx(zustand.karte.lat, z);
  const ox = W / 2 - mittePx, oy = H / 2 - mittePy;
  const n = Math.pow(2, z);
  const x0 = Math.floor(Math.max(0, (0 - ox) / 256)), x1 = Math.floor((W - ox) / 256);
  const y0 = Math.floor(Math.max(0, (0 - oy) / 256)), y1 = Math.floor((H - oy) / 256);
  let geladen = 0, gesamt = 0, fehl = 0;
  for (let ty = Math.max(0, y0); ty <= Math.min(n - 1, y1); ty++) {
    for (let tx = Math.max(0, x0); tx <= Math.min(n - 1, x1); tx++) {
      gesamt++;
      const img = ladeKachel(kachelUrl(z, tx, ty));
      if (img.complete && img.naturalWidth) { ctx.drawImage(img, tx * 256 + ox, ty * 256 + oy, 256, 256); geladen++; }
      else if (img.fehler) fehl++;
    }
  }
  ctx.strokeStyle = "rgba(255,122,26,0.25)";
  ctx.lineWidth = 1;
  const step = z >= 5 ? 10 : 30;
  for (let lat = -80; lat <= 80; lat += step) {
    const py = latZuPx(lat, z) + oy;
    ctx.beginPath(); ctx.moveTo(0, py); ctx.lineTo(W, py); ctx.stroke();
  }
  for (let lon = -180; lon <= 180; lon += step) {
    const px = lonZuPx(lon, z) + ox;
    ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, H); ctx.stroke();
  }
  zeichneMarkierungen(ctx, (lat, lon) => ({ x: lonZuPx(lon, z) + ox, y: latZuPx(lat, z) + oy, sichtbar: true }));

  const quellenText = `Ebene: ${EBENEN[zustand.ebene].name}` + (zustand.ebene === "osm" ? " · © OpenStreetMap-Mitwirkende" : zustand.ebene === "topo" ? " · © OpenTopoMap (CC-BY-SA)" : " · NASA GIBS") + (EBENEN[zustand.ebene].wmts && EBENEN[zustand.ebene].wmts.zeit ? ` · ${zustand.gibsDatum}` : "");
  ctx.fillStyle = "#9a938a";
  ctx.font = "12px monospace";
  ctx.fillText(quellenText, 10, H - 12);
  if (fehl > 0) {
    ctx.fillStyle = "#e8c15a";
    ctx.fillText(`${fehl} von ${gesamt} Kacheln nicht erreichbar – geladene Bereiche bleiben echt, keine Ersatzbilder`, 10, H - 30);
  }
}

function zeichneMarkierungen(ctx, proj) {
  if (zustand.quakesAn) {
    for (const q of zustand.quakes) {
      const p = proj(q.geo.lat, q.geo.lon);
      if (!p || !p.sichtbar) continue;
      const r = Math.max(2, Math.min(9, (q.staerke ?? 2) * 1.7));
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = q.staerke >= 6 ? "#ff3b3b" : q.staerke >= 5 ? "#ff7a1a" : "#e8c15a";
      ctx.globalAlpha = 0.85;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
  if (zustand.infraAn) {
    for (const o of zustand.infra) {
      const p = proj(o.geo.lat, o.geo.lon);
      if (!p || !p.sichtbar) continue;
      ctx.fillStyle = "#5ab8ff";
      ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
    }
  }
  for (const f of zustand.favoriten) {
    const p = proj(f.geo.lat, f.geo.lon);
    if (!p || !p.sichtbar) continue;
    ctx.strokeStyle = "#ff7a1a";
    ctx.lineWidth = 2;
    ctx.strokeRect(p.x - 5, p.y - 5, 10, 10);
  }
  if (zustand.auswahl) {
    const p = proj(zustand.auswahl.geo.lat, zustand.auswahl.geo.lon);
    if (p && p.sichtbar) {
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(p.x - 11, p.y); ctx.lineTo(p.x + 11, p.y);
      ctx.moveTo(p.x, p.y - 11); ctx.lineTo(p.x, p.y + 11);
      ctx.stroke();
    }
  }
}

function findeMarkierungBei(px, py, proj) {
  let best = null, bestD = 14;
  const pruefe = (obj, lat, lon, art) => {
    const p = proj(lat, lon);
    if (!p || !p.sichtbar) return;
    const d = Math.hypot(p.x - px, p.y - py);
    if (d < bestD) { bestD = d; best = { obj, art }; }
  };
  if (zustand.quakesAn) for (const q of zustand.quakes) pruefe(q, q.geo.lat, q.geo.lon, "quake");
  if (zustand.infraAn) for (const o of zustand.infra) pruefe(o, o.geo.lat, o.geo.lon, "infra");
  for (const f of zustand.favoriten) pruefe(f, f.geo.lat, f.geo.lon, "favorit");
  return best;
}

function einrichtungEingaben(canvas, istGlobus) {
  let start = null;
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    start = { x: e.offsetX, y: e.offsetY, lam0: zustand.lam0, phi0: zustand.phi0, karte: { ...zustand.karte }, verschoben: false };
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!start) return;
    const dx = e.offsetX - start.x, dy = e.offsetY - start.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) start.verschoben = true;
    if (istGlobus) {
      const R = globusRadius();
      zustand.lam0 = start.lam0 - dx / R * 90;
      zustand.phi0 = Math.max(-89, Math.min(89, start.phi0 + dy / R * 90));
      zeichneGlobus();
    } else {
      const z = zustand.karte.z;
      zustand.karte.lon = pxZuLon(lonZuPx(start.karte.lon, z) - dx, z);
      zustand.karte.lat = pxZuLat(latZuPx(start.karte.lat, z) - dy, z);
      zeichneKarte();
    }
  });
  const ende = (e) => {
    if (!start) return;
    const warKlick = !start.verschoben;
    const px = e.offsetX, py = e.offsetY;
    start = null;
    if (warKlick) behandleKlick(px, py, istGlobus);
  };
  canvas.addEventListener("pointerup", ende);
  canvas.addEventListener("pointercancel", () => { start = null; });
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    if (istGlobus) {
      zustand.globusZoom = Math.max(0.8, Math.min(3.2, zustand.globusZoom * (e.deltaY < 0 ? 1.12 : 0.89)));
      zeichneGlobus();
    } else {
      const neueZ = Math.max(2, Math.min(maxZ(), zustand.karte.z + (e.deltaY < 0 ? 1 : -1)));
      if (neueZ !== zustand.karte.z) { zustand.karte.z = neueZ; zeichneKarte(); }
    }
  }, { passive: false });
  canvas.addEventListener("dblclick", () => {
    if (istGlobus) {
      zustand.globusZoom = Math.min(3.2, zustand.globusZoom * 1.5);
      zeichneGlobus();
    } else {
      zustand.karte.z = Math.min(maxZ(), zustand.karte.z + 1);
      zeichneKarte();
    }
  });
}

function inverseGlobusProjektion(px, py) {
  const R = globusRadius();
  const cx = globus.canvas.width / 2, cy = globus.canvas.height / 2;
  const dx = (px - cx) / R, dy = (py - cy) / R;
  if (dx * dx + dy * dy > 1) return null;
  const x = dx, y = -dy, z = Math.sqrt(1 - dx * dx - dy * dy);
  const p0 = rad(zustand.phi0), l0 = rad(zustand.lam0);
  const phi = Math.asin(y * Math.cos(p0) + z * Math.sin(p0));
  const lam = l0 + Math.atan2(x, z * Math.cos(p0) - y * Math.sin(p0));
  return { lat: grad(phi), lon: grad(lam) };
}

function kartenKlickGeo(px, py) {
  const rect = karteObj.canvas.getBoundingClientRect();
  const faktor = karteObj.canvas.width / rect.width;
  const cpx = px * faktor, cpy = py * faktor;
  const z = zustand.karte.z;
  const mittePx = lonZuPx(zustand.karte.lon, z), mittePy = latZuPx(zustand.karte.lat, z);
  return { lat: pxZuLat(mittePy + (cpy - karteObj.canvas.height / 2), z), lon: pxZuLon(mittePx + (cpx - karteObj.canvas.width / 2), z) };
}

function behandleKlick(px, py, istGlobus) {
  const proj = istGlobus
    ? (lat, lon) => projiziereGlobus(lat, lon)
    : (lat, lon) => {
      const z = zustand.karte.z;
      const mittePx = lonZuPx(zustand.karte.lon, z), mittePy = latZuPx(zustand.karte.lat, z);
      return { x: lonZuPx(lon, z) + (karteObj.canvas.width / 2 - mittePx), y: latZuPx(lat, z) + (karteObj.canvas.height / 2 - mittePy), sichtbar: true };
    };
  let pruefPx = px, pruefPy = py;
  if (!istGlobus) {
    const rect = karteObj.canvas.getBoundingClientRect();
    pruefPx = px * (karteObj.canvas.width / rect.width);
    pruefPy = py * (karteObj.canvas.height / rect.height);
  }
  const treffer = findeMarkierungBei(pruefPx, pruefPy, proj);
  if (treffer) {
    if (treffer.art === "quake") waehleEreignis(treffer.obj);
    else if (treffer.art === "infra") waehleInfra(treffer.obj);
    else waehleOrt(treffer.obj.titel, treffer.obj.geo);
    return;
  }
  let geo;
  if (istGlobus) {
    geo = inverseGlobusProjektion(px, py);
    if (!geo) return;
  } else {
    geo = kartenKlickGeo(px, py);
  }
  waehleOrt(`${geo.lat.toFixed(3)}, ${geo.lon.toFixed(3)} (Kartenauswahl)`, geo);
}

function waehleOrt(titel, geo, quelleName) {
  zustand.auswahl = { titel, geo };
  $("auswahlInhalt").innerHTML =
    `<div><strong>${escapeHtml(titel)}</strong></div>` +
    `<div>Breite: ${geo.lat.toFixed(4)}° · Länge: ${geo.lon.toFixed(4)}°</div>` +
    (quelleName ? `<div class="zeitmarke">Quelle: ${escapeHtml(quelleName)}</div>` : "") +
    `<button class="knopf klein" id="favoritBtn" style="margin-top:6px">Als Favorit speichern</button>`;
  $("favoritBtn").onclick = () => {
    if (!zustand.favoriten.some((f) => Math.abs(f.geo.lat - geo.lat) < 0.001 && Math.abs(f.geo.lon - geo.lon) < 0.001)) {
      zustand.favoriten.push({ titel, geo, gespeichert: new Date().toISOString() });
      sichereLokal("favoriten", zustand.favoriten);
      zeichneAktivesPanel();
      setStatus(`Favorit gespeichert: ${titel}`);
    } else setStatus("Favorit bereits vorhanden.");
  };
  zeigeMedienLinks(titel, geo);
  return ladeWetter(geo);
}
function waehleEreignis(q) {
  zustand.auswahl = { titel: q.titel, geo: { lat: q.geo.lat, lon: q.geo.lon } };
  $("auswahlInhalt").innerHTML =
    `<div><strong>Erdbeben M${q.staerke ?? "?"}</strong></div>` +
    `<div>${escapeHtml(q.titel)}</div>` +
    `<div>Koordinaten: ${q.geo.lat.toFixed(3)}, ${q.geo.lon.toFixed(3)}${q.geo.tiefeKm != null ? ` · Tiefe ${q.geo.tiefeKm} km` : ""}</div>` +
    `<div class="zeitmarke">Erfassungszeit: ${fmtZeit(q.erfassungszeit)} · Abgerufen: ${fmtZeit(q.abgerufenAm)}</div>` +
    `<div class="zeitmarke">Quelle: USGS ${q.link ? `· <a href="${q.link}" target="_blank" rel="noopener">Originalmeldung</a>` : ""}</div>` +
    `<button class="knopf klein" id="favoritBtn" style="margin-top:6px">Koordinaten als Favorit speichern</button>`;
  $("favoritBtn").onclick = () => {
    zustand.favoriten.push({ titel: q.titel, geo: { lat: q.geo.lat, lon: q.geo.lon }, gespeichert: new Date().toISOString() });
    sichereLokal("favoriten", zustand.favoriten);
    zeichneAktivesPanel();
  };
  ladeWetter(q.geo);
  zeichneGlobus(); zeichneKarte();
}
function waehleInfra(o) {
  zustand.auswahl = { titel: o.titel, geo: { lat: o.geo.lat, lon: o.geo.lon } };
  $("auswahlInhalt").innerHTML =
    `<div><strong>${escapeHtml(o.titel)}</strong></div>` +
    `<div>Typ: ${escapeHtml(INFRA_KATEGORIEN.find((k) => k.id === o.unterkategorie)?.name ?? o.unterkategorie)}</div>` +
    `<div>Koordinaten: ${o.geo.lat.toFixed(4)}, ${o.geo.lon.toFixed(4)}</div>` +
    `<div class="zeitmarke">Quelle: OpenStreetMap · Abgerufen: ${fmtZeit(o.abgerufenAm)}</div>` +
    `<div class="zeitmarke">Hinweis: öffentlich kartiert, nicht vollständig · <a href="${o.link}" target="_blank" rel="noopener">OSM-Objekt</a></div>`;
}
function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function zeichneAktivesPanel() {
  const liste = $("gespeicherteBerichte");
  liste.innerHTML = zustand.berichte.length === 0
    ? '<span class="leer">Noch keine gespeicherten Berichte.</span>'
    : zustand.berichte.map((b) =>
      `<details><summary>${escapeHtml(b.titel)} <span class="zeitmarke">${fmtZeit(b.zeit)}</span></summary><pre style="white-space:pre-wrap;font-size:10px">${escapeHtml(b.inhalt)}</pre></details>`
    ).join("");
  const beob = $("beobInhalt");
  beob.innerHTML = zustand.beobachtungen.length === 0
    ? '<span class="leer">Keine Beobachtungen. Region + Stärke eingeben und „Überwachen“ wählen.</span>'
    : zustand.beobachtungen.map((b, i) =>
      `<div class="liste-eintrag"><span class="titel">${escapeHtml(b.titel)}</span> <span class="meta">ab M${b.minStaerke} <button class="knopf klein" data-loesch-beob="${i}">entfernen</button></span></div>`
    ).join("");
  beob.querySelectorAll("[data-loesch-beob]").forEach((btn) => {
    btn.onclick = () => {
      zustand.beobachtungen.splice(Number(btn.dataset.loeschBeob), 1);
      sichereLokal("beobachtungen", zustand.beobachtungen);
      zeichneAktivesPanel();
    };
  });
  const fav = $("quellenInhalt");
  fav.innerHTML =
    `<div class="liste-eintrag"><strong>Favoriten (${zustand.favoriten.length})</strong></div>` +
    zustand.favoriten.map((f, i) =>
      `<div class="liste-eintrag" data-fav="${i}"><span class="titel">${escapeHtml(f.titel)}</span> <span class="meta">gespeichert ${fmtZeit(f.gespeichert)}</span></div>`
    ).join("") +
    `<div class="liste-eintrag"><strong>Datenquellen</strong></div>` +
    QUELLEN.map((q) =>
      `<div class="liste-eintrag"><span class="badge ${q.status}">${q.status === "ok" ? "aktiv" : "Schlüssel nötig"}</span>` +
      `<span class="titel">${q.name}</span><div class="meta">${q.bereich} · ${escapeHtml(q.hinweis)}${q.url ? ` · <a href="${q.url}" target="_blank" rel="noopener">Quelle</a>` : ""}</div></div>`
    ).join("");
  fav.querySelectorAll("[data-fav]").forEach((el) => {
    el.onclick = () => {
      const f = zustand.favoriten[Number(el.dataset.fav)];
      if (f) { waehleOrt(f.titel, f.geo, "Favorit (lokal)"); fliegeZu(f.geo); }
    };
  });
}

function fliegeZu(geo) {
  zustand.lam0 = geo.lon; zustand.phi0 = Math.max(-85, Math.min(85, geo.lat));
  zustand.karte.lat = geo.lat; zustand.karte.lon = geo.lon;
  zustand.karte.z = Math.max(zustand.karte.z, 5);
  zeichneGlobus(); zeichneKarte();
}

function zeigeHinweis(text) {
  const el = $("globeHinweis");
  el.textContent = text;
  el.classList.remove("versteckt");
  clearTimeout(zeigeHinweis._t);
  zeigeHinweis._t = setTimeout(() => el.classList.add("versteckt"), 8000);
}

async function ladeErdbeben() {
  const mag = parseFloat($("magFilter").value) || 2.5;
  const tage = parseInt($("tageFilter").value, 10) || 7;
  const ziel = $("ereignisseInhalt");
  ziel.innerHTML = '<span class="leer">Lade USGS-Daten …</span>';
  const start = new Date(Date.now() - tage * 86400000).toISOString().slice(0, 10);
  const url = `https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&starttime=${start}&minmagnitude=${mag}&orderby=time`;
  try {
    const daten = await holeJSON(url, "quakes");
    if (!daten || !Array.isArray(daten.features)) throw new Error("Antwort ohne features-Array");
    zustand.quakes = daten.features.filter((f) => f.geometry && f.geometry.coordinates).map((f) => ({
      id: String(f.id),
      kategorie: "naturereignisse", unterkategorie: "erdbeben",
      titel: f.properties && f.properties.place ? f.properties.place : "Ort unbekannt (Quelle ohne Ortsangabe)",
      staerke: Number.isFinite(f.properties && f.properties.mag) ? f.properties.mag : null,
      quelle: { name: "USGS", url: "https://earthquake.usgs.gov/" },
      erfassungszeit: Number.isFinite(f.properties && f.properties.time) ? new Date(f.properties.time).toISOString() : null,
      abgerufenAm: new Date().toISOString(),
      geo: { lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], tiefeKm: f.geometry.coordinates[2] },
      link: f.properties && f.properties.url ? f.properties.url : null,
      unbestaetigt: false
    }));
    zeichneEreignisliste();
    pruefeBeobachtungen();
  } catch (err) {
    zustand.quakes = [];
    ziel.innerHTML = `<span class="fehler">USGS nicht erreichbar (${escapeHtml(err.message)}). Keine Erdbebendaten – es werden keine Ersatzdaten angezeigt.</span>`;
  }
  zeichneGlobus(); zeichneKarte();
}

function zeichneEreignisliste() {
  const ziel = $("ereignisseInhalt");
  if (zustand.quakes.length === 0) {
    ziel.innerHTML = '<span class="leer">Keine Erdbeben im gewählten Filter gefunden. (Leere Liste = echtes Suchergebnis, kein Fehler.)</span>';
    return;
  }
  ziel.innerHTML = zustand.quakes.slice(0, 40).map((q, i) =>
    `<div class="liste-eintrag" data-quake="${i}">` +
    `<span class="titel">M${q.staerke ?? "?"} · ${escapeHtml(q.titel)}</span>` +
    `<div class="meta">${fmtZeit(q.erfassungszeit)} · <a href="${q.link ?? "https://earthquake.usgs.gov/"}" target="_blank" rel="noopener">USGS</a></div></div>`
  ).join("") + (zustand.quakes.length > 40 ? `<div class="meta">… ${zustand.quakes.length - 40} weitere (Filter engen oder exportieren)</div>` : "");
  ziel.querySelectorAll("[data-quake]").forEach((el) => {
    el.onclick = (e) => {
      if (e.target.tagName === "A") return;
      const q = zustand.quakes[Number(el.dataset.quake)];
      waehleEreignis(q);
      fliegeZu(q.geo);
    };
  });
}

async function ladeWetter(geo) {
  const ziel = $("wetterInhalt");
  ziel.innerHTML = '<span class="leer">Lade Open-Meteo …</span>';
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${geo.lat}&longitude=${geo.lon}&current=temperature_2m,precipitation,cloud_cover,wind_speed_10m,wind_direction_10m,is_day&timezone=UTC`;
  try {
    const daten = await holeJSON(url, "wetter");
    const c = daten.current;
    const windrichtung = ["N", "NO", "O", "SO", "S", "SW", "W", "NW"][Math.round((c.wind_direction_10m % 360) / 45) % 8];
    ziel.innerHTML =
      `<div>Temperatur: <strong>${c.temperature_2m} °C</strong></div>` +
      `<div>Wind: ${c.wind_speed_10m} km/h aus ${windrichtung} (${c.wind_direction_10m}°)</div>` +
      `<div>Wolken: ${c.cloud_cover} % · Niederschlag: ${c.precipitation} mm</div>` +
      `<div class="zeitmarke">Erfassungszeit: ${c.time} UTC · Abgerufen: ${fmtZeit(new Date().toISOString())}</div>` +
      `<div class="zeitmarke">Quelle: Open-Meteo (CC-BY 4.0)</div>`;
    return { ...c, windrichtung };
  } catch (err) {
    ziel.innerHTML = `<span class="fehler">Open-Meteo nicht erreichbar (${escapeHtml(err.message)}). Keine Wetterdaten – keine Schätzwerte.</span>`;
    return null;
  }
}

function baueInfraFilter() {
  const ziel = $("infraKategorien");
  ziel.innerHTML = INFRA_KATEGORIEN.map((k) =>
    `<label class="schalter"><input type="checkbox" value="${k.id}" checked> ${k.name}</label>`
  ).join("") + `<button id="infraHolen" class="knopf klein">Im Umkreis holen (50 km)</button>`;
  $("infraHolen").onclick = ladeInfrastruktur;
}

async function ladeInfrastruktur() {
  const ziel = $("infraInhalt");
  if (!zustand.auswahl) {
    ziel.innerHTML = '<span class="leer">Erst einen Ort wählen (Klick auf Globus/Karte oder Suche).</span>';
    return;
  }
  const gewaehlt = [...$("infraKategorien").querySelectorAll("input[type=checkbox]:checked")].map((c) => c.value);
  if (gewaehlt.length === 0) { ziel.innerHTML = '<span class="leer">Keine Kategorie gewählt.</span>'; return; }
  const { lat, lon } = zustand.auswahl.geo;
  ziel.innerHTML = '<span class="leer">Frage Overpass API ab …</span>';
  const filter = gewaehlt.map((id) => INFRA_KATEGORIEN.find((k) => k.id === id).osm).join("");
  const query = `[out:json][timeout:25];(node(around:50000,${lat},${lon})${filter};way(around:50000,${lat},${lon})${filter};relation(around:50000,${lat},${lon})${filter};);out center 150;`;
  try {
    const daten = await holeJSON("https://overpass-api.de/api/interpreter?data=" + encodeURIComponent(query), "infra");
    if (!daten || !Array.isArray(daten.elements)) throw new Error("Antwort ohne elements-Array");
    zustand.infra = daten.elements.map((el) => {
      const llat = Number.isFinite(el.lat) ? el.lat : (el.center ? el.center.lat : null);
      const llon = Number.isFinite(el.lon) ? el.lon : (el.center ? el.center.lon : null);
      const tags = el.tags || {};
      const unter = gewaehlt.length === 1 ? gewaehlt[0] : (tags.aeroway ? "flughaefen" : tags.railway ? "bahnhoefe" : tags.harbour ? "haefen" : tags.power ? "kraftwerke" : tags.man_made === "bridge" ? "bruecken" : "tunnel");
      return {
        id: `osm-${el.type}-${el.id}`, kategorie: "infrastruktur", unterkategorie: unter,
        titel: tags.name || `${INFRA_KATEGORIEN.find((k) => k.id === unter)?.name ?? "Objekt"} (unbenanntes OSM-Objekt)`,
        quelle: { name: "OpenStreetMap", url: "https://www.openstreetmap.org/" },
        erfassungszeit: null, abgerufenAm: new Date().toISOString(),
        geo: { lat: llat, lon: llon },
        link: `https://www.openstreetmap.org/${el.type}/${el.id}`,
        unbestaetigt: false
      };
    }).filter((o) => Number.isFinite(o.geo.lat) && Number.isFinite(o.geo.lon));
    const gruppen = {};
    for (const o of zustand.infra) gruppen[o.unterkategorie] = (gruppen[o.unterkategorie] ?? 0) + 1;
    ziel.innerHTML =
      (zustand.infra.length === 0
        ? '<span class="leer">Keine Objekte im Umkreis kartiert. (OSM ist nicht vollständig – leeres Ergebnis ist ein echtes Ergebnis.)</span>'
        : Object.entries(gruppen).map(([k, n]) => `<div><strong>${INFRA_KATEGORIEN.find((x) => x.id === k)?.name ?? k}:</strong> ${n}</div>`).join("")) +
      zustand.infra.slice(0, 15).map((o, i) =>
        `<div class="liste-eintrag" data-infra="${i}"><span class="titel">${escapeHtml(o.titel)}</span><div class="meta">${fmtZeit(o.abgerufenAm)} · <a href="${o.link}" target="_blank" rel="noopener">OSM</a></div></div>`
      ).join("") +
      `<div class="meta">Abgerufen: ${fmtZeit(new Date().toISOString())} · Quelle: OpenStreetMap Overpass API · Datenqualität entspricht öffentlicher OSM-Kartierung</div>`;
    ziel.querySelectorAll("[data-infra]").forEach((el) => {
      el.onclick = (e) => {
        if (e.target.tagName === "A") return;
        const o = zustand.infra[Number(el.dataset.infra)];
        waehleInfra(o);
        fliegeZu(o.geo);
      };
    });
  } catch (err) {
    zustand.infra = [];
    ziel.innerHTML = `<span class="fehler">Overpass API nicht erreichbar (${escapeHtml(err.message)}). Keine Infrastrukturdaten – keine Schätzwerte.</span>`;
  }
  zeichneGlobus(); zeichneKarte();
}

function pruefeBeobachtungen() {
  const ziel = $("alarme");
  const alarme = [];
  for (const e of zustand.quakes) {
    for (const b of zustand.beobachtungen) {
      const treffer = (e.titel || "").toLowerCase().includes(b.titel.toLowerCase());
      if (treffer && Number.isFinite(e.staerke) && e.staerke >= b.minStaerke) {
        alarme.push(`<div>⚠ <strong>${escapeHtml(b.titel)}</strong>: M${e.staerke} – ${escapeHtml(e.titel)} · ${fmtZeit(e.erfassungszeit)} · Quelle: USGS</div>`);
      }
    }
  }
  ziel.innerHTML = alarme.length === 0
    ? (zustand.beobachtungen.length > 0 ? '<span class="leer">Keine Alarme in den geladenen Daten.</span>' : "")
    : alarme.join("");
}

function baueBericht() {
  const auswahl = zustand.auswahl ? `${zustand.auswahl.titel} (${zustand.auswahl.geo.lat.toFixed(3)}, ${zustand.auswahl.geo.lon.toFixed(3)})` : "Gesamtübersicht";
  const zeit = new Date().toISOString();
  const zeilen = [];
  zeilen.push(`# FRIDAY Überwachungsbericht: ${auswahl}`);
  zeilen.push(`Erstellt am: ${fmtZeit(zeit)} (${zeit})`);
  zeilen.push("");
  zeilen.push("## Datenlage");
  zeilen.push(`- Erdbeben (USGS, Filter M≥${$("magFilter").value}, ${$("tageFilter").value} Tage): ${zustand.quakes.length}`);
  zeilen.push(`- Infrastruktur (OSM Overpass): ${zustand.infra.length}`);
  zeilen.push(`- Wetter: ${$("wetterInhalt").querySelector(".zeitmarke") ? "abgerufen (Open-Meteo, siehe Wetter-Panel)" : "nicht verfügbar"}`);
  zeilen.push("");
  const quake = zustand.quakes.slice(0, 20);
  if (quake.length > 0) {
    zeilen.push("## Erdbeben (USGS)");
    for (const q of quake) zeilen.push(`- M${q.staerke ?? "?"} – ${q.titel} (${q.geo.lat.toFixed(2)}, ${q.geo.lon.toFixed(2)}) – ${fmtZeit(q.erfassungszeit)} – [USGS](${q.link ?? "https://earthquake.usgs.gov/"})`);
    zeilen.push("");
  }
  const gruppen = {};
  for (const o of zustand.infra) gruppen[o.unterkategorie] = (gruppen[o.unterkategorie] ?? 0) + 1;
  if (Object.keys(gruppen).length > 0) {
    zeilen.push("## Infrastruktur (OpenStreetMap, öffentlich kartiert, nicht vollständig)");
    for (const [k, n] of Object.entries(gruppen)) zeilen.push(`- ${INFRA_KATEGORIEN.find((x) => x.id === k)?.name ?? k}: ${n}`);
    zeilen.push("");
  }
  zeilen.push("## Quellenverzeichnis");
  zeilen.push("- USGS Earthquake Hazards Program – https://earthquake.usgs.gov/");
  zeilen.push("- Open-Meteo – https://open-meteo.com/ (CC-BY 4.0)");
  zeilen.push("- NASA GIBS / Worldview – https://worldview.earthdata.nasa.gov/");
  zeilen.push("- OpenStreetMap (Overpass, Nominatim, Kacheln) – https://www.openstreetmap.org/");
  zeilen.push("");
  zeilen.push("## Unsicherheiten und Grenzen");
  zeilen.push("- OSM-Daten sind öffentlich kartiert und nicht vollständig.");
  zeilen.push("- Erdbeben erscheinen zeitversetzt nach USGS-Bestätigung.");
  zeilen.push("- Flugverkehr (OpenSky) und Schiffsverkehr (AIS) sind NICHT angebunden (Schlüssel/Nutzungsbedingungen fehlen) – dieser Bericht enthält bewusst keine Flug- oder Schiffspositionen.");
  zeilen.push("- Keine Behauptung einer weltweiten oder lückenlosen Abdeckung.");
  return zeilen.join("\n");
}

function nachCsvExport() {
  const kopf = ["id", "kategorie", "titel", "staerke", "lat", "lon", "erfassungszeit", "abgerufenAm", "quelle", "quellenurl", "link"];
  const zeilen = zustand.quakes.map((q) => [q.id, q.kategorie, `"${q.titel.replace(/"/g, '""')}"`, q.staerke ?? "", q.geo.lat, q.geo.lon, q.erfassungszeit ?? "", q.abgerufenAm, q.quelle.name, q.quelle.url, q.link ?? ""].join(","));
  return [kopf.join(","), ...zeilen].join("\n");
}
function nachGeojsonExport() {
  const objekte = zustand.quakes.concat(zustand.infra, zustand.favoriten.map((f) => ({ id: `fav-${f.titel}`, titel: f.titel, kategorie: "favorit", unterkategorie: null, staerke: null, erfassungszeit: f.gespeichert, abgerufenAm: null, quelle: { name: "lokal (Favorit)", url: null }, link: null, geo: f.geo })));
  return JSON.stringify({
    type: "FeatureCollection", generiertAm: new Date().toISOString(),
    features: objekte.filter((o) => o.geo && Number.isFinite(o.geo.lat)).map((o) => ({
      type: "Feature", id: o.id,
      properties: { titel: o.titel, kategorie: o.kategorie, unterkategorie: o.unterkategorie ?? null, staerke: o.staerke ?? null, erfassungszeit: o.erfassungszeit ?? null, abgerufenAm: o.abgerufenAm ?? null, quelle: o.quelle ? o.quelle.name : null, quellenurl: o.quelle ? o.quelle.url : null, link: o.link ?? null },
      geometry: { type: "Point", coordinates: [o.geo.lon, o.geo.lat] }
    }))
  }, null, 2);
}

function quickAntwort(text) {
  const t = String(text || "").toLowerCase();
  const hat = (...worte) => worte.some((w) => t.includes(w));
  if (hat("satellitenansicht", "satellitenbild")) {
    if (!zustand.auswahl) return { aktion: "satellitenansicht", meldung: "Kein Ort gewählt. Nenne einen Ort oder klicke auf den Globus." };
    setzeEbene("gibs-truecolor");
    fliegeZu(zustand.auswahl.geo);
    return { aktion: "satellitenansicht", meldung: `Satellitenebene (NASA GIBS, ${zustand.gibsDatum}) für ${zustand.auswahl.titel} aktiviert. Quelle: NASA GIBS/Worldview.` };
  }
  if (hat("ereignismeldungen", "ereignisse", "meldungen")) {
    ladeErdbeben();
    return { aktion: "ereignisse", meldung: "Zeige öffentliche Ereignismeldungen (USGS, filterbar). Jede Meldung mit Quelle und Zeitstempel." };
  }
  if (hat("vergleiche", "vergleich") && hat("aufnahmen", "satelliten")) {
    oeffneVergleich();
    return { aktion: "bildvergleich", meldung: "Vergleichsdialog geöffnet: zwei echte historische GIBS-Aufnahmen, Datum A/B wählbar." };
  }
  if (hat("flugbewegung", "flugverkehr", "flüge")) {
    return { aktion: "flugverkehr", meldung: "Flugverkehr ist NICHT angebunden: OpenSky benötigt Konto/Schlüssel und eine Prüfung der Nutzungsbedingungen. Es werden bewusst keine Flugpositionen erfunden. Verfügbar: Flughäfen aus OSM (Infrastruktur-Panel)." };
  }
  if (hat("schiff", "ais")) {
    return { aktion: "schiffsverkehr", meldung: "Schiffsverkehr ist NICHT angebunden: kein frei nutzbarer AIS-Endpunkt fest verankert. Es werden bewusst keine Schiffspositionen erfunden. Verfügbar: Häfen aus OSM." };
  }
  if (hat("bericht", "zusammen")) {
    const bericht = baueBericht();
    $("kiAntwort").innerHTML = `<pre style="white-space:pre-wrap;font-size:10px">${escapeHtml(bericht)}</pre>`;
    return { aktion: "bericht", meldung: "Bericht erstellt (siehe Analyse-Panel). Mit „Bericht erstellen“ speicherbar/exportierbar – inkl. Quellenverzeichnis und Datenlücken." };
  }
  if (hat("wetter")) {
    if (!zustand.auswahl) return { aktion: "wetter", meldung: "Kein Ort gewählt. Wähle einen Ort für die Open-Meteo-Abfrage." };
    ladeWetter(zustand.auswahl.geo);
    return { aktion: "wetter", meldung: `Wetter für ${zustand.auswahl.titel} steht jetzt links im Wetter-Fenster (Open-Meteo, aktuelle Messung).` };
  }
  return { aktion: "unbekannt", meldung: "Nicht verstanden. Verstanden werden: Satellitenansicht <Ort> · Ereignismeldungen · vergleiche Satellitenaufnahmen · Flug-/Schiffsverkehr (Status) · Bericht erstellen · Wetter." };
}

// ---------- v3.2.1: Freie Eingaben verstehen (Länder, Orte, „Lage in …“) ----------
const FUELLWOERTER = /(?<![\wäöüß])(bitte|friday|zeig(e)?( mir)?|was ist( los)?|wie ist|wie sieht'?s|aus|die|der|das|den|dem|lage|lagebild|analyse|analysiere|analysieren|überblick|ueberblick|status|situation|info(s)?|in|im|für|fuer|über|ueber|von|zu|mal|aktuell(e|en)?|gerade|jetzt|heute|satellitenansicht|satellitenbild|wetter|ereignisse|ereignismeldungen|meldungen|erdbeben|verkehr|flugverkehr|flüge|schiffe?|schiffsverkehr)(?![\wäöüß])/gi;
const KURZNAMEN = { usa: "United States", us: "United States", "vereinigte staaten": "United States", amerika: "United States", uk: "United Kingdom", england: "United Kingdom", grossbritannien: "United Kingdom", "großbritannien": "United Kingdom", uae: "United Arab Emirates", vae: "United Arab Emirates", "emirate": "United Arab Emirates", drc: "Democratic Republic of the Congo" };
function ortAusText(text) {
  const roh = String(text || "").replace(/[?!.„“"]/g, " ").replace(FUELLWOERTER, " ").replace(/\s+/g, " ").trim();
  return roh.length >= 2 ? roh.slice(0, 80) : "";
}
function entfernungKm(a, b) {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
async function geokodiere(name) {
  const q = KURZNAMEN[name.toLowerCase()] || name;
  const daten = await holeJSON(`https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=de&q=${encodeURIComponent(q)}`);
  if (!Array.isArray(daten) || !daten.length) return null;
  const t = daten[0], bb = Array.isArray(t.boundingbox) ? t.boundingbox.map(Number) : null;
  return { titel: t.display_name, geo: { lat: parseFloat(t.lat), lon: parseFloat(t.lon) }, bbox: bb && bb.every(Number.isFinite) ? bb : null, typ: t.addresstype || t.type || "" };
}
function ereignisseBei(ort) {
  const [s, n, w, o] = ort.bbox || [];
  const inBox = (g) => ort.bbox && g.lat >= s - 1 && g.lat <= n + 1 && g.lon >= w - 1 && g.lon <= o + 1;
  return zustand.quakes.filter((q) => inBox(q.geo) || entfernungKm(ort.geo, q.geo) <= 300);
}
async function lageAnalyse(ort) {
  setzeEbene("gibs-truecolor");
  const wetter = await waehleOrt(ort.titel, ort.geo, "OSM Nominatim");
  fliegeZu(ort.geo);
  if (!zustand.quakes.length) { try { await ladeErdbeben(); } catch {} }
  const beben = ereignisseBei(ort).sort((a, b) => (b.staerke ?? 0) - (a.staerke ?? 0));
  const tage = parseInt($("tageFilter").value, 10) || 7, mag = parseFloat($("magFilter").value) || 2.5;
  const zeilen = [`Lage-Analyse: ${ort.titel}`];
  zeilen.push(`• Position: ${ort.geo.lat.toFixed(3)}°, ${ort.geo.lon.toFixed(3)}° – Globus und Karte stehen jetzt dort, Satellitenebene NASA MODIS (${zustand.gibsDatum}).`);
  zeilen.push(wetter
    ? `• Wetter jetzt: ${wetter.temperature_2m} °C, Wind ${wetter.wind_speed_10m} km/h aus ${wetter.windrichtung}, Wolken ${wetter.cloud_cover} %, Niederschlag ${wetter.precipitation} mm (Open-Meteo).`
    : "• Wetter: Open-Meteo gerade nicht erreichbar.");
  zeilen.push(beben.length
    ? `• Erdbeben (USGS, letzte ${tage} Tage, ab M${mag}): ${beben.length} in der Region, stärkstes M${beben[0].staerke ?? "?"} – ${beben[0].titel}.`
    : `• Erdbeben (USGS, letzte ${tage} Tage, ab M${mag}): keine in der Region gemeldet.`);
  zeilen.push("• Infrastruktur: „Im Umkreis holen (50 km)“ zeigt Flughäfen, Bahnhöfe, Häfen, Kraftwerke (OpenStreetMap).");
  zeilen.push("• Verkehr: Flug- und Schiffspositionen sind nicht angebunden (bräuchten Konto/Schlüssel) – es wird nichts erfunden.");
  zeilen.push("• Nachrichten und Bilder: siehe Links unter „Quellen & Medien“ oder Reiter Lagezentrale.");
  return { aktion: "lage", meldung: zeilen.join("\n") };
}
async function frageFridayKI(frage) {
  let token = null;
  try { token = localStorage.getItem("friday_token"); } catch {}
  if (!token) return null;
  try {
    const kontext = zustand.auswahl ? ` (Gewählter Ort im Kontrollzentrum: ${zustand.auswahl.titel})` : "";
    const r = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ text: `Überwachung/Lagebild, nur öffentliche Informationen, kurz auf Deutsch: ${frage}${kontext}` }),
    });
    if (!r.ok) return null;
    const d = await r.json();
    const text = d && (d.answer || d.text || d.antwort);
    return typeof text === "string" && text.trim() ? { aktion: "ki", quelle: "ki", meldung: text.trim().slice(0, 1500) } : null;
  } catch { return null; }
}
async function analysiere(frage) {
  const ort = ortAusText(frage);
  const t = frage.toLowerCase();
  const brauchtOrt = /satellitenansicht|satellitenbild|wetter/.test(t);
  // Befehl mit Ortsname („Satellitenansicht Japan“, „Wetter Hamburg“): erst den Ort setzen.
  if (brauchtOrt && ort) {
    try { const o = await geokodiere(ort); if (o) { await waehleOrt(o.titel, o.geo, "OSM Nominatim"); fliegeZu(o.geo); } } catch {}
  }
  const lokal = quickAntwort(frage);
  if (lokal.aktion !== "unbekannt") return lokal;
  // Sonst: Land/Ort erkennen und Lage-Analyse liefern.
  if (ort) {
    try {
      const o = await geokodiere(ort);
      if (o) return await lageAnalyse(o);
    } catch (err) {
      const ki = await frageFridayKI(frage);
      if (ki) return ki;
      return { aktion: "fehler", meldung: `Ortssuche (OpenStreetMap) gerade nicht erreichbar (${err.message}).` };
    }
  }
  const ki = await frageFridayKI(frage);
  if (ki) return ki;
  return { aktion: "unbekannt", meldung: "Das habe ich nicht verstanden. Nenne einfach ein Land oder einen Ort (z. B. „USA“, „Japan“, „Hamburg“, „Lage in Taiwan“) oder: Ereignismeldungen · Wetter · Satellitenansicht <Ort> · vergleiche Satellitenaufnahmen · Bericht erstellen." };
}
function zeigeMedienLinks(titel, geo) {
  const el = document.querySelector("#fensterQuellen .medienhinweis");
  if (!el) return;
  const kurz = String(titel).split(",")[0].trim();
  const enc = encodeURIComponent(kurz);
  const links = [
    [`https://de.wikipedia.org/wiki/Spezial:Suche?search=${enc}`, "Wikipedia"],
    [`https://news.google.com/search?q=${enc}&hl=de&gl=DE&ceid=DE:de`, "Nachrichten"],
    [`https://www.windy.com/-Webcams/webcams?${geo.lat.toFixed(3)},${geo.lon.toFixed(3)},9`, "Öffentliche Webcams (Windy)"],
    [`https://worldview.earthdata.nasa.gov/?v=${(geo.lon - 4).toFixed(2)},${(geo.lat - 3).toFixed(2)},${(geo.lon + 4).toFixed(2)},${(geo.lat + 3).toFixed(2)}`, "NASA Worldview"],
    [`https://www.openstreetmap.org/#map=10/${geo.lat.toFixed(4)}/${geo.lon.toFixed(4)}`, "OpenStreetMap"],
  ];
  el.classList.remove("medienhinweis");
  el.classList.add("medienlinks");
  el.innerHTML = `<div><strong>${escapeHtml(kurz)}</strong> – öffentliche Quellen (öffnen in neuem Tab):</div>` +
    links.map(([u, n]) => `<a href="${u}" target="_blank" rel="noopener">${escapeHtml(n)}</a>`).join(" · ") +
    `<div class="zeitmarke">Medien werden nicht nachgebaut oder simuliert, nur verlinkt.</div>`;
}

function oeffneVergleich() {
  $("vergleichA").value = heuteGibs();
  $("vergleichB").value = new Date(Date.now() - 8 * 86400000).toISOString().slice(0, 10);
  $("vergleichModal").classList.remove("versteckt");
}
function ladeVergleichsBild(canvasId, captionId, datum, geo) {
  const canvas = $(canvasId);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const z = 6;
  const px = lonZuPx(geo.lon, z) / 256, py = latZuPx(geo.lat, z) / 256;
  const tx = Math.floor(px), ty = Math.floor(py);
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.onload = () => {
    const lokalX = (px - tx) * 256, lokalY = (py - ty) * 256;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(img, lokalX - 64, lokalY - 64, 128, 128, 0, 0, canvas.width, canvas.height);
    $(captionId).textContent = `${datum} · NASA GIBS MODIS True Color · ca. 2,8° Ausschnitt · Quelle: NASA GIBS`;
  };
  img.onerror = () => {
    $(captionId).textContent = `${datum} · Aufnahme nicht erreichbar – wird ehrlich angezeigt, keine Ersatzbilder.`;
    ctx.fillStyle = "#e8c15a";
    ctx.font = "11px monospace";
    ctx.fillText("Nicht erreichbar", 10, 20);
  };
  img.src = `${GIBS_WMTS}MODIS_Terra_CorrectedReflectance_TrueColor/default/${datum}/GoogleMapsCompatible_Level9/${z}/${ty}/${tx}.jpeg`;
}
function ladeVergleich() {
  const geo = zustand.auswahl ? zustand.auswahl.geo : null;
  if (!geo) { setStatus("Für den Vergleich erst einen Ort wählen."); return; }
  const a = $("vergleichA").value, b = $("vergleichB").value;
  if (!a || !b) { setStatus("Beide Daten (A und B) wählen."); return; }
  $("vergleichCaptionA").textContent = `${a} · lädt …`;
  $("vergleichCaptionB").textContent = `${b} · lädt …`;
  ladeVergleichsBild("vergleichCanvasA", "vergleichCaptionA", a, geo);
  ladeVergleichsBild("vergleichCanvasB", "vergleichCaptionB", b, geo);
}

function setzeEbene(schluessel) {
  if (!EBENEN[schluessel]) return;
  zustand.ebene = schluessel;
  $("ebene").value = schluessel;
  const hatZeit = EBENEN[schluessel].wmts && EBENEN[schluessel].wmts.zeit;
  $("gibsDatumWrap").classList.toggle("versteckt", !hatZeit);
  if (schluessel === "osm" || schluessel === "topo") {
    if (zustand.modus === "globus") setzeModus("karte");
    setStatus(`${EBENEN[schluessel].name} ist nur als 2D-Karte verfügbar (ehrliche Begrenzung) – Modus gewechselt.`);
  }
  ladeGlobusTextur(schluessel);
  karteObj.kachelCache.clear();
  zeichneGlobus(); zeichneKarte();
}
function setzeModus(modus) {
  zustand.modus = modus;
  $("modusGlobus").classList.toggle("aktiv", modus === "globus");
  $("modusKarte").classList.toggle("aktiv", modus === "karte");
  $("globus").classList.toggle("versteckt", modus !== "globus");
  $("kartenContainer").classList.toggle("versteckt", modus !== "karte");
  if (modus === "karte") kartenGroesse();
  else globusGroesse();
  zeichneGlobus(); zeichneKarte();
}

let autoRotation = true;

function verdrahte() {
  $("sucheBtn").onclick = fuehreSucheAus;
  $("suche").addEventListener("keydown", (e) => { if (e.key === "Enter") fuehreSucheAus(); });
  $("modusGlobus").onclick = () => setzeModus("globus");
  $("modusKarte").onclick = () => setzeModus("karte");
  $("ebene").onchange = (e) => setzeEbene(e.target.value);
  $("gibsDatum").onchange = (e) => {
    zustand.gibsDatum = e.target.value || heuteGibs();
    ladeGlobusTextur(zustand.ebene);
    karteObj.kachelCache.clear();
    zeichneGlobus(); zeichneKarte();
    setStatus(`Historische GIBS-Aufnahme ${zustand.gibsDatum} gewählt – fehlende Tage werden ehrlich angezeigt.`);
  };
  $("autoRotieren").onclick = (e) => {
    e.target.classList.toggle("aktiv");
    autoRotation = !autoRotation;
    setStatus(autoRotation ? "Automatische Drehung aktiv." : "Automatische Drehung aus.");
  };
  $("vergleichBtn").onclick = oeffneVergleich;
  $("vergleichLaden").onclick = ladeVergleich;
  $("vergleichSchliessen").onclick = () => $("vergleichModal").classList.add("versteckt");
  $("vollbild").onclick = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(() => setStatus("Vollbild vom Browser verweigert."));
  };
  document.querySelectorAll(".klapp-knopf").forEach((btn) => {
    btn.onclick = () => $(btn.dataset.ziel).classList.toggle("zugeklappt");
  });
  $("ereignisseAktualisieren").onclick = ladeErdbeben;
  $("magFilter").onchange = ladeErdbeben;
  $("zeitSlider").oninput = (e) => {
    $("tageFilter").value = e.target.value;
    $("zeitAnzeige").textContent = `letzte ${e.target.value} Tage`;
    ladeErdbeben();
  };
  $("kiBtn").onclick = async () => {
    const frage = $("kiEingabe").value;
    if (!frage.trim()) return;
    $("kiAntwort").innerHTML = '<span class="leer">Friday analysiert …</span>';
    const antwort = await analysiere(frage);
    if (antwort.aktion === "bericht") return; // Bericht steht schon im Panel
    const art = antwort.quelle === "ki" ? "Friday-KI (Claude) über deinen Friday-Server" : "lokal, regelbasiert · keine Cloud-Anbindung";
    $("kiAntwort").innerHTML = `<div style="white-space:pre-line"><strong>FRIDAY:</strong> ${escapeHtml(antwort.meldung)}</div><div class="zeitmarke">Analyse: ${art} · ${fmtZeit(new Date().toISOString())}</div>`;
  };
  $("kiEingabe").addEventListener("keydown", (e) => { if (e.key === "Enter") $("kiBtn").onclick(); });
  $("berichtBtn").onclick = () => {
    const bericht = baueBericht();
    zustand.berichte.unshift({ titel: zustand.auswahl ? zustand.auswahl.titel : "Gesamtübersicht", zeit: new Date().toISOString(), inhalt: bericht });
    zustand.berichte = zustand.berichte.slice(0, 10);
    sichereLokal("berichte", zustand.berichte);
    zeichneAktivesPanel();
    setStatus("Bericht erstellt und lokal gespeichert (max. 10).");
  };
  $("exportCsv").onclick = () => ladeText("friday-ereignisse.csv", nachCsvExport(), "text/csv");
  $("exportGeojson").onclick = () => ladeText("friday-markierungen.geojson", nachGeojsonExport(), "application/geo+json");
  $("exportPdf").onclick = () => window.print();
  $("beobHinzu").onclick = () => {
    const titel = $("beobName").value.trim();
    if (!titel) { setStatus("Beobachtungsname fehlt."); return; }
    const minStaerke = parseFloat($("beobMag").value) || 4;
    zustand.beobachtungen.push({ titel, minStaerke });
    sichereLokal("beobachtungen", zustand.beobachtungen);
    $("beobName").value = "";
    zeichneAktivesPanel();
    pruefeBeobachtungen();
    setStatus(`Beobachtung gespeichert (lokal im Browser): ${titel} ab M${minStaerke}`);
  };
  $("filterReset").onclick = () => {
    $("magFilter").value = "2.5"; $("tageFilter").value = "7"; $("zeitSlider").value = 7;
    $("zeitAnzeige").textContent = "letzte 7 Tage";
    document.querySelectorAll("#infraKategorien input").forEach((c) => { c.checked = true; });
    $("quakesAn").checked = true; $("infraAn").checked = true; $("favoritenAn").checked = true;
    ladeErdbeben();
    setStatus("Filter zurückgesetzt.");
  };
  $("quakesAn").onchange = (e) => { zustand.quakesAn = e.target.checked; zeichneGlobus(); zeichneKarte(); };
  $("infraAn").onchange = (e) => { zustand.infraAn = e.target.checked; zeichneGlobus(); zeichneKarte(); };
  $("favoritenAn").onchange = (e) => {
    zustand.favoritenGezeichnet = e.target.checked;
    zeichneGlobus(); zeichneKarte();
    setStatus(e.target.checked ? "Favoriten werden gezeichnet." : "Favoriten ausgeblendet (weiterhin lokal gespeichert).");
  };
}

async function fuehreSucheAus() {
  const eingabe = $("suche").value.trim();
  if (!eingabe) return;
  const koord = eingabe.match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,;/]\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (koord) {
    const lat = parseFloat(koord[1]), lon = parseFloat(koord[2]);
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) { setStatus("Koordinaten außerhalb des gültigen Bereichs."); return; }
    waehleOrt(`${lat}, ${lon} (Direkteingabe)`, { lat, lon }, "Direkteingabe");
    fliegeZu({ lat, lon });
    return;
  }
  setStatus("Suche über Nominatim …");
  try {
    const daten = await holeJSON(`https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(eingabe)}`);
    if (!Array.isArray(daten) || daten.length === 0) { setStatus("Kein Suchtreffer (echtes Ergebnis von Nominatim)."); return; }
    const t = daten[0];
    waehleOrt(t.display_name, { lat: parseFloat(t.lat), lon: parseFloat(t.lon) }, "OSM Nominatim");
    fliegeZu({ lat: parseFloat(t.lat), lon: parseFloat(t.lon) });
    setStatus(`Gefunden: ${t.display_name} (Nominatim, ${daten.length} Treffer)`);
  } catch (err) {
    setStatus(`Nominatim nicht erreichbar (${err.message}). Keine Ersatztreffer.`);
  }
}

function start() {
  globusGroesse(); kartenGroesse();
  $("gibsDatum").value = zustand.gibsDatum;
  verdrahte();
  baueInfraFilter();
  zeichneAktivesPanel();
  setzeModus("globus");
  setzeEbene("gibs-satellit");
  einrichtungEingaben(globus.canvas, true);
  einrichtungEingaben(karteObj.canvas, false);
  ladeErdbeben();
  window.addEventListener("resize", () => { globusGroesse(); kartenGroesse(); zeichneGlobus(); zeichneKarte(); });
  setInterval(() => {
    if (autoRotation && zustand.modus === "globus") {
      zustand.lam0 = (zustand.lam0 + 0.35) % 180;
      zeichneGlobus();
    }
  }, 80);
  setStatus("Bereit. Belegte Quellen: USGS, Open-Meteo, NASA GIBS, OSM. Flug-/Schiffsdaten sind bewusst NICHT angebunden.");
}
start();

// v3.2.0: Schnittstelle für die gemeinsame Überwachungs-Zentrale (gleiche Herkunft, nur lokal).
window.FridayKontroll = Object.freeze({
  setView(lat, lng, label = "Ort aus der Zentrale") {
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;
    const geo = { lat, lon: lng };
    waehleOrt(String(label).slice(0, 100), geo, "Friday-Zentrale");
    fliegeZu(geo);
    return true;
  },
  getSelection() {
    const a = zustand.auswahl;
    return a && a.geo ? { lat: a.geo.lat, lng: a.geo.lon, label: a.titel } : null;
  },
});
