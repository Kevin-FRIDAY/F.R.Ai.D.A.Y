/* v3.10.0 Orts-Dossier – Oberfläche. Läuft als Reiter „Dossier“ in der Welt-Zentrale (Überwachungs-Zentrale).
   Holt alles vom Friday-Server (/api/dossier …): der Server sammelt die Quellen, rechnet und schreibt den Bericht;
   hier wird gezeigt, verglichen und gemessen. Bildvergleich und Messen laufen lokal im Browser.
   Nur öffentliche Daten. Jede Angabe zeigt Quelle und Abrufzeit. */
(() => {
  "use strict";
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const token = () => { try { return localStorage.getItem("friday_token") || ""; } catch { return ""; } };
  async function api(pfad, opts = {}) {
    const r = await fetch(pfad, { ...opts, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token()}`, ...(opts.headers || {}) } });
    if (!r.ok) { let m = `Fehler ${r.status}`; try { m = (await r.json()).error || m; } catch {} throw Object.assign(new Error(m), { status: r.status }); }
    return r;
  }
  const zeit = (iso, kurz = false) => { const t = Date.parse(iso || ""); return Number.isFinite(t) ? new Date(t).toLocaleString("de-DE", kurz ? { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" } : { dateStyle: "medium", timeStyle: "short" }) : "–"; };
  const zahl = (n, st = 0) => Number(n).toLocaleString("de-DE", { maximumFractionDigits: st });
  const hinweis = (t, ms = 3500) => { const h = $("#hinweis"); h.textContent = t; h.hidden = false; clearTimeout(hinweis.t); hinweis.t = setTimeout(() => { h.hidden = true; }, ms); };
  const sag = (t) => { try { (window.top.Friday || window.parent.Friday)?.say?.(t, { hinweis: false }); } catch {} };

  let d = null;             // aktuelles Dossier
  let karte = null, basis = null, objektEbene = null, wisch = null, messen = null, karte3d = null;
  const bildUrl = new Map(); // Bild-ID → blob:-Adresse (geladen mit Anmeldung)
  const extraBilder = [];    // vom Nutzer nachgeladene Tagesaufnahmen
  let vgl = { a: null, b: null, modus: "wischen", schwelle: 55, art: "alle" };
  let quellNr = {};

  // ------------------------------------------------------------------ Kartenebenen (Lizenz steht jeweils dabei)
  const EBENEN = {
    esri: { name: "Satellit aktuell (Esri)", neu: () => L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, attribution: "Bilder © Esri, Maxar, Earthstar Geographics u. a." }) },
    osm: { name: "Straßenkarte (OSM)", neu: () => L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap-Mitwirkende (ODbL)" }) },
    topo: { name: "Gelände (OpenTopoMap)", neu: () => L.tileLayer("https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", { maxZoom: 17, attribution: "© OpenStreetMap-Mitwirkende, SRTM · Stil © OpenTopoMap (CC BY-SA)" }) },
  };
  for (const j of [2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025]) {
    EBENEN[`eox-${j}`] = { name: `Sentinel-2 ${j} (10 m)`, jahr: j, neu: () => L.tileLayer(`https://tiles.maps.eox.at/wmts/1.0.0/${j === 2016 ? "s2cloudless" : `s2cloudless-${j}`}_3857/default/g/{z}/{y}/{x}.jpg`, { maxZoom: 17, maxNativeZoom: 15, attribution: `Sentinel-2 cloudless ${j} – s2maps.eu by EOX IT Services GmbH (Contains modified Copernicus Sentinel data ${j}) · ${j === 2016 ? "CC BY 4.0" : "CC BY-NC-SA 4.0"}` }) };
  }
  for (const j of [1985, 1990, 2000]) {
    EBENEN[`landsat-${j}`] = { name: `Landsat ${j} (30 m)`, jahr: j, neu: () => L.tileLayer.wms("https://gibs.earthdata.nasa.gov/wms/epsg3857/best/wms.cgi", { layers: "Landsat_WELD_CorrectedReflectance_TrueColor_Global_Annual", format: "image/jpeg", time: `${j}-12-01`, maxZoom: 16, maxNativeZoom: 13, attribution: `NASA EOSDIS GIBS · Landsat WELD ${j}` }) };
  }

  function karteBauen() {
    if (karte) return;
    karte = L.map("karte", { zoomControl: true, attributionControl: true, preferCanvas: false }).setView([52.52, 13.4], 5);
    karte.attributionControl.setPrefix(false);
    basis = EBENEN.esri.neu().addTo(karte);
    karte.createPane("wischB").style.zIndex = 250;
    karte.on("move zoom resize", wischClip);
    karte.on("click", messKlick);
    $("#karte-quelle").textContent = "Karte: " + EBENEN.esri.name;
  }

  function basisSetzen(id) {
    if (!EBENEN[id]) return;
    if (basis) karte.removeLayer(basis);
    basis = EBENEN[id].neu().addTo(karte);
    basis.bringToBack();
    $("#karte-quelle").textContent = "Karte: " + EBENEN[id].name;
  }

  function objektZeichnen() {
    if (objektEbene) karte.removeLayer(objektEbene);
    objektEbene = L.featureGroup().addTo(karte);
    if (d.geometrie) L.geoJSON(d.geometrie, { style: { color: "#ff8a1e", weight: 2.5, fillOpacity: 0.06, dashArray: "6 4" } }).bindTooltip(esc(d.name)).addTo(objektEbene);
    else L.circleMarker([d.ort.lat, d.ort.lon], { radius: 8, color: "#ff8a1e", weight: 3, fillOpacity: 0.3 }).bindTooltip(esc(d.name)).addTo(objektEbene);
    for (const t of d.tabellen || []) for (const z of t.zeilen || []) {
      if (!z._geo) continue;
      const linie = z._geo.type === "LineString";
      L.geoJSON(z._geo, { style: { color: t.id === "bahnen" ? "#ffd36b" : "#46d98f", weight: linie ? 5 : 2, fillOpacity: 0.25 }, pointToLayer: (_, ll) => L.circleMarker(ll, { radius: 5, color: "#46d98f" }) })
        .bindPopup(`<b>${esc(z.bezeichnung || z.name || t.titel)}</b><br>${esc(t.titel)}${z.laenge && z.laenge !== "–" ? `<br>Länge: ${esc(z.laenge)}` : ""}${z.groesse && z.groesse !== "–" ? `<br>Größe: ${esc(z.groesse)}` : ""}<br><small>Quelle: ${esc(t.quellen.join(", "))}</small>`).addTo(objektEbene);
    }
    const [w, s, e, n] = d.ort.bbox || [];
    if (Number.isFinite(w)) karte.fitBounds([[s, w], [n, e]], { padding: [24, 24], maxZoom: 16 });
    else karte.setView([d.ort.lat, d.ort.lon], 14);
    setTimeout(() => karte.invalidateSize(), 50);
  }

  // ------------------------------------------------------------------ Wischen (zwei Karten-Zeitstände übereinander)
  function wischStart() {
    const an = !wisch;
    $("#k-wisch").classList.toggle("an", an);
    $("#wisch-leiste").hidden = !an;
    if (!an) { wischEnde(); return; }
    const opt = Object.entries(EBENEN).map(([id, e]) => `<option value="${id}">${esc(e.name)}</option>`).join("");
    $("#w-a").innerHTML = opt; $("#w-b").innerHTML = opt;
    $("#w-a").value = "eox-2017"; $("#w-b").value = "esri";
    wisch = { a: null, b: null, linie: document.createElement("div") };
    wisch.linie.className = "wisch-linie";
    $(".karte-wrap").appendChild(wisch.linie);
    wischEbenen();
  }
  function wischEbenen() {
    if (!wisch) return;
    if (wisch.a) karte.removeLayer(wisch.a);
    if (wisch.b) karte.removeLayer(wisch.b);
    if (basis) { karte.removeLayer(basis); basis = null; }
    const A = EBENEN[$("#w-a").value], B = EBENEN[$("#w-b").value];
    wisch.a = A.neu().addTo(karte);
    wisch.b = B.neu(); wisch.b.options.pane = "wischB"; wisch.b.addTo(karte);
    $("#karte-quelle").textContent = `Links: ${A.name} · Rechts: ${B.name}`;
    wischClip();
  }
  function wischClip() {
    if (!wisch || !karte) return;
    const pane = karte.getPane("wischB");
    const groesse = karte.getSize();
    const x = (groesse.x * Number($("#w-regler").value)) / 100;
    const nw = karte.containerPointToLayerPoint([0, 0]), se = karte.containerPointToLayerPoint(groesse);
    pane.style.clip = `rect(${nw.y}px, ${se.x}px, ${se.y}px, ${nw.x + x}px)`;
    wisch.linie.style.left = `${x}px`;
  }
  function wischEnde() {
    if (wisch?.a) karte.removeLayer(wisch.a);
    if (wisch?.b) karte.removeLayer(wisch.b);
    wisch?.linie.remove();
    wisch = null;
    karte.getPane("wischB").style.clip = "";
    basisSetzen($("#k-basis").value);
  }

  // ------------------------------------------------------------------ Messen (lokal: Haversine + sphärische Fläche)
  const R = 6371008.8, rad = (g) => (g * Math.PI) / 180;
  const abst = (a, b) => { const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
  const flaeche = (p) => { if (p.length < 3) return 0; let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += rad(b.lng - a.lng) * (2 + Math.sin(rad(a.lat)) + Math.sin(rad(b.lat))); } return Math.abs((s * R * R) / 2); };
  const lText = (m) => (m >= 10000 ? `${zahl(m / 1000, 1)} km` : `${zahl(m)} m`);
  const fText = (m2) => (m2 >= 1e6 ? `${zahl(m2 / 1e6, 2)} km²` : m2 >= 1e4 ? `${zahl(m2 / 1e4, 1)} ha` : `${zahl(m2)} m²`);
  function messStart() {
    if (messen) { messEnde(); return; }
    messen = { punkte: [], ebene: L.layerGroup().addTo(karte) };
    $("#k-messen").classList.add("an");
    messInfo();
  }
  function messKlick(e) {
    if (!messen) return;
    messen.punkte.push(e.latlng);
    messen.ebene.clearLayers();
    L.polyline(messen.punkte, { color: "#ff8a1e", weight: 3 }).addTo(messen.ebene);
    if (messen.punkte.length >= 3) L.polygon(messen.punkte, { color: "#ff8a1e", weight: 1, fillOpacity: 0.12, dashArray: "4 4" }).addTo(messen.ebene);
    messen.punkte.forEach((p) => L.circleMarker(p, { radius: 4, color: "#fff", weight: 2, fillColor: "#ff8a1e", fillOpacity: 1 }).addTo(messen.ebene));
    messInfo();
  }
  function messInfo() {
    const p = messen.punkte;
    let s = 0; for (let i = 1; i < p.length; i++) s += abst(p[i - 1], p[i]);
    const el = $("#mess-info");
    el.hidden = false;
    el.innerHTML = p.length < 2 ? "Tippe Punkte auf die Karte (2 = Strecke, ab 3 = auch Fläche)." : `Strecke: <b>${lText(s)}</b>${p.length >= 3 ? ` · Fläche: <b>${fText(flaeche(p))}</b>` : ""}<button type="button" id="mess-weg">Neu</button><button type="button" id="mess-zu">Fertig</button>`;
    $("#mess-weg")?.addEventListener("click", (ev) => { ev.stopPropagation(); messen.punkte = []; messen.ebene.clearLayers(); messInfo(); });
    $("#mess-zu")?.addEventListener("click", (ev) => { ev.stopPropagation(); messEnde(); });
  }
  function messEnde() { messen?.ebene.remove(); messen = null; $("#k-messen").classList.remove("an"); $("#mess-info").hidden = true; }

  // ------------------------------------------------------------------ 3D-Ansicht (MapLibre + offenes Höhenmodell, erst beim Antippen geladen)
  function ladeSkript(src, sri) {
    return new Promise((ok, fehler) => {
      const s = document.createElement("script"); s.src = src; s.crossOrigin = "anonymous"; if (sri) s.integrity = sri;
      s.onload = ok; s.onerror = () => fehler(new Error("3D-Bibliothek lädt nicht")); document.head.appendChild(s);
    });
  }
  async function dreiD() {
    const box = $("#karte3d");
    if (!box.hidden) { box.hidden = true; $("#k-3d").classList.remove("an"); return; }
    try {
      if (!window.maplibregl) {
        const css = document.createElement("link"); css.rel = "stylesheet"; css.href = "https://cdn.jsdelivr.net/npm/maplibre-gl@4.7.1/dist/maplibre-gl.css"; css.integrity = "sha384-MinO0mNliZ3vwppuPOUnGa+iq619pfMhLVUXfC4LHwSCvF9H+6P/KO4Q7qBOYV5V"; css.crossOrigin = "anonymous"; document.head.appendChild(css);
        await ladeSkript("https://cdn.jsdelivr.net/npm/maplibre-gl@4.7.1/dist/maplibre-gl.js", "sha384-SYKAG6cglRMN0RVvhNeBY0r3FYKNOJtznwA0v7B5Vp9tr31xAHsZC0DqkQ/pZDmj");
      }
      box.hidden = false; $("#k-3d").classList.add("an");
      if (karte3d) karte3d.remove();
      const flaechen = { type: "FeatureCollection", features: [] };
      for (const t of d.tabellen || []) for (const z of t.zeilen || []) if (z._geo?.type === "Polygon") flaechen.features.push({ type: "Feature", geometry: z._geo, properties: { h: 18 } });
      karte3d = new maplibregl.Map({
        container: box, center: [d.ort.lon, d.ort.lat], zoom: Math.max(10, karte.getZoom() - 0.5), pitch: 62, bearing: -20, maxPitch: 80, attributionControl: { compact: true },
        style: { version: 8, sources: {
          sat: { type: "raster", tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"], tileSize: 256, attribution: "Bilder © Esri, Maxar, Earthstar Geographics" },
          dem: { type: "raster-dem", tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"], encoding: "terrarium", tileSize: 256, maxzoom: 14, attribution: "Höhenmodell: Mapzen/AWS Terrain Tiles (SRTM, GMTED, USGS u. a.)" },
          umriss: { type: "geojson", data: d.geometrie ? { type: "Feature", geometry: d.geometrie, properties: {} } : { type: "FeatureCollection", features: [] } },
          teile: { type: "geojson", data: flaechen },
        }, layers: [
          { id: "sat", type: "raster", source: "sat" },
          { id: "umriss", type: "line", source: "umriss", paint: { "line-color": "#ff8a1e", "line-width": 2.5 } },
          { id: "teile", type: "fill-extrusion", source: "teile", paint: { "fill-extrusion-color": "#46d98f", "fill-extrusion-height": ["get", "h"], "fill-extrusion-opacity": 0.75 } },
        ], terrain: { source: "dem", exaggeration: 1.4 } },
      });
      karte3d.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "bottom-right");
      $("#karte-quelle").textContent = "3D: Esri-Satellit über offenem Höhenmodell (Höhe 1,4-fach überhöht). Gebäudehöhen sind Platzhalter, keine Messwerte.";
    } catch (e) { box.hidden = true; hinweis(e.message); }
  }

  // ------------------------------------------------------------------ Aufbau eines Dossiers
  const chipQ = (id) => `<span class="chip">${esc(qName(id))}${quellNr[id] ? ` [${quellNr[id]}]` : ""}</span>`;
  const qName = (id) => (d?.quellen || []).find((q) => q.id === id)?.name || id;
  const sup = (ids = []) => [...new Set(ids)].map((id) => (quellNr[id] ? `<sup title="${esc(qName(id))}">[${quellNr[id]}]</sup>` : "")).join("");

  function zeigeDossier(neu) {
    d = neu;
    quellNr = Object.fromEntries((d.quellen || []).map((q, i) => [q.id, i + 1]));
    $("#leer").hidden = true; $("#dossier").hidden = false;
    $("#d-icon").textContent = d.typ.icon || "◎";
    $("#d-name").textContent = d.name;
    $("#d-typ").textContent = `${d.typ.name} · ${d.ort.lat.toFixed(4)}, ${d.ort.lon.toFixed(4)} · aktualisiert ${zeit(d.aktualisiert)}`;
    $("#b-auto").checked = Boolean(d.auto?.an);
    $("#b-auto-std").value = String(d.auto?.stunden || 24);
    if (!$("#b-auto-std").value) $("#b-auto-std").value = "24";
    karteBauen();
    objektZeichnen();
    for (const s of $$(".seite")) s.innerHTML = "";
    seiteUebersicht(); seiteTechnik(); seiteBilder(); seiteVergleich(); seiteBericht(); seiteQuellen();
    const sel = $("#gespeichert"); if ([...sel.options].some((o) => o.value === d.id)) sel.value = d.id;
    try { localStorage.setItem("friday_dossier_letztes", d.id); } catch {}
  }

  function seiteUebersicht() {
    const s = $('.seite[data-s="uebersicht"]');
    const q = d.qualitaet || {};
    const farbe = q.stufe === "hoch" ? "var(--gruen)" : q.stufe === "mittel" ? "var(--gelb)" : "var(--rot)";
    const wichtig = ["iata", "icao", "bahnen_anzahl", "einwohner", "flaeche", "hoehe", "laenge", "leistung", "fahrgaeste", "eroeffnet", "betreiber", "land", "verwaltung", "dichte", "hoehe_bauwerk", "etagen", "spannweite", "anlagen", "bahnsteige", "gleise", "tiefe"];
    const gesehen = new Set();
    const kacheln = [];
    for (const f of wichtig) for (const a of d.angaben.filter((x) => x.feld === f)) {
      if (gesehen.has(f) && a.quelle !== "friday") continue;
      gesehen.add(f);
      kacheln.push(`<div class="kachel"><span>${esc(a.label)}</span><b>${esc(a.wert)}</b><span class="q">${esc(qName(a.quelle))}${a.bestaetigt?.length ? ` + ${a.bestaetigt.length} bestätigt` : ""}${a.stand ? ` · ${esc(a.stand)}` : ""}</span></div>`);
      if (kacheln.length >= 12) break;
    }
    const uf = d.umfeld || {};
    s.innerHTML = `
      <div class="karte-k qual"><div class="ring" style="--w:${q.wert || 0};--farbe:${farbe}">${q.wert ?? "–"}</div>
        <div><b>Datenqualität ${esc(q.stufe || "")}</b><div class="q">Vollständigkeit ${q.vollstaendigkeit ?? "–"} % · ${q.bestaetigt ?? 0}/${q.verglichen ?? 0} Abgleiche stimmig · ${q.quellenOk}/${q.quellenGesamt} Quellen erreicht · Stand ${esc(zeit(d.aktualisiert))}</div>
        ${d.fehlend?.length ? `<div class="q">Nicht gefunden: ${esc(d.fehlend.map((f) => f.label).join(", "))}</div>` : ""}</div></div>
      ${d.eingeschraenkt ? `<div class="karte-k">⚠ Eingeschränktes Dossier: Bei diesem Objekt zeigt Friday nur Name, Lage und Lexikon-Kurztext.</div>` : ""}
      ${d.kurztext ? `<div class="karte-k kurz">${esc(d.kurztext.text)} ${sup(["wikipedia"])}<div class="q">Wikipedia (CC BY-SA 4.0) · <a href="${esc(d.kurztext.link)}" target="_blank" rel="noopener">Artikel</a> · Artikelstand ${esc(zeit(d.kurztext.stand))} · abgerufen ${esc(zeit(d.kurztext.zeit))}</div></div>` : `<div class="karte-k fehlt">Kein Lexikon-Artikel verknüpft.</div>`}
      <h3>Kennzahlen</h3><div class="kacheln">${kacheln.join("") || '<p class="fehlt">Keine Kennzahlen gefunden.</p>'}</div>
      ${Object.values(d.merkmale || {}).some((m) => m.anzahl) ? `<h3>Öffentlich kartiert (OpenStreetMap)</h3><div class="kacheln">${Object.values(d.merkmale).filter((m) => m.anzahl).map((m) => `<div class="kachel"><span>${esc(m.name)}</span><b>${zahl(m.anzahl)}</b></div>`).join("")}</div>` : ""}
      <h3>Umfeld jetzt</h3><div class="karte-k">
        ${uf.wetter ? `<div>🌡 ${zahl(uf.wetter.temperatur, 1)} °C · 💨 ${zahl(uf.wetter.wind)} km/h · ☁ ${zahl(uf.wetter.wolken)} % <span class="q">Open-Meteo · ${esc(zeit(uf.wetter.zeit))}</span></div>` : '<div class="fehlt">Wetter nicht abrufbar.</div>'}
        ${uf.beben?.length ? `<div>Erdbeben (30 Tage, 300 km): ${uf.beben.map((b) => `M ${zahl(b.staerke, 1)} · ${esc(b.ort)} · ${b.abstandKm} km`).join(" | ")} <span class="q">USGS</span></div>` : '<div class="q">Keine Erdbeben ab M 2,5 im Umkreis von 300 km (30 Tage) · USGS</div>'}
      </div>
      ${d.verlauf?.length ? `<h3>Änderungen seit früheren Fassungen</h3>${d.verlauf.slice(0, 5).map((v) => `<div class="karte-k"><b>${esc(zeit(v.zeit))}</b> · ${v.anzahl ? `${v.anzahl} Änderung(en)` : "keine Änderungen"}${v.aenderungen?.length ? `<ul>${v.aenderungen.slice(0, 8).map((a) => `<li>${esc(a.text)} <span class="q">${esc(qName(a.quelle))}</span></li>`).join("")}</ul>` : ""}</div>`).join("")}` : ""}`;
  }

  function tabelle(t) {
    return `<h3>${esc(t.titel)}</h3><div class="tab-wrap"><table><tr>${t.spalten.map((c) => `<th>${esc(c.titel)}</th>`).join("")}</tr>${t.zeilen.map((z) => `<tr>${t.spalten.map((c) => `<td>${z[c.id] == null || z[c.id] === "–" ? '<span class="fehlt">–</span>' : esc(z[c.id])}</td>`).join("")}</tr>`).join("")}</table></div><div class="q">Quelle: ${t.quellen.map(chipQ).join("")}${t.id === "bahnen" ? " · „Länge (Karte gemessen)“ rechnet Friday aus der OSM-Linie nach" : ""}</div>`;
  }
  function seiteTechnik() {
    const s = $('.seite[data-s="technik"]');
    const tabs = (d.tabellen || []).filter((t) => t.zeilen?.length).map(tabelle).join("");
    const leer = (d.tabellen || []).filter((t) => !t.zeilen?.length).map((t) => `<div class="karte-k fehlt">${esc(t.titel)}: keine Einträge in den erreichbaren Quellen.</div>`).join("");
    s.innerHTML = `${tabs}${leer}
      <h3>Alle Angaben</h3><div class="tab-wrap"><table><tr><th>Angabe</th><th>Wert</th><th>Quelle</th><th>Stand / abgerufen</th></tr>
      ${d.angaben.map((a) => `<tr><td>${esc(a.label)}</td><td>${/^https?:\/\//.test(a.wert) ? `<a href="${esc(a.wert)}" target="_blank" rel="noopener">${esc(a.wert)}</a>` : esc(a.wert)}</td><td>${chipQ(a.quelle)}${(a.bestaetigt || []).map(chipQ).join("")}${a.basis ? `<div class="q">berechnet aus ${esc(a.basis.map(qName).join(", "))}</div>` : ""}</td><td class="q">${esc(a.stand || "")}<br>${esc(zeit(a.zeit, true))}</td></tr>`).join("")}
      ${(d.fehlend || []).map((f) => `<tr><td>${esc(f.label)}</td><td class="fehlt">nicht gefunden</td><td class="q">geprüft: ${esc(f.geprueft.map(qName).join(", "))}</td><td></td></tr>`).join("")}
      </table></div>`;
  }

  // ------------------------------------------------------------------ Bilder
  const alleBilder = () => [...(d.bilder || []), ...extraBilder];
  const satBilder = () => alleBilder().filter((b) => b.art !== "foto");
  async function holeBild(b) {
    if (b.art === "foto") return b.url;
    if (bildUrl.has(b.id)) return bildUrl.get(b.id);
    const r = await api(`/api/dossier/${encodeURIComponent(d.id)}/bild/${encodeURIComponent(b.id)}`);
    const url = URL.createObjectURL(await r.blob());
    bildUrl.set(b.id, url);
    return url;
  }
  function seiteBilder() {
    const s = $('.seite[data-s="bilder"]');
    if (d.eingeschraenkt) { s.innerHTML = '<p class="fehlt">Bei diesem Objekt zeigt Friday keine Bilder.</p>'; return; }
    const heute = new Date().toISOString().slice(0, 10);
    s.innerHTML = `
      <div class="galerie-werkzeug">
        <label>Sortieren <select id="g-sort"><option value="neu">Datum: neu → alt</option><option value="alt">Datum: alt → neu</option><option value="aufl">Auflösung: scharf → grob</option><option value="quelle">Quelle</option></select></label>
        <label>Tagesaufnahme <input type="date" id="g-datum" min="2015-11-28" max="${heute}" value="${new Date(Date.now() - 400 * 864e5).toISOString().slice(0, 7)}-15"></label>
        <select id="g-tquelle"><option value="hls">HLS Sentinel-2 (30 m)</option><option value="modis">MODIS (250 m)</option></select>
        <button type="button" class="leise-btn" id="g-laden">+ laden</button>
      </div>
      <p class="q">A/B wählt Bilder für den Bildvergleich. Jahresmosaike sind wolkenfrei aus vielen Aufnahmen zusammengesetzt; Tagesaufnahmen zeigen genau einen Tag (Wolken möglich, nicht jeder Tag hat einen Überflug).</p>
      <div class="galerie" id="galerie"></div>`;
    $("#g-sort").addEventListener("change", galerie);
    $("#g-laden").addEventListener("click", () => {
      const datum = $("#g-datum").value, qq = $("#g-tquelle").value;
      if (!/^\d{4}-\d\d-\d\d$/.test(datum)) return;
      const id = `${qq}-${datum}`;
      if (alleBilder().some((b) => b.id === id)) return hinweis("Dieses Bild ist schon in der Galerie.");
      const vorlage = d.bilder.find((b) => b.quelle === "modis") || {};
      extraBilder.push({ ...vorlage, id, quelle: qq, name: qq === "hls" ? "NASA HLS Sentinel-2 (GIBS)" : "NASA MODIS Terra (GIBS)", art: "Tagesaufnahme (Wolken möglich)", aufloesungM: qq === "hls" ? 30 : 250, datum, sortDatum: datum, jahr: Number(datum.slice(0, 4)), hinweis: null, lizenz: "NASA-Daten, frei nutzbar (Quellenangabe erbeten)", nennung: qq === "hls" ? "NASA EOSDIS GIBS · HLS S30" : "NASA EOSDIS GIBS · MODIS Terra" });
      galerie(); seiteVergleich();
    });
    galerie();
  }
  function galerie() {
    const sort = $("#g-sort")?.value || "neu";
    const l = [...alleBilder()];
    const dat = (b) => b.sortDatum || b.datum || "";
    if (sort === "neu") l.sort((a, b) => dat(b).localeCompare(dat(a)));
    if (sort === "alt") l.sort((a, b) => dat(a).localeCompare(dat(b)));
    if (sort === "aufl") l.sort((a, b) => (a.aufloesungM || 0.1) - (b.aufloesungM || 0.1));
    if (sort === "quelle") l.sort((a, b) => String(a.name).localeCompare(String(b.name)));
    const g = $("#galerie");
    g.innerHTML = l.map((b) => `<div class="bild ${b.hinweis ? "grob" : ""}" data-id="${esc(b.id)}">
      <div class="flaeche">${b.art === "foto" ? `<img loading="lazy" src="${esc(b.url)}" alt="${esc(b.titel || b.name)}">` : "wird geladen …"}</div>
      ${b.art !== "foto" ? `<div class="wahl"><button type="button" data-ab="a" class="${vgl.a === b.id ? "an" : ""}">A</button><button type="button" data-ab="b" class="${vgl.b === b.id ? "an" : ""}">B</button></div>` : ""}
      <div class="text"><b>${esc(b.datum || "")} · ${esc(b.name)}</b><span class="q">${b.aufloesungM ? `${b.aufloesungM} m/Pixel · ` : ""}${esc(b.art === "foto" ? `Foto · ${b.urheber || ""}` : b.art)} · ${esc(b.lizenz)}${b.hinweis ? ` · ⚠ ${esc(b.hinweis)}` : ""}</span></div></div>`).join("");
    const io = new IntersectionObserver((eintraege) => {
      for (const e of eintraege) {
        if (!e.isIntersecting) continue;
        io.unobserve(e.target);
        const b = alleBilder().find((x) => x.id === e.target.dataset.id);
        if (!b || b.art === "foto") continue;
        const f = e.target.querySelector(".flaeche");
        holeBild(b).then((u) => { f.innerHTML = `<img src="${u}" alt="${esc(b.name)} ${esc(b.datum)}">`; }).catch((err) => { f.textContent = err.message; f.classList.add("fehlt"); });
      }
    }, { root: null, rootMargin: "200px" });
    $$(".bild", g).forEach((el) => io.observe(el));
    g.onclick = (ev) => {
      const karteEl = ev.target.closest(".bild"); if (!karteEl) return;
      const b = alleBilder().find((x) => x.id === karteEl.dataset.id);
      const ab = ev.target.closest("[data-ab]")?.dataset.ab;
      if (ab) { vgl[ab] = b.id; galerie(); seiteVergleich(); hinweis(`Bild ${ab.toUpperCase()}: ${b.name} ${b.datum}`); return; }
      const img = karteEl.querySelector("img"); if (!img) return;
      const gr = $("#gross"); gr.hidden = false; $("img", gr).src = img.src;
      $("p", gr).textContent = `${b.name} · ${b.datum || ""} · ${b.aufloesungM ? b.aufloesungM + " m/Pixel · " : ""}${b.art} · Lizenz: ${b.lizenz} · ${b.nennung || b.urheber || ""}`;
    };
  }

  // ------------------------------------------------------------------ Bildvergleich: Wischen, Nebeneinander, Veränderungen
  function seiteVergleich() {
    const s = $('.seite[data-s="vergleich"]');
    if (d.eingeschraenkt) { s.innerHTML = '<p class="fehlt">Nicht verfügbar.</p>'; return; }
    const l = satBilder().filter((b) => b.quelle === "eox" || b.quelle === "landsat" || b.quelle === "hls" || b.quelle === "modis");
    if (!vgl.a || !l.some((b) => b.id === vgl.a)) vgl.a = (l.filter((b) => b.quelle === "eox").sort((a, b) => a.jahr - b.jahr)[0] || l[0])?.id;
    if (!vgl.b || !l.some((b) => b.id === vgl.b)) vgl.b = (l.filter((b) => b.quelle === "eox").sort((a, b) => b.jahr - a.jahr)[0] || l[1])?.id;
    const opt = (sel) => l.map((b) => `<option value="${esc(b.id)}" ${b.id === sel ? "selected" : ""}>${esc(b.datum)} · ${esc(b.name)} (${b.aufloesungM} m)</option>`).join("");
    s.innerHTML = `
      <div class="vgl-auswahl"><b>A</b><select id="v-a">${opt(vgl.a)}</select><b>B</b><select id="v-b">${opt(vgl.b)}</select></div>
      <div class="vgl-modus"><button type="button" data-m="wischen">⇆ Wischen</button><button type="button" data-m="neben">◫ Nebeneinander</button><button type="button" data-m="aenderung">◎ Veränderungen</button></div>
      <div id="v-buehne"></div>
      <div class="vgl-ergebnis" id="v-ergebnis"></div>
      <p class="q">Gleiche Quelle vergleichen (z. B. Sentinel-2 2017 ↔ 2025): gleicher Ausschnitt, gleiche Auflösung. Zwischen verschiedenen Quellen täuschen Farben und Schärfe Veränderungen vor.</p>
      ${(d.bildvergleiche || []).length ? `<h3>Gespeicherte Vergleiche</h3><ul>${d.bildvergleiche.slice().reverse().map((v) => `<li>${esc(v.a)} ↔ ${esc(v.b)}: <b>${zahl(v.anteil, 1)} %</b> ${v.art === "bebaut" ? "neu bebaut" : "verändert"} <span class="q">${esc(zeit(v.zeit))} · Schwelle ${v.schwelle}${v.art === "bebaut" ? " · nur neu bebaut" : ""}</span></li>`).join("")}</ul>` : ""}`;
    $("#v-a").addEventListener("change", (e) => { vgl.a = e.target.value; vergleichZeigen(); });
    $("#v-b").addEventListener("change", (e) => { vgl.b = e.target.value; vergleichZeigen(); });
    $$(".vgl-modus button", s).forEach((b) => b.addEventListener("click", () => { vgl.modus = b.dataset.m; vergleichZeigen(); }));
    if ($('.seite[data-s="vergleich"]').hidden === false) vergleichZeigen();
  }

  async function vergleichZeigen() {
    const buehne = $("#v-buehne"), erg = $("#v-ergebnis");
    if (!buehne) return;
    $$(".vgl-modus button").forEach((b) => b.classList.toggle("an", b.dataset.m === vgl.modus));
    const A = alleBilder().find((b) => b.id === vgl.a), B = alleBilder().find((b) => b.id === vgl.b);
    if (!A || !B) { buehne.innerHTML = '<p class="fehlt">Bitte zwei Bilder wählen.</p>'; return; }
    buehne.innerHTML = '<p class="q">Bilder werden geladen …</p>'; erg.innerHTML = "";
    let ua, ub;
    try { [ua, ub] = await Promise.all([holeBild(A), holeBild(B)]); }
    catch (e) { buehne.innerHTML = `<p class="fehlt">${esc(e.message)}</p>`; return; }
    const etA = `${A.datum} · ${A.name.split(" (")[0]}`, etB = `${B.datum} · ${B.name.split(" (")[0]}`;
    if (vgl.modus === "neben") {
      buehne.innerHTML = `<div class="nebeneinander"><figure><img src="${ua}" alt="A"><figcaption>A: ${esc(etA)} · ${A.aufloesungM} m</figcaption></figure><figure><img src="${ub}" alt="B"><figcaption>B: ${esc(etB)} · ${B.aufloesungM} m</figcaption></figure></div>`;
      return;
    }
    if (vgl.modus === "wischen") {
      buehne.innerHTML = `<div class="vgl-buehne"><img src="${ub}" alt="B"><div class="oben"><img src="${ua}" alt="A"></div><div class="griff"></div><span class="etikett" style="left:6px">A ${esc(etA)}</span><span class="etikett" style="right:6px">B ${esc(etB)}</span></div>
        <input type="range" id="v-regler" min="0" max="100" value="50" style="width:100%;accent-color:#ff8a1e" aria-label="Wischregler">`;
      const oben = $(".vgl-buehne .oben"), griff = $(".vgl-buehne .griff");
      const setz = (p) => { oben.style.clipPath = `inset(0 ${100 - p}% 0 0)`; griff.style.left = `${p}%`; $("#v-regler").value = p; };
      setz(50);
      $("#v-regler").addEventListener("input", (e) => setz(Number(e.target.value)));
      const stage = $(".vgl-buehne");
      const zieh = (e) => { const r = stage.getBoundingClientRect(); setz(Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100))); };
      stage.addEventListener("pointerdown", (e) => { stage.setPointerCapture(e.pointerId); zieh(e); stage.onpointermove = zieh; });
      stage.addEventListener("pointerup", () => { stage.onpointermove = null; });
      return;
    }
    // Veränderungen: Pixelvergleich lokal im Browser
    const [ia, ib] = await Promise.all([ladeImg(ua), ladeImg(ub)]);
    const w = Math.min(ia.naturalWidth, ib.naturalWidth), h = Math.min(ia.naturalHeight, ib.naturalHeight);
    const pa = pixel(ia, w, h), pb = pixel(ib, w, h);
    buehne.innerHTML = `<div class="vgl-buehne"><canvas id="v-canvas" width="${w}" height="${h}"></canvas></div>`;
    erg.innerHTML = `<div class="vgl-regler"><label class="q">Was markieren <select id="v-art"><option value="alle"${vgl.art === "alle" ? " selected" : ""}>alle Veränderungen</option><option value="bebaut"${vgl.art === "bebaut" ? " selected" : ""}>nur neu bebaut / versiegelt (grün → grau)</option></select></label>
      <label class="q">Empfindlichkeit (Schwelle) <b id="v-schw">${vgl.schwelle}</b><input type="range" id="v-schwelle" min="15" max="140" value="${vgl.schwelle}"></label></div>
      <div id="v-anteil" class="karte-k"></div><button type="button" class="leise-btn" id="v-speichern">Ergebnis im Dossier speichern</button>
      <p class="q">Rot = Flächen (je 6 × 6 Bildpunkte), die sich zwischen A und B deutlich unterscheiden. Farbe und Helligkeit beider Bilder werden vorher angeglichen. Felder, Jahreszeit, Schatten, Wolken und verschiedene Sensoren können Veränderungen vortäuschen – „nur neu bebaut“ blendet das meiste davon aus. Das ist ein Sichthinweis, keine Messung.</p>`;
    let anteil = 0;
    const zeichne = () => {
      anteil = unterschied(pa, pb, w, h, vgl.schwelle, $("#v-canvas"), vgl.art);
      $("#v-anteil").innerHTML = `<b>${zahl(anteil, 1)} %</b> der Fläche ${vgl.art === "bebaut" ? "neu bebaut/versiegelt (Hinweis)" : "verändert"} (A ${esc(etA)} → B ${esc(etB)})`;
    };
    zeichne();
    $("#v-schwelle").addEventListener("input", (e) => { vgl.schwelle = Number(e.target.value); $("#v-schw").textContent = vgl.schwelle; zeichne(); });
    $("#v-art").addEventListener("change", (e) => { vgl.art = e.target.value; zeichne(); });
    $("#v-speichern").addEventListener("click", async () => {
      try {
        const r = await api(`/api/dossier/${encodeURIComponent(d.id)}/bildvergleich`, { method: "POST", body: JSON.stringify({ a: A.id, b: B.id, anteil, schwelle: vgl.schwelle, art: vgl.art }) });
        const j = await r.json();
        d.analyse = j.analyse; d.bildvergleiche = j.bildvergleiche;
        seiteBericht(); hinweis("Im Dossier gespeichert – steht jetzt auch im Bericht.");
      } catch (e) { hinweis(e.message); }
    });
  }
  const ladeImg = (src) => new Promise((ok, f) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => f(new Error("Bild lädt nicht")); i.src = src; });
  function pixel(img, w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h); return x.getImageData(0, 0, w, h); }
  /** Unterschied zweier Bilder. B wird je Farbkanal an A angeglichen (Mittelwert + Streuung), dann in
   *  6×6-Blöcken verglichen (glättet Rauschen und kleine Versätze). art "bebaut": nur Blöcke, die in A
   *  grün und in B grau-hell sind. Gibt den veränderten Flächenanteil in % zurück. */
  function unterschied(a, b, w, h, schwelle, canvas, art = "alle") {
    const n = w * h, A = a.data, B = b.data;
    const ma = [0, 0, 0], mb = [0, 0, 0], sa = [0, 0, 0], sb = [0, 0, 0];
    for (let i = 0; i < n * 4; i += 4) for (let k = 0; k < 3; k++) { ma[k] += A[i + k]; mb[k] += B[i + k]; }
    for (let k = 0; k < 3; k++) { ma[k] /= n; mb[k] /= n; }
    for (let i = 0; i < n * 4; i += 4) for (let k = 0; k < 3; k++) { sa[k] += (A[i + k] - ma[k]) ** 2; sb[k] += (B[i + k] - mb[k]) ** 2; }
    const fak = [0, 1, 2].map((k) => { const x = Math.sqrt(sa[k] / n), y = Math.sqrt(sb[k] / n); return y > 1 ? x / y : 1; });
    const ctx = canvas.getContext("2d");
    const out = ctx.createImageData(w, h);
    const BL = 6;
    let veraendert = 0, gesamt = 0;
    for (let by = 0; by < h; by += BL) for (let bx = 0; bx < w; bx += BL) {
      const ca = [0, 0, 0], cb = [0, 0, 0]; let z = 0;
      const ye = Math.min(h, by + BL), xe = Math.min(w, bx + BL);
      for (let y = by; y < ye; y++) for (let x = bx; x < xe; x++) {
        const i = (y * w + x) * 4; z++;
        for (let k = 0; k < 3; k++) { ca[k] += A[i + k]; cb[k] += (B[i + k] - mb[k]) * fak[k] + ma[k]; }
      }
      for (let k = 0; k < 3; k++) { ca[k] /= z; cb[k] /= z; }
      const dist = Math.hypot(ca[0] - cb[0], ca[1] - cb[1], ca[2] - cb[2]);
      let treffer = dist > schwelle;
      if (treffer && art === "bebaut") {
        const gruenA = ca[1] - (ca[0] + ca[2]) / 2;
        const hellB = (cb[0] + cb[1] + cb[2]) / 3, buntB = Math.max(...cb) - Math.min(...cb);
        treffer = gruenA > 4 && hellB > 95 && buntB < 30;
      }
      gesamt += z; if (treffer) veraendert += z;
      for (let y = by; y < ye; y++) for (let x = bx; x < xe; x++) {
        const i = (y * w + x) * 4, grau = ((B[i] + B[i + 1] + B[i + 2]) / 3) * 0.55;
        if (treffer) { out.data[i] = 255 * 0.75 + grau * 0.25; out.data[i + 1] = 40; out.data[i + 2] = 60; }
        else { out.data[i] = grau; out.data[i + 1] = grau; out.data[i + 2] = grau; }
        out.data[i + 3] = 255;
      }
    }
    ctx.putImageData(out, 0, 0);
    return gesamt ? (veraendert / gesamt) * 100 : 0;
  }

  // ------------------------------------------------------------------ Bericht + Quellen
  function seiteBericht() {
    const s = $('.seite[data-s="bericht"]');
    s.innerHTML = `${(d.analyse || []).map((a) => `<h3>${esc(a.titel)}</h3>${a.saetze.map((x) => `<p class="satz">${esc(x.text)}${sup(x.quellen)}</p>`).join("")}`).join("")}
      <p class="q">Der Bericht wird regelbasiert aus den gesammelten Daten geschrieben – Friday erfindet nichts dazu. Zahlen in [ ] verweisen aufs Quellenverzeichnis.</p>`;
  }
  function seiteQuellen() {
    const s = $('.seite[data-s="quellen"]');
    const st = { ok: ["✓", "gruen", "erreicht"], leer: ["○", "grau", "keine Daten"], fehler: ["✕", "rot", "nicht erreichbar"] };
    s.innerHTML = `<h3>Quellenverzeichnis</h3><ol class="qliste">${(d.quellen || []).map((q) => { const [i, f, t] = st[q.status] || st.leer; return `<li><b>${esc(q.name)}</b> <span class="chip ${f}">${i} ${t}</span><div class="q">abgerufen ${esc(zeit(q.zeit))}${q.stand ? ` · Datenstand ${esc(q.stand)}` : ""} · Lizenz: ${esc(q.lizenz)}${q.url ? ` · <a href="${esc(q.url)}" target="_blank" rel="noopener">Link</a>` : ""}${q.hinweis ? ` · ${esc(q.hinweis)}` : ""}</div></li>`; }).join("")}</ol>
      <h3>Abgleich zwischen Quellen</h3>${(d.vergleiche || []).length ? `<div class="tab-wrap"><table><tr><th>Thema</th><th>Werte</th><th>Ergebnis</th></tr>${d.vergleiche.map((v) => `<tr><td>${esc(v.thema)}</td><td>${v.werte.map((w) => `${esc(w.wert)} <span class="q">(${esc(qName(w.quelle))})</span>`).join("<br>")}</td><td><span class="chip ${v.stufe}">${esc(v.urteil)}</span><div class="q">${esc(v.erklaerung)}</div></td></tr>`).join("")}</table></div>` : '<p class="q">Zu wenige gleiche Angaben aus verschiedenen Quellen.</p>'}
      <h3>Datenqualität</h3><p class="q">${esc(d.qualitaet?.erklaerung || "")}</p>
      ${d.fehlend?.length ? `<h3>Nicht gefunden</h3><ul>${d.fehlend.map((f) => `<li>${esc(f.label)} <span class="q">– geprüft: ${esc(f.geprueft.map(qName).join(", "))}</span></li>`).join("")}</ul>` : ""}
      <h3>Bildlizenzen</h3><ul>${[...new Map(alleBilder().map((b) => [b.nennung || b.name, b])).values()].map((b) => `<li>${esc(b.nennung || b.name)} <span class="q">· ${esc(b.lizenz)}</span></li>`).join("")}<li>Live-Karte: Bilder © Esri, Maxar, Earthstar Geographics (nur Anzeige) · Straßenkarte © OpenStreetMap-Mitwirkende</li></ul>
      <p class="q">Grenzen: nur öffentliche Daten auf Lexikon-/Kartenniveau, keine Personen, keine Sicherheits-, Zugangs- oder Schwachstellen-Auswertung.</p>`;
  }

  // ------------------------------------------------------------------ Aufträge
  let laufenderJob = null;
  async function verfolgeJob(id) {
    laufenderJob = id;
    $("#fortschritt").hidden = false;
    const icons = { ok: "✓", fehler: "✕", leer: "○", "läuft": "◌" };
    for (let i = 0; i < 400 && laufenderJob === id; i++) {
      let j;
      try { j = await (await api(`/api/dossier/job/${encodeURIComponent(id)}`)).json(); }
      catch (e) { hinweis(e.message); break; }
      $("#fs-titel").textContent = j.status === "läuft" ? `Friday recherchiert: ${j.anfrage}` : j.status === "fertig" ? "Fertig" : "Abgebrochen";
      $("#fs-zeit").textContent = `${j.sekunden} s`;
      $("#fs-liste").innerHTML = (j.schritte || []).map((s) => `<li><i class="st-${esc(s.status)}">${icons[s.status] || "·"}</i><span>${esc(s.name)}</span><small>${esc(s.text || "")}</small></li>`).join("");
      if (j.status === "fertig") {
        await ladeListe();
        const r = await api(`/api/dossier/${encodeURIComponent(j.dossierId)}`);
        zeigeDossier(await r.json());
        $("#fortschritt").hidden = true;
        if (j.sprechen) { sag(j.sprechtext); api(`/api/dossier/job/${encodeURIComponent(id)}?gesprochen=1`).catch(() => {}); }
        break;
      }
      if (j.status === "fehler") { $("#fortschritt").hidden = true; hinweis(j.fehler, 6000); if (j.sprechen) sag(j.fehler); break; }
      await new Promise((r) => setTimeout(r, 800));
    }
    if (laufenderJob === id) laufenderJob = null;
  }
  async function starte(anfrage) {
    const q = String(anfrage || "").trim();
    if (!q) return;
    $("#suchfeld").value = q;
    try { const j = await (await api("/api/dossier", { method: "POST", body: JSON.stringify({ anfrage: q }) })).json(); verfolgeJob(j.id); }
    catch (e) { hinweis(e.message); }
  }
  async function oeffne(id) {
    try { zeigeDossier(await (await api(`/api/dossier/${encodeURIComponent(id)}`)).json()); }
    catch (e) { hinweis(e.message); }
  }
  async function ladeListe() {
    try {
      const j = await (await api("/api/dossier")).json();
      const sel = $("#gespeichert");
      sel.innerHTML = `<option value="">Gespeicherte Dossiers (${j.dossiers.length})</option>` + j.dossiers.map((x) => `<option value="${esc(x.id)}">${esc(x.typ?.icon || "")} ${esc(x.name)} · ${esc(zeit(x.aktualisiert, true))}${x.auto?.an ? " · auto" : ""}</option>`).join("");
      if (d) sel.value = d.id;
      return j.dossiers;
    } catch { return []; }
  }

  // ------------------------------------------------------------------ Bedienung
  $("#suche").addEventListener("submit", (e) => { e.preventDefault(); starte($("#suchfeld").value); });
  $$("[data-bsp]").forEach((b) => b.addEventListener("click", () => starte(b.dataset.bsp)));
  $("#gespeichert").addEventListener("change", (e) => e.target.value && oeffne(e.target.value));
  $$(".reiter button").forEach((b) => b.addEventListener("click", () => {
    $$(".reiter button").forEach((x) => x.setAttribute("aria-selected", String(x === b)));
    $$(".seite").forEach((s) => { s.hidden = s.dataset.s !== b.dataset.r; });
    if (b.dataset.r === "vergleich") vergleichZeigen();
  }));
  $("#k-basis").addEventListener("change", (e) => { if (wisch) wischEnde(); $("#k-wisch").classList.remove("an"); $("#wisch-leiste").hidden = true; basisSetzen(e.target.value); });
  $("#k-wisch").addEventListener("click", wischStart);
  $("#w-a").addEventListener("change", wischEbenen);
  $("#w-b").addEventListener("change", wischEbenen);
  $("#w-regler").addEventListener("input", wischClip);
  $("#k-messen").addEventListener("click", messStart);
  $("#k-3d").addEventListener("click", dreiD);
  $("#b-aktualisieren").addEventListener("click", async () => {
    if (!d) return;
    try { const j = await (await api(`/api/dossier/${encodeURIComponent(d.id)}/aktualisieren`, { method: "POST", body: "{}" })).json(); verfolgeJob(j.id); }
    catch (e) { hinweis(e.message); }
  });
  const autoSetzen = async () => {
    if (!d) return;
    try { const j = await (await api(`/api/dossier/${encodeURIComponent(d.id)}/auto`, { method: "POST", body: JSON.stringify({ an: $("#b-auto").checked, stunden: Number($("#b-auto-std").value) }) })).json(); d.auto = j.auto; hinweis(j.auto.an ? `Friday aktualisiert dieses Dossier jetzt alle ${j.auto.stunden} Stunden.` : "Automatische Aktualisierung aus."); ladeListe(); }
    catch (e) { hinweis(e.message); }
  };
  $("#b-auto").addEventListener("change", autoSetzen);
  $("#b-auto-std").addEventListener("change", () => $("#b-auto").checked && autoSetzen());
  $("#b-export").addEventListener("click", () => { const m = $(".export-menue"); m.hidden = !m.hidden; });
  $$(".export-menue a").forEach((a) => a.addEventListener("click", async () => {
    $(".export-menue").hidden = true;
    if (!d) return;
    try {
      const r = await api(`/api/dossier/${encodeURIComponent(d.id)}/export?format=${a.dataset.f}`);
      const blob = await r.blob();
      const url = URL.createObjectURL(blob);
      if (a.dataset.f === "html") { const w = window.open(url, "_blank"); if (!w) location.assign(url); }
      else { const x = document.createElement("a"); x.href = url; x.download = `dossier-${d.id}.${a.dataset.f}`; document.body.appendChild(x); x.click(); x.remove(); }
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e) { hinweis(e.message); }
  }));
  $("#b-geo").addEventListener("click", () => {
    try {
      const z = window.parent.FridayUeberwachung;
      if (z?.zeigeOrt) { z.zeigeOrt({ lat: d.ort.lat, lng: d.ort.lon, zoom: 14, label: d.name }); z.zeige("geo"); return; }
    } catch {}
    location.href = `/geo/`;
  });
  $("#b-loeschen").addEventListener("click", async () => {
    if (!d) return;
    const knopf = $("#b-loeschen");
    if (!knopf.dataset.sicher) { knopf.dataset.sicher = "1"; knopf.textContent = "Wirklich löschen?"; setTimeout(() => { delete knopf.dataset.sicher; knopf.textContent = "🗑"; }, 4000); return; }
    await api(`/api/dossier/${encodeURIComponent(d.id)}`, { method: "DELETE" }).catch(() => {});
    d = null; $("#dossier").hidden = true; $("#leer").hidden = false; knopf.textContent = "🗑"; delete knopf.dataset.sicher; ladeListe();
  });
  $("#gross").addEventListener("click", (e) => { if (e.target.tagName !== "IMG") $("#gross").hidden = true; });
  addEventListener("keydown", (e) => { if (e.key === "Escape") $("#gross").hidden = true; });
  addEventListener("resize", () => { karte?.invalidateSize(); wischClip(); });

  // Schnittstelle für die Überwachungs-Zentrale und Friday (Sprache)
  window.FridayDossier = Object.freeze({
    starte, oeffne, job: verfolgeJob,
    suche: starte,
    setView: (lat, lng, zoom) => { if (karte && d) karte.setView([lat, lng], zoom || karte.getZoom()); return true; },
    getSelection: () => (d ? { lat: d.ort.lat, lng: d.ort.lon, label: d.name } : null),
    get aktuell() { return d ? { id: d.id, name: d.name } : null; },
  });

  // Start: ?job=…, ?id=…, ?q=… oder das zuletzt geöffnete Dossier
  const par = new URLSearchParams(location.search);
  ladeListe().then((liste) => {
    if (par.get("job")) return verfolgeJob(par.get("job"));
    if (par.get("id")) return oeffne(par.get("id"));
    if (par.get("q")) return starte(par.get("q"));
    let letztes = null; try { letztes = localStorage.getItem("friday_dossier_letztes"); } catch {}
    if (letztes && liste.some((x) => x.id === letztes) && !laufenderJob) oeffne(letztes);
  });
})();
