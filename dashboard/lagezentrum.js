// F.R.Ai.D.A.Y Lagezentrum: weltweite Karte aus öffentlichen Quellen (Nachrichten + Erdbeben).
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const { api, say, escapeHtml } = window.Friday;
  const relTime = window.Friday.relTime || ((d) => d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }));
  const SVG_NS = "http://www.w3.org/2000/svg";
  const W = 960, H = 500;

  let countries = [];
  let quakes = [];
  let selected = null;
  let mapReady = null;
  let project = null;
  let pollTimer = null;
  let maxCount = 1;
  let viewAnim = null;
  let routeGeo = [];
  let regions = [];
  let brennReady = false;
  let issTrail = [];
  let issTimer = null;
  let eventsTimer = null;
  const redrawHooks = [];

  const ALIASES = {
    "england": "826", "uk": "826", "großbritannien": "826", "vereinigtes königreich": "826",
    "amerika": "840", "usa": "840", "vereinigte staaten": "840", "us": "840", "staaten": "840",
    "korea": "410", "südkorea": "410", "nordkorea": "408", "holland": "528",
    "türkei": "792", "türkiye": "792", "russland": "643", "tschechien": "203",
  };

  function findLocal(key) {
    const k = String(key || "").trim().toLowerCase().replace(/[.!?,]+$/, "");
    if (!k) return null;
    let c = countries.find((x) => x.name.toLowerCase() === k);
    if (!c && ALIASES[k]) c = countries.find((x) => x.id === ALIASES[k]);
    if (!c) c = countries.find((x) => k.length >= 3 && x.name.toLowerCase().startsWith(k));
    if (!c) c = countries.find((x) => k.length >= 4 && x.name.toLowerCase().includes(k));
    return c;
  }

  $("lage-btn").addEventListener("click", open);
  $("lage-close").addEventListener("click", close);
  $("lage-refresh")?.addEventListener("click", () => load(true));
  $("lage-world").addEventListener("click", () => { selected = null; showSide(false); render(); flyToWorld(); $("lage-world").classList.add("hidden"); $("lage-land").textContent = "Land wählen"; $("lage-detail").innerHTML = 'Tippe auf der Karte oder in der Liste auf ein Land.'; });
  const findRegion = (key) => { const k = String(key || "").trim().toLowerCase(); return regions.find((r) => r.id !== "welt" && (r.name.toLowerCase() === k || (k.length >= 4 && r.name.toLowerCase().includes(k)))); };
  $("lage-q").addEventListener("change", () => {
    const v = $("lage-q").value;
    const reg = findRegion(v);
    if (reg) { $("lage-q").value = reg.name; selectRegion(reg.id); return; }
    const c = findLocal(v); if (c) { $("lage-q").value = c.name; select(c.id); }
  });
  $("lage-mic")?.addEventListener("click", listenCountry);
  // Ebenen-Fenster (v1.119.0): nur per Knopf auf und zu – ✕, Tippen daneben oder Esc schließt es.
  // Vorher ging es auch per Hover/Fokus auf und blieb dadurch offen, obwohl man es schließen wollte.
  const legende = $("lage-legend");
  const legendeZu = () => { legende?.classList.remove("open"); legende?.querySelector(".legend-toggle")?.setAttribute("aria-expanded", "false"); };
  legende?.querySelector(".legend-toggle")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const auf = !legende.classList.contains("open");
    legende.classList.toggle("open", auf);
    e.currentTarget.setAttribute("aria-expanded", String(auf));
    if (!auf) e.currentTarget.blur();
  });
  legende?.querySelector(".legend-zu")?.addEventListener("click", (e) => { e.stopPropagation(); legendeZu(); });
  document.addEventListener("pointerdown", (e) => { if (legende?.classList.contains("open") && !legende.contains(e.target)) legendeZu(); }, true);
  // Einstellungen (Länder-Namen, Stil) sofort übernehmen.
  window.addEventListener("friday-settings", () => { const nb = $("lage-night-on"); if (nb) nb.checked = nachtAn(); satZustand = ""; sterneSetzen(); if (projection) redrawGlobe(); });
  // Esc schließt zuerst nur das Ebenen-Fenster (vor allen anderen Esc-Wächtern abgefangen), erst danach das Weltgeschehen.
  window.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !legende?.classList.contains("open")) return;
    e.stopImmediatePropagation(); e.preventDefault();
    legendeZu();
  }, true);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("lage").classList.contains("hidden")) close(); });

  // Land per Stimme sagen (nutzt die Spracherkennung des Browsers).
  function listenCountry() {
    const R = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!R) { $("lage-q").focus(); return; }
    const rec = new R();
    rec.lang = "de-DE"; rec.interimResults = false; rec.maxAlternatives = 3;
    $("lage-mic")?.classList.add("listening");
    rec.onresult = (e) => {
      const alts = [...e.results[0]].map((a) => a.transcript);
      let hit = null;
      let reg = null;
      for (const a of alts) { reg = findRegion(a) || findRegion(a.replace(/^(zeig(e)? mir|geh(e)? (nach|in)|was ist (in|los in))\s+/i, "")); if (reg) break; }
      if (reg) { $("lage-q").value = reg.name; selectRegion(reg.id); $("lage-mic")?.classList.remove("listening"); return; }
      for (const a of alts) { hit = findLocal(a) || findLocal(a.replace(/^(zeig(e)? mir|geh(e)? (nach|in)|was ist (in|los in))\s+/i, "")); if (hit) break; }
      if (hit) { $("lage-q").value = hit.name; select(hit.id); }
      else $("lage-q").value = alts[0] || "";
    };
    rec.onend = () => $("lage-mic")?.classList.remove("listening");
    rec.onerror = () => $("lage-mic")?.classList.remove("listening");
    try { rec.start(); } catch { /* läuft schon */ }
  }

  const showSide = (on) => document.querySelector(".lage-body")?.classList.toggle("open", on);

  function open(opts = {}) {
    const schonOffen = !$("lage").classList.contains("hidden");
    $("lage").classList.remove("hidden");
    document.body.classList.add("lage-open");
    mapReady ??= drawMap();
    letzteAktion = -Infinity; // v15.10.0: frisch geöffnet = noch nichts gemacht → darf gleich drehen
    mapReady.then(() => { if (!selected && projection) startSpin(); });
    load(false);
    loadQuakes();
    loadEvents();
    clearInterval(eventsTimer);
    // Ständig aktuell halten: Erdbeben + Naturereignisse alle 5 Minuten neu (v1.117.0)
    eventsTimer = setInterval(() => { if (document.hidden || $("lage").classList.contains("hidden")) return; loadEvents(); loadQuakes(); }, 5 * 60 * 1000);
    loadSats();
    loadInfra("staedte", "lage-cities", "city", "lage-city-on");
    loadInfra("flughaefen", "lage-airports", "airport", "lage-air-on");
    loadInfra("kraftwerke", "lage-powerplants", "plant", "lage-kw-on");
    loadBrennpunkte();
    startISS();
    window.dispatchEvent(new CustomEvent("friday-lage", { detail: { offen: true } }));
    // Optional: Welt-Alarm direkt abspielen (höchstens alle 30 Minuten).
    try {
      if (!opts.stumm && !schonOffen && localStorage.getItem("friday_alarm_auto") === "1" && Date.now() - Number(localStorage.getItem("friday_alarm_last") || 0) > 30 * 60 * 1000) {
        localStorage.setItem("friday_alarm_last", String(Date.now()));
        setTimeout(() => window.FridayAlarm?.play(), 1200);
      }
    } catch { /* egal */ }
  }

  function close() {
    legendeZu();
    detailAus();
    showSide(false);
    $("lage").classList.add("hidden");
    document.body.classList.remove("lage-open");
    clearTimeout(pollTimer);
    pollTimer = null;
    spinning = false;
    cancelAnimationFrame(viewAnim);
    cancelAnimationFrame(autoRaf);
    clearTimeout(issTimer); issTimer = null;
    clearInterval(eventsTimer); eventsTimer = null;
    clearTimeout(satTimer); satTimer = null;
    $("lage-world")?.classList.add("hidden");
    stopAlarm();
    window.dispatchEvent(new CustomEvent("friday-lage", { detail: { offen: false } }));
  }

  // ---------- ISS: schwebt live über der Erde ----------
  async function startISS() {
    await mapReady;
    if (!projection) return;
    const g = $("lage-iss");
    if (g && !g.firstElementChild) {
      const node = el("g", { class: "iss", role: "button", tabindex: "0" });
      // kleines Satelliten-Symbol: Körper + zwei Solarflügel
      node.append(
        el("line", { x1: -17, y1: 0, x2: 17, y2: 0, class: "iss-bar" }),
        el("rect", { x: -17, y: -5, width: 11, height: 10, class: "iss-panel" }),
        el("rect", { x: 6, y: -5, width: 11, height: 10, class: "iss-panel" }),
        el("circle", { r: 4.5, class: "iss-body" }),
        el("circle", { r: 16, class: "iss-glow" }),
      );
      const t = el("title"); t.textContent = "Internationale Raumstation ISS"; node.append(t);
      node.addEventListener("click", showISSCard);
      g.append(node);
    }
    const tg = $("lage-isstrail");
    if (tg && !tg.firstElementChild) tg.append(el("path", { class: "iss-trail" }));
    tickISS();
  }

  async function tickISS() {
    try {
      const i = await (await api("/api/lage-iss")).json();
      if ($("lage").classList.contains("hidden")) return;
      if (Number.isFinite(i.lat)) {
        issLast = i;
        const node = $("lage-iss")?.firstElementChild;
        if (node) { node.dataset.lon = i.lon; node.dataset.lat = i.lat; }
        issTrail.push([i.lon, i.lat]);
        if (issTrail.length > 25) issTrail.shift();
        placeISS();
      }
    } catch { /* ISS optional */ }
    clearTimeout(issTimer);
    issTimer = setTimeout(tickISS, 4000);
  }

  let issLast = null;
  function showISSCard() {
    if (!issLast) return;
    let card = $("lage-shipcard");
    if (!card) { card = document.createElement("div"); card.id = "lage-shipcard"; card.className = "lage-shipcard"; $("lage").append(card); }
    card.innerHTML = `<button class="ship-x" aria-label="Schließen">✕</button>
      <h3>🛰 Raumstation ISS</h3>
      <div class="ship-rows">
        <span>Position</span><b>${issLast.lat.toFixed(1)}°, ${issLast.lon.toFixed(1)}°</b>
        <span>Höhe</span><b>${issLast.hoehe_km} km</b>
        <span>Tempo</span><b>${Number(issLast.tempo_kmh).toLocaleString("de-DE")} km/h</b>
        <span>Über</span><b>${escapeHtml(issLast.ueber || "")}</b>
      </div>`;
    card.querySelector(".ship-x").addEventListener("click", () => card.remove());
  }

  // ---------- Globus (runde Erde) ----------
  let d3geo = null, geoPath = null, projection = null, landFeatures = [];
  let sphereNode = null, gratNode = null, landGroup = null, graticuleObj = null;
  // Grenzen: Linien zwischen Ländern + Küsten. Beim Hineinzoomen feinere Karte (50m statt 110m).
  let topoApi = null, bordersNode = null, coastNode = null;
  let riversGeo = null, lakesGeo = null, riversNode = null, lakesNode = null;
  const geoSets = { lo: null, hi: null };
  let geoMode = "lo";
  function makeGeoSet(world) {
    const obj = world.objects.countries;
    return {
      features: topoApi.feature(world, obj).features,
      borders: topoApi.mesh(world, obj, (a, b) => a !== b),
      coast: topoApi.mesh(world, obj, (a, b) => a === b),
    };
  }
  // Natürliche Farbe je Klimazone (nach Breitengrad) – gibt dem Globus Höhen/Tiefen-Optik.
  function biomeColor(lat) {
    const a = Math.abs(lat);
    if (a > 66) return "#dde6ec"; // Eis / Polar
    if (a > 55) return "#67794f"; // Tundra / Taiga
    if (a > 42) return "#5f7a46"; // gemäßigt
    if (a > 30) return "#9c8b52"; // trocken / Steppe
    if (a > 20) return "#b09a57"; // Wüste / Savanne
    if (a > 10) return "#6f8a40"; // Savanne / Subtropen
    return "#4e7a35"; // Tropen
  }
  function buildLand(set) {
    landFeatures = set.features;
    landGroup.replaceChildren(...landFeatures.map((f) => {
      const p = el("path", { d: geoPath(f) || "", class: "land", "data-id": String(f.id).padStart(3, "0") });
      try { p.style.setProperty("--biome", biomeColor(d3geo.geoCentroid(f)[1])); } catch { /* ohne Tönung */ }
      return p;
    }));
  }
  let baseScale = 1, autoRaf = null, lastFrame = 0, spinning = true;
  const ZOOM_MAX = 40; // so nah geht der Globus heran (vorher 9)
  const CX = W / 2, CY = H / 2;
  const ATMO = 1 / 0.86; // Außenradius der Atmosphäre im Verhältnis zur Kugel (Verlauf beginnt bei 84 % = an der Kante)

  // ---------- v8.10.0 Sternenhimmel ----------
  // Einmal gemalte, nahtlos kachelnde Sterne als Hintergrund. Beim Drehen wandern sie ganz leicht mit (Tiefe).
  let sterneEl = null;
  function sterneBild() {
    const N = 512, c = document.createElement("canvas");
    c.width = c.height = N;
    const g = c.getContext("2d");
    let seed = 7;
    const zufall = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 260; i++) {
      const x = zufall() * N, y = zufall() * N, hell = zufall();
      const r = hell > 0.985 ? 1.5 : hell > 0.9 ? 1 : 0.6;
      const farbe = zufall() < 0.15 ? "255,226,190" : zufall() < 0.2 ? "190,215,255" : "255,255,255";
      g.fillStyle = `rgba(${farbe},${(0.25 + hell * 0.65).toFixed(2)})`;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      if (r > 1.2) { const v = g.createRadialGradient(x, y, 0, x, y, 6); v.addColorStop(0, `rgba(${farbe},.35)`); v.addColorStop(1, `rgba(${farbe},0)`); g.fillStyle = v; g.fillRect(x - 6, y - 6, 12, 12); }
    }
    return c.toDataURL("image/png");
  }
  function sterneSetzen() {
    const wrap = document.querySelector("#lage .lage-map-wrap");
    if (!wrap) return;
    const an = ansichtAn("friday_globus_sterne");
    if (!sterneEl && an) {
      sterneEl = document.createElement("div");
      sterneEl.className = "lage-sterne";
      sterneEl.setAttribute("aria-hidden", "true");
      sterneEl.style.backgroundImage = `url(${sterneBild()})`;
      wrap.prepend(sterneEl);
    }
    if (sterneEl) sterneEl.hidden = !an;
  }
  let sterneLetzt = "";
  function sterneSchieben() {
    if (!sterneEl || sterneEl.hidden || !projection) return;
    const r = projection.rotate();
    const pos = `${((r[0] * 1.6) % 512).toFixed(1)}px ${((r[1] * 1.6) % 512).toFixed(1)}px`;
    if (pos !== sterneLetzt) { sterneLetzt = pos; sterneEl.style.backgroundPosition = pos; }
  }

  function visible(lon, lat) {
    if (!d3geo || !projection) return true;
    const r = projection.rotate();
    const center = [-r[0], -r[1]];
    return d3geo.geoDistance(center, [lon, lat]) < Math.PI / 2 - 0.02;
  }

  async function drawMap() {
    const svg = $("lage-map");
    try {
      const NE = "https://cdn.jsdelivr.net/gh/martynafford/natural-earth-geojson@master/110m/physical/";
      const [geo, topo, world, rivers, lakes] = await Promise.all([
        import("https://cdn.jsdelivr.net/npm/d3-geo@3.1.1/+esm"),
        import("https://cdn.jsdelivr.net/npm/topojson-client@3.1.0/+esm"),
        fetch("https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-110m.json").then((r) => r.json()),
        fetch(NE + "ne_110m_rivers_lake_centerlines.json").then((r) => r.json()).catch(() => null),
        fetch(NE + "ne_110m_lakes.json").then((r) => r.json()).catch(() => null),
      ]);
      riversGeo = rivers; lakesGeo = lakes;
      d3geo = geo;
      topoApi = topo;
      geoSets.lo = makeGeoSet(world);
      landFeatures = geoSets.lo.features;
      projection = geo.geoOrthographic().fitExtent([[6, 6], [W - 6, H - 6]], { type: "Sphere" }).rotate([-10, -25, 0]).clipAngle(90);
      baseScale = projection.scale();
      geoPath = geo.geoPath(projection);
      project = (lon, lat) => projection([lon, lat]);

      const defs = el("defs");
      defs.innerHTML = `
        <radialGradient id="lage-ocean" cx="50%" cy="50%" r="72%">
          <stop offset="0%" stop-color="#1d4a74"/>
          <stop offset="55%" stop-color="#113354"/>
          <stop offset="100%" stop-color="#081d33"/>
        </radialGradient>
        <radialGradient id="lage-atmo" cx="50%" cy="50%" r="50%">
          <stop offset="0%" style="stop-color:var(--atmo, #8ec5ff);stop-opacity:0"/>
          <stop offset="83.6%" style="stop-color:var(--atmo, #8ec5ff);stop-opacity:0"/>
          <stop offset="84.4%" style="stop-color:var(--atmo, #8ec5ff);stop-opacity:0.62"/>
          <stop offset="87%" style="stop-color:var(--atmo, #8ec5ff);stop-opacity:0.34"/>
          <stop offset="92%" style="stop-color:var(--atmo, #8ec5ff);stop-opacity:0.12"/>
          <stop offset="100%" style="stop-color:var(--atmo, #8ec5ff);stop-opacity:0"/>
        </radialGradient>
        <radialGradient id="lage-rim" cx="50%" cy="50%" r="50%">
          <stop offset="80%" style="stop-color:var(--atmo, #8ec5ff);stop-opacity:0"/>
          <stop offset="94%" style="stop-color:var(--atmo, #8ec5ff);stop-opacity:0.16"/>
          <stop offset="100%" stop-color="#d8ecff" stop-opacity="0.42"/>
        </radialGradient>
        <radialGradient id="lage-shade" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#000" stop-opacity="0"/>
          <stop offset="72%" stop-color="#000" stop-opacity="0"/>
          <stop offset="100%" stop-color="#000" stop-opacity="0.32"/>
        </radialGradient>`;
      // v8.10.0: Leuchtender Atmosphären-Rand wie im Weltall (außen) + heller Saum an der Kugelkante (innen).
      const atmo = el("circle", { class: "lage-atmo", cx: CX, cy: CY, r: baseScale * ATMO, fill: "url(#lage-atmo)", "pointer-events": "none" });
      const rim = el("circle", { class: "lage-rim", cx: CX, cy: CY, r: baseScale, fill: "url(#lage-rim)", "pointer-events": "none" });
      sphereNode = el("path", { class: "lage-ocean", d: geoPath({ type: "Sphere" }) });
      graticuleObj = geo.geoGraticule10();
      gratNode = el("path", { class: "lage-grat", d: geoPath(graticuleObj) });
      landGroup = el("g", { class: "lage-countries" });
      buildLand(geoSets.lo);
      coastNode = el("path", { class: "lage-coast", d: geoPath(geoSets.lo.coast) || "", "pointer-events": "none" });
      bordersNode = el("path", { class: "lage-borders", d: geoPath(geoSets.lo.borders) || "", "pointer-events": "none" });
      lakesNode = el("path", { class: "lage-lakes", d: lakesGeo ? geoPath(lakesGeo) || "" : "", "pointer-events": "none" });
      riversNode = el("path", { class: "lage-rivers", d: riversGeo ? geoPath(riversGeo) || "" : "", "pointer-events": "none" });
      const shade = el("circle", { class: "lage-shade", cx: CX, cy: CY, r: baseScale, fill: "url(#lage-shade)", "pointer-events": "none" });
      svg.replaceChildren(defs, atmo, sphereNode, gratNode, landGroup, lakesNode, riversNode, coastNode, bordersNode, rim, el("g", { id: "lage-night" }), el("g", { id: "lage-labels" }), el("g", { id: "lage-routes" }), el("g", { id: "lage-alarm" }), el("g", { id: "lage-hotspots" }), el("g", { id: "lage-quakes" }), el("g", { id: "lage-cities" }), el("g", { id: "lage-airports" }), el("g", { id: "lage-powerplants" }), el("g", { id: "lage-fires" }), el("g", { id: "lage-volcanoes" }), el("g", { id: "lage-storms" }), el("g", { id: "lage-weitere" }), el("g", { id: "lage-ships" }), el("g", { id: "lage-planes" }), el("g", { id: "lage-sats" }), el("g", { id: "lage-markers" }), el("g", { id: "lage-isstrail" }), el("g", { id: "lage-iss" }), shade);
      landGroup.addEventListener("click", (e) => {
        if (dragMoved) return; // echter Ziehvorgang, kein Klick
        const id = e.target.getAttribute?.("data-id");
        // v6.8.0: Tippen ins schon gewählte Land → Steckbrief der Stelle (See, Berg, Stadt, Firma …)
        if (id && id === selected) return void stelleGetippt(e, { landId: id });
        if (id && countries.some((c) => c.id === id)) select(id);
      });
      // v6.8.0: Tippen aufs Meer → Steckbrief (Ozean, Meer, Insel)
      svg.addEventListener("click", (e) => {
        if (dragMoved || (e.target !== sphereNode && e.target !== gratNode && e.target !== svg)) return;
        stelleGetippt(e, { meer: true });
      });
      // Mit der Maus/Finger drehen.
      enableDrag(svg);
      enableZoom(svg);
      sterneSetzen();
      { const nb = $("lage-night-on"); if (nb) nb.checked = nachtAn(); }
      startSpin();
      // Feinere Grenzen im Hintergrund nachladen (für die Nahansicht).
      fetch("https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json").then((r) => r.json())
        .then((hi) => { geoSets.hi = makeGeoSet(hi); redrawGlobe(); })
        .catch(() => { /* bleibt bei der groben Karte */ });
    } catch (err) {
      console.warn("Globus nicht geladen:", err);
      project = (lon, lat) => [((lon + 180) / 360) * W, ((90 - lat) / 180) * H];
      const g = el("g", { class: "lage-grat-fallback" });
      for (let x = 0; x <= W; x += 40) g.append(el("line", { x1: x, y1: 0, x2: x, y2: H }));
      for (let y = 0; y <= H; y += 40) g.append(el("line", { x1: 0, y1: y, x2: W, y2: y }));
      svg.replaceChildren(g, el("g", { id: "lage-quakes" }), el("g", { id: "lage-markers" }));
    }
  }

  // v6.8.0 Welt-Steckbrief: getippte Stelle (Bildschirm → Länge/Breite) an steckbrief.js melden.
  function stelleGetippt(e, extra = {}) {
    const svgEl = $("lage-map");
    if (!projection || !svgEl?.getScreenCTM) return;
    const pt = svgEl.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(svgEl.getScreenCTM().inverse());
    const ll = projection.invert?.([p.x, p.y]);
    if (!ll || !Number.isFinite(ll[0]) || !Number.isFinite(ll[1])) return;
    if (d3geo && d3geo.geoDistance(ll, [-projection.rotate()[0], -projection.rotate()[1]]) > Math.PI / 2) return; // Rückseite
    const zoom = Math.max(2, Math.min(9, 2 + Math.log2(projection.scale() / baseScale)));
    dispatchEvent(new CustomEvent("friday-stelle", { detail: { lat: ll[1], lon: ll[0], zoom, quelle: "globus", ...extra } }));
  }

  function el(tag, attrs = {}) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    return node;
  }

  // Zeichnet Kugel, Gitter, Länder und setzt Marker/Erdbeben neu (für die aktuelle Drehung/Zoom).
  function redrawGlobe() {
    if (!geoPath) return;
    sphereNode.setAttribute("d", geoPath({ type: "Sphere" }));
    gratNode.setAttribute("d", geoPath(graticuleObj));
    // Nah dran: feine Karte, weit weg: grobe (schneller beim Drehen).
    const want = geoSets.hi && projection.scale() > baseScale * 1.6 ? "hi" : "lo";
    if (want !== geoMode) { geoMode = want; buildLand(geoSets[want]); render(); }
    else {
      const paths = landGroup.children;
      for (let i = 0; i < landFeatures.length; i++) paths[i].setAttribute("d", geoPath(landFeatures[i]) || "");
    }
    const set = geoSets[geoMode];
    coastNode?.setAttribute("d", geoPath(set.coast) || "");
    bordersNode?.setAttribute("d", geoPath(set.borders) || "");
    if (riversNode && riversGeo) riversNode.setAttribute("d", geoPath(riversGeo) || "");
    if (lakesNode && lakesGeo) lakesNode.setAttribute("d", geoPath(lakesGeo) || "");
    const atmo = document.querySelector(".lage-atmo");
    const shade = document.querySelector(".lage-shade");
    const s = projection.scale();
    if (atmo) atmo.setAttribute("r", s * ATMO);
    if (shade) shade.setAttribute("r", s);
    document.querySelector(".lage-rim")?.setAttribute("r", s);
    sterneSchieben();
    // Rote Routen (nur Vorderseite sichtbar durch clipAngle).
    const rg = $("lage-routes");
    if (rg) for (const path of rg.children) { const geo = routeGeo[path.dataset.i]; if (geo) path.setAttribute("d", geoPath(geo) || ""); }
    drawNight();
    placeAlarm();
    placeLabels();
    placePoints();
    placeSats();
    placeISS();
    drawSat();
    for (const fn of redrawHooks) { try { fn(); } catch { /* Ebene optional */ } }
  }

  // ISS schwebt leicht über der Oberfläche (nach außen versetzt), Bahn als Spur.
  function placeISS() {
    const g = $("lage-iss");
    const node = g && g.firstElementChild;
    if (node) {
      const lon = +node.dataset.lon, lat = +node.dataset.lat;
      if (Number.isFinite(lon) && visible(lon, lat)) {
        node.style.display = "";
        const p = projection([lon, lat]);
        const dx = p[0] - CX, dy = p[1] - CY, d = Math.hypot(dx, dy) || 1;
        const off = projection.scale() * 0.055; // etwas über der Kugel
        node.setAttribute("transform", `translate(${(p[0] + dx / d * off).toFixed(1)},${(p[1] + dy / d * off).toFixed(1)})`);
      } else node.style.display = "none";
    }
    const tg = $("lage-isstrail");
    if (tg && tg.firstElementChild && d3geo) {
      tg.firstElementChild.setAttribute("d", geoPath({ type: "LineString", coordinates: issTrail }) || "");
    }
  }

  function placePoints() {
    for (const node of document.querySelectorAll("#lage-markers .marker, #lage-hotspots .hotspot, #lage-quakes .quake, #lage-fires .fire, #lage-volcanoes .volcano, #lage-storms .storm, #lage-weitere .eevent, #lage-cities .city, #lage-airports .airport, #lage-powerplants .plant, #lage-ships .ship, #lage-planes .plane")) {
      const lon = +node.dataset.lon, lat = +node.dataset.lat;
      if (!visible(lon, lat)) { node.style.display = "none"; continue; }
      node.style.display = "";
      const p = projection([lon, lat]);
      if (node.tagName === "circle") { node.setAttribute("cx", p[0].toFixed(1)); node.setAttribute("cy", p[1].toFixed(1)); }
      else if (node.classList.contains("ship") || node.classList.contains("plane")) node.setAttribute("transform", `translate(${p[0].toFixed(1)},${p[1].toFixed(1)}) rotate(${node.dataset.cog || 0})`);
      else node.setAttribute("transform", `translate(${p[0].toFixed(1)},${p[1].toFixed(1)})`);
    }
  }

  // ---------- Länder-Namen ----------
  // Große/bekannte Länder: schon in der Weltansicht beschriftet (ISO-Nummern).
  const MAJORS = new Set(["840","124","076","032","484","643","156","356","036","276","250","724","380","826","804","792","818","682","364","392","360","710","566","180","012","434","398","729","496","586","004","616","752","578","246","170","604","152","764","704","231","404","504","887","887"]);
  // [Name, Breite, Länge, Stufe] – Stufe 1 Ozeane (immer), 2 große Meere, 3 kleinere Meere/Buchten
  const MEERE = [
    ["Atlantischer Ozean", 25, -40, 1], ["Pazifischer Ozean", 5, -150, 1], ["Pazifischer Ozean", 20, 160, 1], ["Indischer Ozean", -20, 80, 1],
    ["Arktischer Ozean", 82, 0, 1], ["Südlicher Ozean", -62, 40, 1],
    ["Nordsee", 56.3, 3.2, 2], ["Ostsee", 57.8, 19.2, 2], ["Mittelmeer", 35.2, 18.5, 2], ["Schwarzes Meer", 43.3, 34.5, 2],
    ["Rotes Meer", 20.5, 38.5, 2], ["Arabisches Meer", 15, 63, 2], ["Golf von Bengalen", 14, 88, 2], ["Südchinesisches Meer", 13, 114, 2],
    ["Ostchinesisches Meer", 29, 125.5, 2], ["Japanisches Meer", 40, 134.5, 2], ["Karibisches Meer", 15, -75, 2], ["Golf von Mexiko", 25, -90, 2],
    ["Beringmeer", 58, -178, 2], ["Tasmansee", -38, 160, 2], ["Korallenmeer", -16, 154, 2], ["Norwegisches Meer", 68, 3, 2],
    ["Barentssee", 74, 40, 2], ["Hudson Bay", 60, -86, 2], ["Kaspisches Meer", 42, 50.5, 2], ["Persischer Golf", 26.8, 51.5, 3],
    ["Ärmelkanal", 50.2, -1.8, 3], ["Biskaya", 45.3, -4.5, 3], ["Adria", 43, 15.5, 3], ["Ägäis", 38.5, 25, 3], ["Tyrrhenisches Meer", 40, 12, 3],
    ["Irische See", 53.8, -5.2, 3], ["Bottnischer Meerbusen", 62.5, 20, 3], ["Weißes Meer", 65.8, 38.2, 3], ["Ochotskisches Meer", 53, 150, 3],
    ["Gelbes Meer", 36, 123.5, 3], ["Golf von Aden", 12.6, 48, 3], ["Golf von Guinea", 2, 3, 3], ["Labradorsee", 58, -55, 3],
  ];
  const MEER_AB = { 1: 0, 2: 1.9, 3: 3.6 };
  let labelsBuilt = false;
  const labelsOn = () => { try { return localStorage.getItem("friday_globelabels") !== "0"; } catch { return true; } };
  function buildLabels() {
    const g = $("lage-labels");
    if (!g || labelsBuilt || !countries.length) return;
    // v8.10.0: Fläche je Land (Steradiant) – daraus wird berechnet, ob der Name auf dem Bildschirm ins Land passt.
    const flaeche = new Map();
    for (const f of geoSets.lo?.features || []) { try { flaeche.set(String(f.id).padStart(3, "0"), d3geo.geoArea(hauptteil(f) || f)); } catch { /* ohne Fläche */ } }
    const laender = countries.map((c) => {
      const id = String(c.id).padStart(3, "0");
      const big = MAJORS.has(id);
      const t = el("text", { class: "lage-label" + (big ? " big" : "") });
      t.dataset.lon = c.lon; t.dataset.lat = c.lat; t.dataset.big = big ? "1" : ""; t.dataset.id = c.id;
      t.dataset.fl = String(flaeche.get(id) || 0);
      t.textContent = c.name;
      return t;
    });
    const staedte = (window.FridayStaedte || []).map(([name, lat, lon, stufe]) => {
      const t = el("text", { class: `lage-label stadt stufe${stufe}` });
      t.dataset.lon = lon; t.dataset.lat = lat; t.dataset.stadt = String(stufe);
      t.textContent = name;
      return t;
    });
    // v12.9.0: Meere und Ozeane beschriftet (gesperrte Schrift wie in Kevins Video)
    const meere = MEERE.map(([name, lat, lon, stufe]) => {
      const t = el("text", { class: `lage-label meer stufe${stufe}` });
      t.dataset.lon = lon; t.dataset.lat = lat; t.dataset.meer = String(stufe);
      t.textContent = name;
      return t;
    });
    g.replaceChildren(...meere, ...laender, ...staedte);
    labelsBuilt = true;
  }
  // v5.0.0: Namen liegen nicht mehr unter den Länder-Punkten (Punkt bekommt den Platz, der Name
  // rückt darunter) und überlappen sich nicht mehr (wichtige Namen zuerst, Überlapper bleiben weg).
  // v8.10.0: Ruhiger je Zoom – weit weg nur große Länder, beim Hineinzoomen nach und nach kleinere Länder (nur wenn der
  // Name ins Land passt) und dann Städte. Neu erscheinende Namen blenden weich ein statt aufzuploppen.
  const labelPrio = (t) => t.dataset.meer ? 2e6 / Number(t.dataset.meer) : (t.dataset.stadt ? (t.dataset.stadt === "1" ? 4e5 : 1e5 / Number(t.dataset.stadt)) : (t.dataset.big ? 1e6 : 0) + (Number(t.dataset.meldungen) || 0) + Number(t.dataset.fl || 0) * 1e4);
  const STADT_AB = { 1: 2.4, 2: 4, 3: 7 };
  function placeLabels() {
    const g = $("lage-labels");
    if (!g || !projection) return;
    if (!labelsOn()) { g.style.display = "none"; return; }
    g.style.display = "";
    const s = projection.scale(), zoom = s / baseScale;
    const zoomed = zoom > 1.35;
    const wachsen = Math.max(1, Math.min(1.45, 1 + 0.22 * Math.log2(zoom)));
    // Länder-Punkte (Marker) – deren Platz ist belegt, ihr Name rückt darunter.
    const punkte = new Map(), belegt = [];
    for (const m of document.querySelectorAll("#lage-markers .marker")) {
      const lon = +m.dataset.lon, lat = +m.dataset.lat;
      if (!visible(lon, lat)) continue;
      const p = projection([lon, lat]);
      const r = Number(m.dataset.r) || 4;
      punkte.set(m.dataset.id, r);
      belegt.push([p[0] - r, p[1] - r, p[0] + r, p[1] + r]);
    }
    const kandidaten = [];
    for (const t of g.children) {
      const lon = +t.dataset.lon, lat = +t.dataset.lat;
      let weg = !visible(lon, lat);
      if (!weg && t.dataset.meer) weg = zoom < MEER_AB[t.dataset.meer] || (t.dataset.meer === "1" && zoom > 5);
      else if (!weg && t.dataset.stadt) weg = zoom < STADT_AB[t.dataset.stadt];
      else if (!weg) {
        const basis = t.dataset.big ? 10 : 8;
        const breite = t.textContent.length * basis * wachsen * 0.58;
        const passt = Math.sqrt(Number(t.dataset.fl) || 0) * s > breite * 0.75;
        weg = t.dataset.big ? false : (!zoomed || !passt);
      }
      if (weg) { t.style.display = "none"; t.classList.remove("da"); continue; }
      const p = projection([lon, lat]);
      if (!p || p[0] < -60 || p[1] < -20 || p[0] > W + 60 || p[1] > H + 20) { t.style.display = "none"; t.classList.remove("da"); continue; }
      kandidaten.push([t, p]);
    }
    kandidaten.sort((a, b) => labelPrio(b[0]) - labelPrio(a[0]));
    for (const [t, p] of kandidaten) {
      const stadt = Boolean(t.dataset.stadt);
      const meer = Boolean(t.dataset.meer);
      const gross = (stadt ? 7.5 : meer ? (t.dataset.meer === "1" ? 8.5 : 7.5) : t.dataset.big ? 10 : 8) * wachsen;
      // v12.9.0: gesperrte Schrift (Meere immer, Länder im Relief-Look) ist breiter
      const sperr = meer ? 3.2 : (!stadt && reliefAn() && satAn()) ? 2.2 : 0;
      const breite = (t.textContent.length * (gross * (meer || sperr ? 0.66 : 0.58) + sperr)) / 2 + 1.5;
      const r = stadt ? 2.2 : punkte.get(t.dataset.id);
      // Mit Punkt: Name darunter, sonst darüber, rechts oder links daneben. Ohne Punkt: mittig.
      const plaetze = stadt
        ? [[r + breite + 1, 0], [-(r + breite + 1), 0], [0, -(r + gross * 0.8)], [0, r + gross * 0.8]]
        : r
          ? [[0, r + gross * 0.75], [0, -(r + gross * 0.75)], [r + breite + 2, 0], [-(r + breite + 2), 0]]
          : [[0, 0], [0, gross * 1.1], [0, -gross * 1.1]];
      if (stadt) belegt.push([p[0] - r, p[1] - r, p[0] + r, p[1] + r]);
      let frei = null;
      for (const [dx, dy] of plaetze) {
        const x = p[0] + dx, y = p[1] + dy;
        const box = [x - breite, y - gross * 0.55, x + breite, y + gross * 0.55];
        if (!belegt.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) { frei = [x, y, box]; break; }
      }
      if (!frei) { t.style.display = "none"; t.classList.remove("da"); continue; }
      belegt.push(frei[2]);
      t.style.display = "";
      if (!t.classList.contains("da")) t.classList.add("da"); // CSS blendet neu erscheinende Namen weich ein
      t.setAttribute("x", frei[0].toFixed(1)); t.setAttribute("y", frei[1].toFixed(1));
      const fs = `${gross.toFixed(1)}px`;
      if (t.style.fontSize !== fs) t.style.fontSize = fs;
    }
    // Städte-Punkte (kleine Lichter) an der echten Stelle.
    let punkteG = $("lage-stadtpunkte");
    if (!punkteG) { punkteG = el("g", { id: "lage-stadtpunkte", "pointer-events": "none" }); g.before(punkteG); }
    const sichtbar = kandidaten.filter(([t]) => t.dataset.stadt && t.style.display !== "none");
    while (punkteG.children.length < sichtbar.length) punkteG.append(el("circle", { r: 1.6, class: "lage-stadtpunkt" }));
    for (let i = 0; i < punkteG.children.length; i++) {
      const c = punkteG.children[i];
      const e = sichtbar[i];
      if (!e) { c.style.display = "none"; continue; }
      c.style.display = "";
      c.setAttribute("cx", e[1][0].toFixed(1)); c.setAttribute("cy", e[1][1].toFixed(1));
    }
  }

  // ---------- Satelliten-Ansicht (v4.8.0, neu gebaut in v5.0.0) ----------
  // Echte Satellitenkacheln (Esri World Imagery, frei) liegen als Canvas UNTER dem SVG-Globus.
  // v5.0.0: Die alte Version spannte jede Kachel als EIN Parallelogramm – auf der Kugel sind
  // Kacheln aber Trapeze, dazu war die Kachel-Spalte um 180° verschoben (Ostasien lag über
  // Europa) und im Vollbild („slice“) stimmte der Maßstab nicht. Ergebnis: schwarze Keile.
  // Jetzt: richtige Kachel-Nummern, jede Kachel wird in kleine Zellen geteilt (Mesh),
  // nur Kacheln im sichtbaren Ausschnitt werden geladen, und solange eine Kachel fehlt,
  // springt die gröbere Kachel darunter ein (keine schwarzen Löcher mehr).
  let satCanvas = null, satCtx = null;
  const satKacheln = new Map();
  let satLaedt = 0;
  // v16.1.0: mehr Kacheln gleichzeitig (Esri/NASA liefern über HTTP/2) und größerer Speicher, damit Länder,
// die man schon einmal gesehen hat, sofort scharf sind.
const SAT_PARALLEL = 18, SAT_CACHE = 1100, SAT_BASIS = 3;
  const satAn = () => { try { return localStorage.getItem("friday_globesat") !== "0"; } catch { return true; } };

  function satLayer() {
    const karte = $("lage-map");
    if (!karte?.parentNode) return;
    if (!satCanvas) {
      satCanvas = document.createElement("canvas");
      satCanvas.className = "lage-sat";
      satCanvas.setAttribute("aria-hidden", "true");
      karte.parentNode.insertBefore(satCanvas, karte);
      satCtx = satCanvas.getContext("2d");
      // v9.5.0 (Kevin: „◧ gedrückt → halber Globus schwarz“): Ändert sich die Größe der Karte (Leisten ein/aus,
      // Vollbild, Fenstergröße), wurde das Satellitenbild bisher erst beim nächsten Drehen neu gemalt – es lag
      // bis dahin verschoben/zu groß über der Kugel. Jetzt sofort neu zeichnen.
      if (window.ResizeObserver) new ResizeObserver(() => satZeichnenBald()).observe(karte);
      window.addEventListener("resize", () => satZeichnenBald());
    }
    // Canvas exakt aufs SVG legen. Achtung: offsetLeft/offsetWidth gibt es bei <svg> NICHT
    // (undefined) – dann bekam das Canvas nie eine CSS-Größe und erschien am Retina-Mac
    // doppelt so groß und verschoben. Darum Lage aus getBoundingClientRect relativ zum Elternteil.
    const r = karte.getBoundingClientRect();
    const bezug = satCanvas.offsetParent || karte.parentNode; // Bezugsrahmen für position:absolute
    const e = bezug.getBoundingClientRect();
    const st = satCanvas.style;
    const lage = [r.left - e.left + bezug.scrollLeft - bezug.clientLeft,
      r.top - e.top + bezug.scrollTop - bezug.clientTop, r.width, r.height].map((v) => `${Math.round(v * 100) / 100}px`);
    if (st.left !== lage[0]) st.left = lage[0];
    if (st.top !== lage[1]) st.top = lage[1];
    if (st.width !== lage[2]) st.width = lage[2];
    if (st.height !== lage[3]) st.height = lage[3];
    return r;
  }

  // Kachel aus dem Speicher holen – `laden` = darf neu angefragt werden.
  function satKachel(z, x, y, laden = true, quelle = "sat") {
    const key = `${quelle}/${z}/${y}/${x}`;
    let k = satKacheln.get(key);
    if (k) { satKacheln.delete(key); satKacheln.set(key, k); return k; } // zuletzt benutzt nach hinten
    if (!laden || satLaedt >= SAT_PARALLEL) return null;
    if (satKacheln.size > SAT_CACHE) {
      for (const [alt, v] of satKacheln) { if (v.z > SAT_BASIS) { satKacheln.delete(alt); break; } }
    }
    const q = QUELLEN[quelle] || QUELLEN.sat;
    const img = new Image();
    if (q.cors) img.crossOrigin = "anonymous";
    k = { img, bild: img, ok: false, z };
    satLaedt++;
    img.onload = () => {
      satLaedt--;
      if (q.machen) { const c = q.machen(img, z, x, y); if (!c) { k.err = true; return; } k.bild = c; }
      k.ok = true; satZeichnenBald(); vorladPumpe();
    };
    img.onerror = () => { satLaedt--; k.err = true; setTimeout(() => satKacheln.delete(key), 30000); vorladPumpe(); };
    img.src = q.url(z, x, y);
    satKacheln.set(key, k);
    return k;
  }

  // v16.1.0 (Kevin: „beim Reinzoomen 2–3 Sekunden unscharf“): Sobald Friday irgendwohin fliegt, steht das Ziel
  // schon fest. Darum werden die Kacheln für das Ziel sofort beim Start des Flugs angefragt – erst eine etwas
  // gröbere Stufe (wenige Kacheln, schnell da), dann die scharfe. Wenn der Globus ankommt, sind sie meist schon geladen.
  let satMass = null; // Bildschirm-Maße aus dem letzten drawSat (für die Ziel-Rechnung)
  let vorladListe = [];
  let satFlugBis = 0; // während eines Flugs keine Zwischenstufen nachladen (die braucht man nur Sekundenbruchteile)
  function vorladPumpe() {
    while (vorladListe.length && satLaedt < SAT_PARALLEL) {
      const [q, z, x, y] = vorladListe.shift();
      satKachel(z, x, y, true, q);
    }
  }
  const zielStufe = (scale, lat0) => {
    if (!satMass) return null;
    const pxGrad = scale * satMass.k * RAD / satMass.dpr * Math.min(satMass.dpr, 1.5);
    return Math.max(SAT_BASIS - 1, Math.min(17, Math.round(Math.log2((pxGrad * 360 * Math.max(0.25, Math.cos(lat0 * RAD))) / 256))));
  };
  // Kacheln einer Stufe, die beim Blick auf (lon0, lat0) mit diesem Maßstab zu sehen sind – Mitte zuerst.
  function kachelnImBlick(z, lon0, lat0, scale, max) {
    const n = 2 ** z;
    const hx = Math.asin(Math.min(1, satMass.hw / scale)) / RAD * 1.1;
    const hy = Math.asin(Math.min(1, satMass.hh / scale)) / RAD * 1.1;
    const breit = Math.min(180, hx / Math.max(0.15, Math.cos(Math.min(80, Math.abs(lat0) + hy) * RAD)));
    const mercY = (lat) => { const l = Math.max(-85, Math.min(85, lat)) * RAD; return (1 - Math.log(Math.tan(l) + 1 / Math.cos(l)) / Math.PI) / 2 * n; };
    const y0 = Math.max(0, Math.floor(mercY(lat0 + hy))), y1 = Math.min(n - 1, Math.floor(mercY(lat0 - hy)));
    const xm = (lon0 + 180) / 360 * n, ym = mercY(lat0);
    const dx = Math.ceil(breit / 360 * n) + 1;
    const liste = [];
    for (let y = y0; y <= y1; y++) for (let i = -dx; i <= dx; i++) {
      const xr = Math.floor(xm) + i;
      liste.push([((xr % n) + n) % n, y, (xr + 0.5 - xm) ** 2 + (y + 0.5 - ym) ** 2]);
    }
    liste.sort((a, b) => a[2] - b[2]);
    return liste.slice(0, max);
  }
  function satVorladen(rot, scale, dazuNehmen = false) {
    if (!satMass || !satAn()) return;
    const lon0 = -rot[0], lat0 = -rot[1];
    const z = zielStufe(scale, lat0);
    if (z == null || z <= SAT_BASIS) return;
    const neu = [];
    const dazu = (q, zz, max) => { for (const [x, y] of kachelnImBlick(zz, lon0, lat0, scale, max)) if (!satKacheln.has(`${q}/${zz}/${y}/${x}`)) neu.push([q, zz, x, y]); };
    if (z - 2 > SAT_BASIS) dazu("sat", z - 2, 16);
    dazu("sat", z, 64);
    // Relief/Meerestiefe (Windpark, Gelände) – gröbere Stufen, wie drawSat sie benutzt
    if (reliefAn() && z < 13.5) { dazu("relief", Math.min(z, 11), 24); dazu("tiefe", Math.min(z, 10), 16); }
    vorladListe = dazuNehmen ? vorladListe.concat(neu) : neu; // ein neuer Flug ersetzt das alte Ziel
    vorladPumpe();
  }

  let satRaf = 0;
  function satZeichnenBald() {
    if (satRaf) return;
    satRaf = requestAnimationFrame(() => { satRaf = 0; redrawGlobe(); });
  }

  const RAD = Math.PI / 180;
  // Web-Mercator: Kachel-Zeile (auch Bruchteile) → Breitengrad
  const satLat = (y, n) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) / RAD;

  // v8.10.0: Weitere Kachel-Quellen auf derselben Kugel – Stadtlichter (NASA Black Marble) für die Nachtseite
  // und echte Wolken von gestern (NASA VIIRS, daraus wird nur das Weiße als Wolkenschicht ausgeschnitten).
  const gestern = () => new Date(Date.now() - 864e5).toISOString().slice(0, 10);
  const QUELLEN = {
    sat: { url: (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}` },
    licht: { url: (z, x, y) => `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/${z}/${y}/${x}.png` },
    wolken: { url: (z, x, y) => `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_NOAA21_CorrectedReflectance_TrueColor/default/${gestern()}/GoogleMapsCompatible_Level9/${z}/${y}/${x}.jpg`, cors: true, machen: (img) => wolkenAusschneiden(img) },
    // v12.9.0 (Kevins Video): echte Höhen- und Tiefendaten (AWS Terrain Tiles, frei, aus SRTM/GEBCO/ETOPO) –
    // daraus malt Friday selbst das Meer in Tiefenstufen und das Relief der Berge.
    tiefe: { url: hoeheUrl, cors: true, machen: (img, z, x, y) => hoeheFaerben(img, z, y, "meer") },
    relief: { url: hoeheUrl, cors: true, machen: (img, z, x, y) => hoeheFaerben(img, z, y, "relief") },
  };
  const ansichtAn = (key, def = true) => { try { const v = localStorage.getItem(key); return v === null ? def : v !== "0"; } catch { return def; } };
  const nachtAn = () => ansichtAn("friday_globus_nacht");
  const wolkenAn = () => ansichtAn("friday_globus_wolken");
  // Aus einem echten Satellitenbild nur die Wolken behalten: hell UND farblos = Wolke (Wüste ist hell, aber gelblich).
  // Ergebnis ist ein deckendes Graustufenbild: je heller, desto dichter die Wolke; alles andere (auch schwarze Lücken
  // zwischen den Überflügen) wird schwarz = keine Wolke.
  function wolkenAusschneiden(img) {
    try {
      const c = document.createElement("canvas");
      c.width = img.naturalWidth || 256; c.height = img.naturalHeight || 256;
      const g = c.getContext("2d", { willReadFrequently: true });
      g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
      for (let i = 0; i < p.length; i += 4) {
        const r = p[i], gr = p[i + 1], b = p[i + 2];
        const mn = Math.min(r, gr, b), mx = Math.max(r, gr, b);
        const hell = Math.max(0, Math.min(1, (mn - 135) / 85));
        const grau = Math.max(0, Math.min(1, 1 - (mx - mn - 18) / 40));
        const a = hell * grau;
        const v = a * a * (3 - 2 * a) * Math.min(255, 150 + mn * 0.4);
        p[i] = v; p[i + 1] = v; p[i + 2] = Math.min(255, v * 1.03); p[i + 3] = 255;
      }
      g.putImageData(d, 0, 0);
      return c;
    } catch { return null; } // ohne Freigabe des Servers (CORS) keine Wolken
  }

  // ---------- v12.9.0 Relief + Meerestiefen ----------
  function hoeheUrl(z, x, y) { return `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`; }
  const reliefAn = () => ansichtAn("friday_globus_relief");
  // Farbverlauf nach Wassertiefe in Metern: flach türkis, Schelf hellblau, Tiefsee dunkles Marineblau.
  const TIEFE_STUFEN = [[0, [150, 228, 242]], [8, [104, 204, 236]], [30, [58, 160, 226]], [90, [34, 116, 208]], [300, [24, 86, 182]],
    [1500, [16, 60, 148]], [4000, [10, 38, 108]], [7000, [5, 20, 72]]];
  function tiefeFarbe(d) {
    if (d <= 0) return TIEFE_STUFEN[0][1];
    for (let i = 1; i < TIEFE_STUFEN.length; i++) {
      const [d1, c1] = TIEFE_STUFEN[i];
      if (d <= d1) {
        const [d0, c0] = TIEFE_STUFEN[i - 1];
        const t = (Math.log1p(d) - Math.log1p(d0)) / (Math.log1p(d1) - Math.log1p(d0));
        return [c0[0] + (c1[0] - c0[0]) * t, c0[1] + (c1[1] - c0[1]) * t, c0[2] + (c1[2] - c0[2]) * t];
      }
    }
    return TIEFE_STUFEN[TIEFE_STUFEN.length - 1][1];
  }
  // Höhenkachel (Terrarium: Höhe = R·256 + G + B/256 − 32768) → Bild.
  // art "meer": Wasser in Tiefenfarbe mit Unterwasser-Relief, Land durchsichtig.
  // art "relief": deckendes Grau-Relief (Licht von Nordwest) fürs Land, Wasser weiß – wird per „multiply“ aufs Satellitenbild gelegt.
  function hoeheFaerben(img, z, y, art) {
    try {
      const W0 = img.naturalWidth || 256, H0 = img.naturalHeight || 256;
      const c = document.createElement("canvas"); c.width = W0; c.height = H0;
      const g = c.getContext("2d", { willReadFrequently: true });
      g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, W0, H0), p = d.data;
      const n = W0 * H0, hoehe = new Float32Array(n);
      for (let i = 0, j = 0; i < n; i++, j += 4) hoehe[i] = p[j] * 256 + p[j + 1] + p[j + 2] / 256 - 32768;
      const lat = satLat(y + 0.5, 2 ** z);
      const meterProPx = 40075016 * Math.cos(lat * RAD) / (W0 * 2 ** z);
      // Überhöhung: weit weg stärker, sonst sieht man das Relief nicht
      const ueber = Math.max(1.5, Math.min(14, 2.2 * 2 ** ((9 - z) * 0.45))) * (art === "meer" ? 2.2 : 1);
      const lx = -0.5, ly = -0.5, lz = 0.7071; // Licht aus Nordwest, 45° hoch
      for (let yy = 0; yy < H0; yy++) {
        const y0 = yy > 0 ? yy - 1 : yy, y1 = yy < H0 - 1 ? yy + 1 : yy;
        for (let xx = 0; xx < W0; xx++) {
          const i = yy * W0 + xx, h = hoehe[i], j = i * 4;
          const x0 = xx > 0 ? xx - 1 : xx, x1 = xx < W0 - 1 ? xx + 1 : xx;
          const dzdx = (hoehe[yy * W0 + x1] - hoehe[yy * W0 + x0]) / ((x1 - x0 || 1) * meterProPx) * ueber;
          const dzdy = (hoehe[y1 * W0 + xx] - hoehe[y0 * W0 + xx]) / ((y1 - y0 || 1) * meterProPx) * ueber;
          const len = Math.hypot(dzdx, dzdy, 1);
          const licht = Math.max(0, (-dzdx * lx - dzdy * ly + lz) / len); // flach = 0,707
          const wasser = h < -1;
          if (art === "meer") {
            if (!wasser) { p[j + 3] = 0; continue; }
            const [r, gg, b] = tiefeFarbe(-h);
            const f = 0.72 + 0.55 * (licht - 0.5);
            p[j] = Math.min(255, r * f); p[j + 1] = Math.min(255, gg * f); p[j + 2] = Math.min(255, b * f); p[j + 3] = 255;
          } else {
            const v = wasser ? 255 : Math.max(60, Math.min(255, 255 * (0.42 + 0.84 * licht)));
            p[j] = p[j + 1] = p[j + 2] = v; p[j + 3] = 255;
          }
        }
      }
      g.putImageData(d, 0, 0);
      return c;
    } catch { return null; } // ohne Freigabe (CORS) kein Relief – dann bleibt das normale Satellitenbild
  }
  // Länder, die unter dem Meeresspiegel liegen (Polder) – dort kein Meer malen.
  const UNTER_NN = new Set(["528"]);
  let meerCanvas = null, reliefCanvas = null;

  let satZustand = "", satFeinTimer = 0;
  let lichtCanvas = null, lichtMaske = null, schattenCanvas = null, wolkenCanvas = null;
  const leinwand = (alt, w, h) => { const c = alt || document.createElement("canvas"); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } return c; };
  function drawSat() {
    const karte = $("lage-map");
    if (!karte || !projection) return;
    const an = satAn();
    karte.classList.toggle("sat-an", an);
    karte.classList.toggle("nacht-an", an && nachtAn());
    if (!an) karte.classList.remove("relief-an");
    const rect = satLayer();
    if (!an || !satCtx || !rect) return;
    const cw = rect.width, ch = rect.height;
    // Satellitenbild braucht keine volle Retina-Schärfe: höchstens 1,5-fach spart am Mac fast die
    // Hälfte der Bildpunkte, die bei jeder Drehung neu gemalt werden.
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const w = Math.round(cw * dpr), h = Math.round(ch * dpr);
    if (w < 2 || h < 2) return;
    if (satCanvas.width !== w || satCanvas.height !== h) { satCanvas.width = w; satCanvas.height = h; }
    const ctx = satCtx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // viewBox (960×500) → Canvas-Pixel, passend zu preserveAspectRatio "meet" ODER "slice".
    const slice = /slice/.test(karte.getAttribute("preserveAspectRatio") || "");
    const k = (slice ? Math.max(cw / W, ch / H) : Math.min(cw / W, ch / H)) * dpr;
    const ox = (w - W * k) / 2, oy = (h - H * k) / 2;
    satMass = { k, dpr, hw: w / 2 / k, hh: h / 2 / k };

    const rot = projection.rotate();
    // Bewegung erkennen: hat sich Drehung/Zoom seit dem letzten Bild geändert → grob zeichnen und
    // kurz nach dem Stillstand einmal fein nachzeichnen.
    const zustand = `${rot[0].toFixed(3)}|${rot[1].toFixed(3)}|${projection.scale().toFixed(2)}|${w}|${h}`;
    const grob = zustand !== satZustand && satZustand !== "";
    satZustand = zustand;
    clearTimeout(satFeinTimer);
    if (grob) satFeinTimer = setTimeout(() => { satZustand = ""; satZeichnenBald(); }, 260);
    const lon0 = -rot[0], lat0 = -rot[1];
    const sp0 = Math.sin(lat0 * RAD), cp0 = Math.cos(lat0 * RAD);
    // Kosinus des Winkels zum Kugelmittelpunkt: > 0 = Vorderseite
    const vorne = (lon, lat) => sp0 * Math.sin(lat * RAD) + cp0 * Math.cos(lat * RAD) * Math.cos((lon - lon0) * RAD);
    // v5.3.2: eigene, schnelle Orthografie-Rechnung (wie d3.geoOrthographic, ohne dessen Umwege) –
    // wird pro Bild tausende Male gebraucht. Rückseite → null.
    const sk = projection.scale() * k, [tx0, ty0] = projection.translate();
    const txk = tx0 * k + ox, tyk = ty0 * k + oy;
    const cL = Math.cos(rot[0] * RAD), sL = Math.sin(rot[0] * RAD);
    const schnell = !rot[2];
    const proj = (lon, lat) => {
      if (!schnell) { const p = projection([lon, lat]); return p ? [p[0] * k + ox, p[1] * k + oy] : null; }
      const la = lat * RAD, lo = lon * RAD, cla = Math.cos(la);
      const x0 = cla * Math.cos(lo), y0 = cla * Math.sin(lo), z0 = Math.sin(la);
      const x = x0 * cL - y0 * sL, y = x0 * sL + y0 * cL;
      if (x * cp0 + z0 * sp0 < 0) return null;
      return [txk + sk * y, tyk - sk * (z0 * cp0 - x * sp0)];
    };
    // v5.3.3: Punkt hinter dem Rand → auf den Kugelrand in seiner Richtung legen. So können Zellen am Rand
    // gezeichnet werden, statt sie wegzulassen (vorher blieben dort dunkle Rechtecke, z. B. über Alaska).
    proj.rand = schnell ? (lon, lat) => {
      const la = lat * RAD, lo = lon * RAD, cla = Math.cos(la);
      const x0 = cla * Math.cos(lo), y0 = cla * Math.sin(lo), z0 = Math.sin(la);
      const x = x0 * cL - y0 * sL, y = x0 * sL + y0 * cL;
      let sy = y, sz = z0 * cp0 - x * sp0;
      if (x * cp0 + z0 * sp0 < 0) { const l = Math.hypot(sy, sz) || 1; sy /= l; sz /= l; }
      return [txk + sk * sy, tyk - sk * sz];
    } : null;

    const R = projection.scale() * k;
    // Kachel-Stufe passend zur Bildschirm-Auflösung in der Mitte (Mercator wird nach Norden größer).
    const pxGrad = R * RAD / dpr * Math.min(dpr, 1.5);
    const zZiel = Math.max(SAT_BASIS - 1, Math.min(17, Math.round(Math.log2((pxGrad * 360 * Math.max(0.25, Math.cos(lat0 * RAD))) / 256))));
    const schicht = { vorne, proj, w, h, grob, txk, tyk, sk, lon0 };

    // v8.10.0: Die Kartenkacheln reichen nur bis 85° Breite – an den Polen blieb ein schwarzes Loch.
    // Jetzt liegt dort eine Eiskappe in der Farbe der Polkacheln.
    const pfad = d3geo.geoPath(projection, ctx);
    ctx.setTransform(k, 0, 0, k, ox, oy);
    ctx.fillStyle = "#dfe6ec";
    for (const pol of [90, -90]) { ctx.beginPath(); pfad(d3geo.geoCircle().center([0, pol]).radius(5.5).precision(3)()); ctx.fill(); }
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    kachelSchicht(ctx, "sat", zZiel, SAT_BASIS, schicht);

    // v12.9.0 (Kevins Video): Relief der Berge + Meer in Tiefenstufen aus echten Höhendaten.
    // Ganz nah (Straßen-Ebene) blendet es aus – dort ist das Satellitenfoto schärfer.
    const reliefStaerke = reliefAn() ? Math.max(0, Math.min(1, (13.5 - zZiel) / 2.5)) : 0;
    if (reliefStaerke > 0.01) {
      const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2);
      reliefCanvas = leinwand(reliefCanvas, hw, hh);
      const rc = reliefCanvas.getContext("2d");
      rc.setTransform(1, 0, 0, 1, 0, 0); rc.clearRect(0, 0, hw, hh);
      meshS = 0.5;
      const rDa = kachelSchicht(rc, "relief", Math.min(zZiel, 11), 2, schicht, 10, 2);
      meshS = 1;
      if (rDa) {
        ctx.globalCompositeOperation = "multiply";
        ctx.globalAlpha = 0.85 * reliefStaerke;
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(reliefCanvas, 0, 0, hw * 2, hh * 2);
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
      }
      meerCanvas = leinwand(meerCanvas, w, h);
      const mc = meerCanvas.getContext("2d");
      mc.setTransform(1, 0, 0, 1, 0, 0); mc.clearRect(0, 0, w, h);
      if (kachelSchicht(mc, "tiefe", Math.min(zZiel, 10), 2, schicht, 10, 2)) {
        const unter = (geoSets[geoMode]?.features || []).filter((f) => UNTER_NN.has(String(f.id).padStart(3, "0")));
        if (unter.length) {
          mc.setTransform(k, 0, 0, k, ox, oy);
          mc.globalCompositeOperation = "destination-out";
          const mp = d3geo.geoPath(projection, mc);
          mc.beginPath(); for (const f of unter) mp(f); mc.fill();
          mc.globalCompositeOperation = "source-over"; mc.setTransform(1, 0, 0, 1, 0, 0);
        }
        ctx.globalAlpha = reliefStaerke;
        ctx.drawImage(meerCanvas, 0, 0);
        ctx.globalAlpha = 1;
      }
    }
    karte.classList.toggle("relief-an", reliefStaerke > 0.01);

    // Wolken von gestern (grobe Kacheln genügen, Wolken sind weich).
    // Die Wolken-Kacheln sind deckende Graustufen (schwarz = keine Wolke) und werden aufgehellt ("screen") – so gibt es
    // an den überlappenden Zellrändern keine doppelt durchsichtigen Streifen.
    if (wolkenAn()) {
      const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2);
      wolkenCanvas = leinwand(wolkenCanvas, hw, hh);
      const wc = wolkenCanvas.getContext("2d");
      wc.setTransform(1, 0, 0, 1, 0, 0); wc.clearRect(0, 0, hw, hh);
      meshS = 0.5;
      const da = kachelSchicht(wc, "wolken", Math.min(zZiel, 5), 2, schicht, 8);
      meshS = 1;
      if (da) {
        ctx.globalCompositeOperation = "screen";
        // v10.5.1: je näher, desto weniger Wolken – ganz nah sieht man den Boden statt einer grauen Wolkendecke
        const nah = projection ? projection.scale() / baseScale : 1;
        ctx.globalAlpha = 0.95 * Math.max(0, Math.min(1, (14 - nah) / 9));
        ctx.imageSmoothingEnabled = true;
        if (ctx.globalAlpha > 0.01) ctx.drawImage(wolkenCanvas, 0, 0, hw * 2, hh * 2);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
      }
    }

    // Nachtseite: echte Tag/Nacht-Grenze mit weichem Dämmerungs-Saum, darauf die Stadtlichter.
    // Der Schatten wird je Bildpunkt einer kleinen Leinwand (1/6 Auflösung) aus dem Winkel zur Sonne berechnet und
    // weich hochskaliert – das ist schnell und hat keine Kanten (Polygone am Kugelrand gaben harte Streifen).
    if (nachtAn()) {
      const [slon, slat] = subsolar();
      const nlo = (slon + 180) * RAD, nla = -slat * RAD;
      const nx0 = Math.cos(nla) * Math.cos(nlo), ny0 = Math.cos(nla) * Math.sin(nlo), nz0 = Math.sin(nla);
      const nx = nx0 * cL - ny0 * sL, ny = nx0 * sL + ny0 * cL;
      // Nachtpunkt in Blickrichtung: rechts, oben, zum Betrachter
      const vR = ny, vO = nz0 * cp0 - nx * sp0, vT = nx * cp0 + nz0 * sp0;
      const f = 6, sw = Math.max(2, Math.ceil(w / f)), sh = Math.max(2, Math.ceil(h / f));
      schattenCanvas = leinwand(schattenCanvas, sw, sh);
      lichtMaske = leinwand(lichtMaske, sw, sh);
      const sc = schattenCanvas.getContext("2d"), lm = lichtMaske.getContext("2d");
      const bs = sc.createImageData(sw, sh), bl = lm.createImageData(sw, sh);
      const glatt = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
      for (let j = 0; j < sh; j++) {
        const oben = -((j + 0.5) * f - tyk) / sk;
        for (let i = 0; i < sw; i++) {
          let rechts = ((i + 0.5) * f - txk) / sk, o = oben;
          let q = rechts * rechts + o * o;
          if (q > 1.2) continue;
          if (q > 1) { const l = Math.sqrt(q); rechts /= l; o /= l; q = 1; } // knapp außerhalb: Wert vom Rand
          const tiefe = Math.sqrt(1 - q);
          const cosd = rechts * vR + o * vO + tiefe * vT; // > 0 = Nacht
          const ix = (j * sw + i) * 4;
          bs.data[ix] = 1; bs.data[ix + 1] = 4; bs.data[ix + 2] = 14;
          bs.data[ix + 3] = Math.round(212 * glatt(-0.13, 0.22, cosd));
          bl.data[ix + 3] = Math.round(255 * glatt(-0.03, 0.18, cosd));
        }
      }
      sc.putImageData(bs, 0, 0);
      lm.putImageData(bl, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.globalCompositeOperation = "source-atop"; // nur auf der Kugel, nicht auf den Sternen
      ctx.drawImage(schattenCanvas, 0, 0, sw * f, sh * f);
      ctx.globalCompositeOperation = "source-over";
      const lw = Math.ceil(w / 2), lh = Math.ceil(h / 2);
      lichtCanvas = leinwand(lichtCanvas, lw, lh);
      const lc = lichtCanvas.getContext("2d");
      lc.setTransform(1, 0, 0, 1, 0, 0); lc.globalCompositeOperation = "source-over"; lc.clearRect(0, 0, lw, lh);
      meshS = 0.5;
      const lichtDa = kachelSchicht(lc, "licht", Math.min(zZiel, 8), 2, schicht, grob ? 6 : 10);
      meshS = 1;
      if (lichtDa) {
        lc.setTransform(1, 0, 0, 1, 0, 0);
        lc.globalCompositeOperation = "destination-in";
        lc.imageSmoothingEnabled = true;
        lc.drawImage(lichtMaske, 0, 0, sw * f / 2, sh * f / 2);
        lc.globalCompositeOperation = "source-over";
        ctx.globalCompositeOperation = "screen";
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(lichtCanvas, 0, 0, lw * 2, lh * 2);
        ctx.globalCompositeOperation = "source-over";
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  // Eine Kachel-Quelle auf die Kugel malen (alle sichtbaren Kacheln, feine zuerst in der Mitte, gröbere als Ersatz).
  // Gibt zurück, ob überhaupt etwas gezeichnet wurde.
  // v8.10.0: Wolken und Stadtlichter sind weich – sie werden auf halber Auflösung gemalt (meshS = 0.5) und hochskaliert.
  let meshS = 1;
  // v16.3.0: maxGrober = wie viele Stufen gröber eine Ersatz-Kachel höchstens sein darf. Für Relief und Meerestiefe
  // nur 2: Die Farben sind flächig, eine 16-fach vergrößerte Kachel ergab große bunte Klötze (Kevins Foto, Andalusien).
  // Dann lieber kurz das Satellitenbild darunter zeigen, bis die passende Kachel da ist.
  function kachelSchicht(ctx, quelle, zZiel, basis, { vorne, proj, w, h, grob, txk, tyk, sk, lon0 }, nMax = 12, maxGrober = 99) {
    const RAND = 0.03;
    const randZellen = [];
    const zeichnen = [];
    let etwas = false;
    // Ist (ein Teil) der Kachel sichtbar? 5×5 Stichproben, Rahmen der sichtbaren Punkte gegen den Bildschirm.
    const imBild = (z, x, y) => {
      const n = 2 ** z;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, treffer = 0;
      for (let i = 0; i <= 4; i++) {
        const lat = satLat(y + i / 4, n);
        for (let j = 0; j <= 4; j++) {
          const lon = (x + j / 4) / n * 360 - 180;
          if (vorne(lon, lat) < RAND) continue;
          const p = proj(lon, lat);
          if (!p) continue;
          treffer++;
          if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0];
          if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1];
        }
      }
      if (!treffer) return z < 3; // grobe Kacheln: weiter prüfen (Stichproben können danebenliegen)
      return x1 >= -8 && y1 >= -8 && x0 <= w + 8 && y0 <= h + 8;
    };
    const suche = (z, x, y) => {
      if (!imBild(z, x, y)) return;
      if (z <= basis) satKachel(z, x, y, true, quelle); // grobe Grundkacheln immer laden (Ersatz, solange feine fehlen)
      if (z >= zZiel) { zeichnen.push([z, x, y]); return; }
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) suche(z + 1, x * 2 + dx, y * 2 + dy);
    };
    suche(0, 0, 0);
    // Mitte zuerst laden – dort schaut man hin.
    const mxT = (lon0 + 180) / 360 * 2 ** zZiel;
    zeichnen.sort((a, b) => Math.abs(a[1] - mxT) - Math.abs(b[1] - mxT));

    // v5.3.3: Grundschicht aus groben Kacheln zuerst – fehlt irgendwo eine feine Kachel (noch nicht geladen,
    // leer geliefert, Zelle ausgelassen), sieht man dort ein etwas unschärferes Bild statt eines dunklen Rechtecks.
    if (zZiel > basis && zZiel - basis <= maxGrober) {
      const nB = 2 ** basis;
      for (let yB = 0; yB < nB; yB++) for (let xB = 0; xB < nB; xB++) {
        if (!imBild(basis, xB, yB)) continue;
        const kachel = satKachel(basis, xB, yB, false, quelle);
        if (kachel?.ok) { satMesh(ctx, kachel.bild, 0, 0, 256, basis, xB, yB, vorne, proj, true, randZellen, 8); etwas = true; }
      }
    }
    for (const [z, x, y] of zeichnen) {
      // v16.1.0: Im Flug nur grobe Stufen laden – die scharfen Kacheln fürs Ziel holt satVorladen() schon.
      const imFlug = performance.now() < satFlugBis;
      let kz = z, kx = x, ky = y, kachel = satKachel(z, x, y, !imFlug || z <= 6, quelle);
      // Fehlt die Kachel noch: die nächstgröbere geladene nehmen (Ausschnitt daraus). Die Stufe zwei darüber
      // wird dabei mit angefragt – eine Kachel dort deckt 16 feine ab und ist schnell da (scharf in Etappen).
      while ((!kachel || !kachel.ok) && kz > 0 && z - kz < maxGrober) {
        kz--; kx >>= 1; ky >>= 1;
        kachel = satKachel(kz, kx, ky, kz === z - 2 && !imFlug, quelle);
      }
      if (!kachel?.ok) continue;
      const teil = 2 ** (z - kz);
      const sw = 256 / teil;
      const sx = (x - kx * teil) * sw, sy = (y - ky * teil) * sw;
      satMesh(ctx, kachel.bild, sx, sy, sw, z, x, y, vorne, proj, grob, randZellen, nMax);
      etwas = true;
    }
    // Randzellen in einem eigenen Durchgang mit Kreis-Ausschnitt (nur für diese wenigen Zellen – billig).
    if (randZellen.length) {
      ctx.setTransform(meshS, 0, 0, meshS, 0, 0);
      ctx.save();
      ctx.beginPath();
      ctx.arc(txk, tyk, sk, 0, Math.PI * 2);
      ctx.clip();
      for (const [img, qx, qy, qs, ux, uy, vx, vy, ex, ey, eu, ev] of randZellen) {
        ctx.setTransform(ux * meshS, uy * meshS, vx * meshS, vy * meshS, ex * meshS, ey * meshS);
        try { ctx.drawImage(img, qx, qy, qs, qs, -eu, -ev, qs + 2 * eu, qs + 2 * ev); } catch { /* s. o. */ }
      }
      ctx.restore();
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    return etwas;
  }

  // Eine Kachel in Zellen teilen und jede Zelle per affiner Abbildung zeichnen (Mesh).
  function satMesh(ctx, img, sx, sy, sw, z, x, y, vorne, proj, grob, randZellen, nMax = 12) {
    const rand = 0.03;
    const n = 2 ** z;
    const lonA = x / n * 360 - 180, lonB = (x + 1) / n * 360 - 180;
    // Zellen-Zahl nach Größe auf dem Bildschirm (v5.3.1): vorher immer 4×4 bzw. 8×8 Zellen je Kachel
    // → in der Weltansicht über 4000 drawImage pro Bild, das ließ den Mac hängen. Jetzt ~1 Zelle je
    // 140 Bildpunkte, am Kugelrand (stark gekrümmt) feiner.
    const latO = satLat(y, n), latU = satLat(y + 1, n);
    const ecken = [[lonA, latO], [lonB, latO], [lonA, latU], [lonB, latU], [(lonA + lonB) / 2, satLat(y + 0.5, n)]];
    let groesse = 0, minVorne = 1;
    const ep = ecken.map(([lo, la]) => { minVorne = Math.min(minVorne, vorne(lo, la)); return proj(lo, la); });
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
      if (ep[i] && ep[j]) groesse = Math.max(groesse, Math.hypot(ep[i][0] - ep[j][0], ep[i][1] - ep[j][1]));
    }
    // In Bewegung (Drehen/Zoomen) gröber – man sieht es nicht, spart aber viel Arbeit; im Stand fein.
    const G = grob ? 2.5 : 1;
    let N = Math.ceil(groesse / (140 * G));
    // Verzerrung: Zellen werden als Parallelogramm gemalt. Weicht die echte Form ab (Trapez nach Norden,
    // Krümmung), entstehen schwarze Keile. Die Abweichung schrumpft mit N² → so fein teilen, dass sie je Zelle
    // unter ~1 px bleibt (die 1,4-px-Überlappung deckt den Rest).
    if (ep.every(Boolean)) {
      const [a, b, c, d, m] = ep;
      const eck = Math.hypot(b[0] + c[0] - a[0] - d[0], b[1] + c[1] - a[1] - d[1]);
      const mit = Math.hypot((a[0] + b[0] + c[0] + d[0]) / 4 - m[0], (a[1] + b[1] + c[1] + d[1]) / 4 - m[1]);
      N = Math.max(N, Math.ceil(Math.sqrt(eck / (grob ? 4 : 2.4))), Math.ceil(Math.sqrt(mit / (grob ? 1.6 : 1))));
    } else N = Math.max(N, 4);
    if (minVorne < 0.2) N = Math.max(N, 2, Math.ceil(groesse / (50 * G))); // Rand: feiner, sonst Lücken
    N = Math.max(1, Math.min(nMax, N));
    const pts = [], vis = [];
    for (let i = 0; i <= N; i++) {
      const lat = satLat(y + i / N, n);
      for (let j = 0; j <= N; j++) {
        const lon = lonA + (lonB - lonA) * j / N;
        const v = vorne(lon, lat);
        vis.push(v > rand * 0.3);
        pts.push(proj.rand && v <= rand * 0.3 ? proj.rand(lon, lat) : proj(lon, lat));
      }
    }
    const zs = sw / N;
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        const a = i * (N + 1) + j, b = a + 1, c = a + N + 1, d = c + 1;
        const ganz = vis[a] && vis[b] && vis[c] && vis[d];
        if (!ganz && !(proj.rand && (vis[a] || vis[b] || vis[c] || vis[d]))) continue;
        const tl = pts[a], tr = pts[b], bl = pts[c];
        if (!tl || !tr || !bl) continue;
        // Kleine Überlappung gegen feine Nähte zwischen den Zellen.
        const ux = (tr[0] - tl[0]) / zs, uy = (tr[1] - tl[1]) / zs;
        const vx = (bl[0] - tl[0]) / zs, vy = (bl[1] - tl[1]) / zs;
        const su = Math.hypot(ux, uy) || 1, sv = Math.hypot(vx, vy) || 1;
        const ue = grob ? 2.4 : 1.4; // Überlappung gegen Nähte
        const eu = Math.min(ue / su, zs * 0.25), ev = Math.min(ue / sv, zs * 0.25); // am Rand nicht ausufern
        if (!ganz) { randZellen.push([img, sx + j * zs, sy + i * zs, zs, ux, uy, vx, vy, tl[0], tl[1], eu, ev]); continue; }
        ctx.setTransform(ux * meshS, uy * meshS, vx * meshS, vy * meshS, tl[0] * meshS, tl[1] * meshS);
        try { ctx.drawImage(img, sx + j * zs, sy + i * zs, zs, zs, -eu, -ev, zs + 2 * eu, zs + 2 * ev); } catch { /* defektes Bild: Grundschicht bleibt sichtbar */ }
      }
    }
  }

  // ---------- Drehen ----------
  let spinErzwungen = false, spinTempo = 1; // v8.10.0: Bildschirmschoner dreht immer (langsam), auch wenn die Drehung aus ist
  // v15.10.0 (Kevins Wunsch): Der Globus dreht nur von allein, wenn nichts gemacht wird. Jedes Antippen/Klicken,
  // Mausrad oder jede Taste im Lagezentrum hält ihn an; erst nach RUHE_MS ohne Bedienung dreht er weiter –
  // und auch dann nur, wenn nicht hineingezoomt ist (sonst bliebe der gewählte Ort nicht im Blick).
  const RUHE_MS = 60 * 1000;
  let letzteAktion = -Infinity;
  const aktion = () => { letzteAktion = performance.now(); };
  const ruhig = (now) => spinErzwungen || (now - letzteAktion >= RUHE_MS && projection.scale() <= baseScale * 1.3);
  function startSpin() {
    spinning = true;
    cancelAnimationFrame(autoRaf);
    lastFrame = performance.now();
    const tick = (now) => {
      const dt = now - lastFrame;
      const spinOn = spinErzwungen || (() => { try { return localStorage.getItem("friday_globespin") !== "0"; } catch { return true; } })();
      if (spinning && spinOn && !selected && ruhig(now) && dt >= (window.FridayLeistung?.globusMs || 30)) { // ~30 fps (Handy ~15), schont ältere Geräte
        lastFrame = now;
        const r = projection.rotate();
        projection.rotate([r[0] + Math.min(100, dt) * 0.004 * spinTempo, r[1], r[2]]); // langsame Erddrehung
        redrawGlobe();
      }
      autoRaf = requestAnimationFrame(tick);
    };
    autoRaf = requestAnimationFrame(tick);
  }

  // v8.10.0: Flüge laufen auf dem Großkreis (kürzester Weg über die Kugel) statt Länge/Breite getrennt zu schieben,
  // weite Flüge holen in der Mitte etwas Abstand (weicher Bogen) und dauern etwas länger. Zoom wechselt gleichmäßig
  // (logarithmisch), damit tiefes Hineinzoomen nicht am Ende "springt".
  function animateGlobe(toRotate, toScale, ms = 1000, done) {
    if (done !== startSpin) aktion(); // Flug zu einem Ort: dort bleiben (nur „zurück zur Welt“ darf gleich weiterdrehen)
    const fromR = projection.rotate(), fromS = projection.scale();
    const von = [-fromR[0], -fromR[1]], nach = [-toRotate[0], -toRotate[1]];
    const grad = d3geo ? d3geo.geoDistance(von, nach) / RAD : 0;
    const weg = d3geo && grad > 0.01 ? d3geo.geoInterpolate(von, nach) : null;
    const dauer = ms * (grad > 40 ? 1 + Math.min(0.7, (grad - 40) / 140 * 0.7) : 1);
    const bogen = grad > 20 ? Math.min(0.5, grad / 180 * 0.65) : 0;
    const boden = Math.min(fromS, toScale, baseScale) * 0.86;
    const start = performance.now();
    cancelAnimationFrame(viewAnim);
    stoppeSchwung();
    zielScale = null;
    spinning = false;
    const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const short = (a, b) => { let d = (b - a) % 360; if (d > 180) d -= 360; if (d < -180) d += 360; return a + d; };
    const lonZiel = short(fromR[0], toRotate[0]);
    satVorladen(toRotate, toScale);
    satFlugBis = dauer > 300 ? performance.now() + dauer + 50 : 0;
    const step = (now) => {
      const p = Math.min(1, (now - start) / dauer), e = ease(p);
      if (weg) { const c = weg(e); projection.rotate([-c[0], -c[1], 0]); }
      else projection.rotate([fromR[0] + (lonZiel - fromR[0]) * e, fromR[1] + (toRotate[1] - fromR[1]) * e, 0]);
      let sc = fromS * Math.pow(toScale / fromS, e);
      if (bogen) sc = Math.max(boden, sc * (1 - bogen * Math.sin(Math.PI * p)));
      projection.scale(sc);
      redrawGlobe();
      if (p < 1) viewAnim = requestAnimationFrame(step);
      else { satFlugBis = 0; projection.rotate([toRotate[0], toRotate[1], 0]); projection.scale(toScale); redrawGlobe(); if (done) done(); }
    };
    viewAnim = requestAnimationFrame(step);
  }

  // Größtes Stück eines Landes (USA ohne Alaska/Hawaii, Frankreich ohne Überseegebiete …).
  function landFeature(id) {
    const set = geoSets.hi || geoSets.lo;
    return set?.features.find((f) => String(f.id).padStart(3, "0") === id) || null;
  }
  function hauptteil(f) {
    if (!f || !f.geometry) return null;
    if (f.geometry.type !== "MultiPolygon") return f;
    let best = null, bestA = -1;
    for (const coords of f.geometry.coordinates) {
      const poly = { type: "Polygon", coordinates: coords };
      const a = d3geo.geoArea(poly);
      if (a > bestA) { bestA = a; best = poly; }
    }
    return best ? { type: "Feature", properties: {}, geometry: best } : f;
  }
  // Wie nah muss der Globus heran, damit das Land das Bild füllt?
  function passendeGroesse(teil, rot) {
    try {
      const p = d3geo.geoOrthographic().rotate(rot).scale(baseScale).translate(projection.translate()).clipAngle(90);
      const [[x0, y0], [x1, y1]] = d3geo.geoPath(p).bounds(teil);
      const k = Math.min((W * 0.7) / Math.max(1, x1 - x0), (H * 0.7) / Math.max(1, y1 - y0));
      return Math.max(baseScale * 1.8, Math.min(baseScale * ZOOM_MAX, baseScale * k));
    } catch { return baseScale * 3; }
  }

  function flyToCountry(id) {
    const c = countries.find((x) => x.id === id);
    if (!c || !projection) return;
    $("lage-world").classList.remove("hidden");
    detailAus();
    const teil = hauptteil(landFeature(id));
    let mitte = [c.lon, c.lat];
    if (teil) { try { mitte = d3geo.geoCentroid(teil); } catch { /* Mittelpunkt aus der Liste */ } }
    const rot = [-mitte[0], -mitte[1], 0];
    const ziel = teil ? passendeGroesse(teil, rot) : baseScale * 3;
    // Erst zum Land drehen, dann tief hineinzoomen und auf die Detailkarte umschalten.
    // v16.1.0: Die Detailkarte wird schon während des Flugs unsichtbar aufgebaut – ihre Kacheln laden dann
    // parallel, und beim Ankommen blendet sie scharf ein statt erst noch 2–3 Sekunden nachzuladen.
    const bereit = detailAn(id, teil, mitte, { zeigen: false });
    animateGlobe(rot, ziel, 1400, () => { if (selected === id) bereit.then(() => detailZeigen(id)); });
  }

  // ---------- Detailkarte: echte Karte mit Städten, Straßen und Gelände ----------
  let detailMap = null, detailLayers = null, detailUmriss = null, detailStil = "sat";
  const detailErlaubt = () => { try { return localStorage.getItem("friday_lage_detail") !== "0"; } catch { return true; } };
  function detailStilSetzen(stil) {
    const L = window.L;
    if (!L || !detailMap) return;
    detailStil = stil;
    try { localStorage.setItem("friday_lage_detailstil", stil); } catch { /* egal */ }
    if (detailLayers) detailLayers.forEach((l) => detailMap.removeLayer(l));
    detailLayers = stil === "karte"
      // v15.3.1: CARTO verlangt jetzt einen Schlüssel → dunkle Karte von Esri (ohne Schlüssel)
      ? [L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, maxNativeZoom: 16, keepBuffer: 4, attribution: "© Esri, HERE, Garmin, © OpenStreetMap" }),
        L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, maxNativeZoom: 16, keepBuffer: 4 })]
      : [
        L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, keepBuffer: 4, attribution: "© Esri" }),
        L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, opacity: 0.85, keepBuffer: 4 }),
      ];
    detailLayers.forEach((l) => l.addTo(detailMap));
    detailUmriss?.bringToFront();
    document.querySelectorAll("#lage-dm-stil button").forEach((b) => b.classList.toggle("active", b.dataset.stil === stil));
  }
  // v1.133.0: Länder über der Datumsgrenze (Russland, Fidschi, USA/Alaska-Inseln): Die Kartendaten springen
  // dort von +180° auf −180°. Leaflet/MapLibre zeichnen diesen Sprung als waagerechte Linie quer über die Karte.
  // Darum jeden Ring "durchgehend" machen (179 → 181 statt 179 → −179) und neben die Landesmitte schieben.
  function ohneDatumsgrenze(f, mitteLon) {
    const g = f?.geometry;
    if (!g || (g.type !== "Polygon" && g.type !== "MultiPolygon")) return f;
    const ring = (r) => {
      const out = [];
      let versatz = 0, vorher = null;
      for (const [lon, lat] of r) {
        if (vorher !== null) {
          const d = lon + versatz - vorher;
          if (d > 180) versatz -= 360;
          else if (d < -180) versatz += 360;
        }
        vorher = lon + versatz;
        out.push([vorher, lat]);
      }
      // Ring um den Pol (Antarktis): lässt sich nicht flach schließen → unverändert lassen
      if (out.length > 1 && Math.abs(out[0][0] - out[out.length - 1][0]) > 180) return r;
      let mittel = 0;
      for (const p of out) mittel += p[0];
      mittel /= out.length;
      let schub = 0;
      while (mittel + schub - mitteLon > 180) schub -= 360;
      while (mittel + schub - mitteLon < -180) schub += 360;
      return schub ? out.map(([x, y]) => [x + schub, y]) : out;
    };
    const poly = (p) => p.map(ring);
    const coordinates = g.type === "Polygon" ? poly(g.coordinates) : g.coordinates.map(poly);
    return { type: "Feature", id: f.id, properties: f.properties || {}, geometry: { type: g.type, coordinates } };
  }
  function landMitteLon(f) {
    const teil = hauptteil(f);
    try { return d3geo.geoCentroid(teil || f)[0]; } catch { return 0; }
  }
  window.FridayDatumsgrenze = ohneDatumsgrenze;
  let leicht = false; // v1.121.3: Welt-Runde auf dem Handy: ohne Detailkarte, Schiffe und Flugzeuge (spart Speicher)
  function detailZeigen(id) {
    const box = $("lage-detailmap");
    if (!box || selected !== id || box.classList.contains("hidden")) return;
    box.style.pointerEvents = "";
    detailMap?.invalidateSize();
    requestAnimationFrame(() => box.classList.add("show"));
  }
  async function detailAn(id, teil, mitte, { zeigen = true } = {}) {
    if (!detailErlaubt() || leicht) return;
    const box = $("lage-detailmap");
    if (!box) return;
    try {
      leafletReady ??= ladeLeaflet();
      await leafletReady;
      if (selected !== id) return;
      const L = window.L;
      box.classList.remove("hidden");
      if (!zeigen) { box.classList.remove("show"); box.style.pointerEvents = "none"; } // unsichtbar vorbereiten
      if (!detailMap) {
        // keepBuffer: mehr Kacheln rund um den Blick behalten → beim Verschieben sofort scharf
        detailMap = L.map("lage-dm-map", { attributionControl: true, zoomControl: false, worldCopyJump: true, zoomSnap: 0.25, fadeAnimation: false });
        detailMap.attributionControl.setPrefix(false);
        L.control.zoom({ position: "bottomright" }).addTo(detailMap);
        try { detailStil = localStorage.getItem("friday_lage_detailstil") || "sat"; } catch { /* egal */ }
        detailStilSetzen(detailStil);
        window.FridayLagebild?.detailKarte?.(detailMap);
        // v6.8.0: Alles auf der Detailkarte antippbar → Steckbrief (See, Berg, Fluss, Stadt, Firma …)
        detailMap.on("click", (ev) => {
          const ziel = ev.originalEvent?.target;
          if (ziel?.classList?.contains("leaflet-interactive") || ziel?.closest?.(".leaflet-marker-icon")) return; // Ebenen-Punkte haben eigene Karten
          const ll = ev.latlng.wrap();
          dispatchEvent(new CustomEvent("friday-stelle", { detail: { lat: ll.lat, lon: ll.lng, zoom: detailMap.getZoom(), quelle: "karte" } }));
        });
        detailMap.on("moveend", () => {
          const c = detailMap.getCenter().wrap();
          dispatchEvent(new CustomEvent("friday-blick", { detail: { lat: c.lat, lon: c.lng, zoom: detailMap.getZoom() } }));
        });
      }
      detailMap.invalidateSize();
      if (detailUmriss) { detailMap.removeLayer(detailUmriss); detailUmriss = null; }
      const roh = landFeature(id);
      const ganz = roh ? ohneDatumsgrenze(roh, mitte?.[0] ?? landMitteLon(roh)) : null;
      if (ganz) detailUmriss = L.geoJSON(ganz, { interactive: false, style: { color: "#ff8a1e", weight: 2.5, opacity: 0.95, fill: false } }).addTo(detailMap);
      let grenzen = null;
      if (teil) {
        const [[w, s], [e, n]] = d3geo.geoBounds(teil);
        grenzen = L.latLngBounds([s, w], [n, e < w ? e + 360 : e]);
      }
      if (grenzen && grenzen.isValid()) detailMap.fitBounds(grenzen, { padding: [24, 24], maxZoom: 9 });
      else detailMap.setView([mitte[1], mitte[0]], 6);
      if (zeigen) { box.style.pointerEvents = ""; requestAnimationFrame(() => box.classList.add("show")); }
    } catch {
      box.classList.add("hidden"); // ohne Detailkarte bleibt der Globus
    }
  }
  function detailAus() {
    const box = $("lage-detailmap");
    if (!box) return;
    box.style.pointerEvents = "";
    box.classList.remove("show");
    box.classList.add("hidden");
  }
  $("lage-dm-globus")?.addEventListener("click", () => {
    detailAus();
    const id = selected;
    if (id) { const teil = hauptteil(landFeature(id)); if (teil) animateGlobe(projection.rotate(), Math.min(projection.scale(), baseScale * 2.2), 700); }
  });
  $("lage-dm-stil")?.addEventListener("click", (e) => { const b = e.target.closest("button[data-stil]"); if (b) detailStilSetzen(b.dataset.stil); });

  // Schnittstelle für Zusatz-Ebenen (lagebild.js): eigene Gruppen im Globus, Neuzeichnen, Hinfliegen.
  window.FridayGlobus = {
    bereit: () => mapReady || Promise.resolve(),
    // v5.2.0: Zoomen per Sprache („näher ran“, „weiter weg“, „ganze Welt“).
    zoom: (f) => { spinning = false; if (Number(f) > 1 && projection && projection.scale() >= baseScale * ZOOM_MAX * 0.995 && inDie3dWelt()) return; zoomBy(Number(f) || 1); },
    welt: () => flyToWorld(),
    el, visible,
    projektion: () => projection,
    pfad: () => geoPath,
    basis: () => baseScale,
    onRedraw: (fn) => redrawHooks.push(fn),
    neu: () => redrawGlobe(),
    land: (lon, lat) => nearestCountry(lon, lat),
    // Land genau an diesem Punkt (leer = über dem Meer)
    landAn: (lon, lat) => {
      if (!d3geo || !geoSets.lo) return null;
      const f = geoSets.lo.features.find((x) => d3geo.geoContains(x, [lon, lat]));
      if (!f) return "";
      const id = String(f.id).padStart(3, "0");
      return countries.find((c) => c.id === id)?.name || f.properties?.name || "";
    },
    zu: (lon, lat, faktor = 3) => { if (!projection) return; detailAus(); $("lage-world")?.classList.remove("hidden"); animateGlobe([-lon, -lat, 0], baseScale * faktor, 1200); },
    // v4.8.0: Vollbild-Ansicht – der Globus soll die ganze Bühne füllen (statt sich einzupassen).
    fuellen: (v) => { const k = $("lage-map"); const neu = v ? "xMidYMid slice" : "xMidYMid meet"; if (k && k.getAttribute("preserveAspectRatio") !== neu) { k.setAttribute("preserveAspectRatio", neu); satZeichnenBald(); } },
    landWaehlen: (id) => select(id),
    // v8.10.0 (globus-plus.js): weicher Flug zu Drehung/Zoom, d3-geo, Land-Umriss, Drehung für den Bildschirmschoner
    // v16.1.0: Kacheln für ein späteres Ziel schon jetzt holen (z. B. die nächste Gegend im Suchlauf)
    vorladen: (rot, scale) => satVorladen(rot, scale, true),
    flug: (rot, scale, ms = 1400, done) => { if (projection) { detailAus(); $("lage-world")?.classList.remove("hidden"); animateGlobe(rot, scale, ms, done); } },
    d3: () => d3geo,
    landUmriss: (id) => landFeature(String(id).padStart(3, "0")),
    hauptteil: (f) => hauptteil(f),
    drehen: (an, { erzwingen = false, tempo = 1 } = {}) => {
      spinErzwungen = Boolean(an && erzwingen); spinTempo = tempo;
      if (an) { if (!selected && projection) startSpin(); } else spinning = false;
    },
    gewaehlt: () => selected,
    // Detailkarte (Leaflet) + Umriss des gewählten Landes – für das 3D-Gelände (gelaende.js)
    detailKarte: () => detailMap,
    in3d: inDie3dWelt,
    detailUmriss: () => {
      const f = selected ? landFeature(selected) : null;
      return f ? ohneDatumsgrenze(f, landMitteLon(f)) : null;
    },
  };

  function flyToWorld() {
    detailAus();
    if (!projection) return;
    letzteAktion = -Infinity;
    animateGlobe([-10, -25, 0], baseScale, 900, startSpin);
  }

  // Mit Maus oder Finger drehen.
  let dragMoved = false;
  // Zoomen (Mausrad + Knöpfe)
  // v8.10.0: Zoom gleitet weich zum Ziel (Mausrad, Sprache, Knöpfe); zwei Finger zoomen direkt.
  let zielScale = null, zoomRaf = 0, amAnschlag = 0, anschlagZeit = 0;
  // v10.5.1: Weiter rein als der Globus kann → in die 3D-Welt (Cesium: echtes Satellitenbild bis auf die Straße).
  function inDie3dWelt() {
    if (!projection || !window.FridayWelt3d) return false;
    const r = projection.rotate(), lat = -r[1], lon = ((-r[0] + 540) % 360) - 180;
    const halbBreitePx = W / 2, km = (halbBreitePx / projection.scale()) * 6371;
    const radius = Math.max(400, Math.min(20000, Math.round(km * 1000 * 0.6)));
    window.FridayWelt3d.open({ lat, lon, radius, name: "", lage: true }); // v14.1.0: echtes 3D als Teil des Lagezentrums
    return true;
  }
  function zoomBy(factor, sofort = false) {
    if (!projection) return;
    const min = baseScale * 0.85, max = baseScale * ZOOM_MAX;
    if (factor > 1 && projection.scale() >= max * 0.995) {
      const jetzt = performance.now();
      amAnschlag = jetzt - anschlagZeit < 1500 ? amAnschlag + 1 : 1; anschlagZeit = jetzt;
      if (amAnschlag >= 3 && inDie3dWelt()) { amAnschlag = 0; return; }
    }
    if (sofort) {
      zielScale = null;
      projection.scale(Math.max(min, Math.min(max, projection.scale() * factor)));
      if (!zoomRaf) zoomRaf = requestAnimationFrame(() => { zoomRaf = 0; redrawGlobe(); });
      return;
    }
    cancelAnimationFrame(viewAnim);
    zielScale = Math.max(min, Math.min(max, (zielScale || projection.scale()) * factor));
    satVorladen(projection.rotate(), zielScale); // v16.1.0: Zoom-Ziel schon vorladen
    if (zoomRaf) return;
    let letzt = performance.now();
    const schritt = (now) => {
      zoomRaf = 0;
      if (zielScale == null) return;
      const dt = Math.min(64, now - letzt); letzt = now;
      const s = projection.scale();
      const neu = s * Math.pow(zielScale / s, Math.min(1, dt / 110));
      projection.scale(Math.abs(neu / zielScale - 1) < 0.003 ? zielScale : neu);
      redrawGlobe();
      if (projection.scale() === zielScale) { zielScale = null; return; }
      zoomRaf = requestAnimationFrame(schritt);
    };
    zoomRaf = requestAnimationFrame(schritt);
  }
  function enableZoom(svg) {
    svg.addEventListener("wheel", (e) => { e.preventDefault(); zoomBy(e.deltaY < 0 ? 1.12 : 0.89); }, { passive: false });
    $("lage-zoom-in")?.addEventListener("click", () => { zoomBy(1.3); });
    $("lage-zoom-out")?.addEventListener("click", () => { zoomBy(0.75); });
    $("lage-zoom-reset")?.addEventListener("click", () => flyToWorld());
  }

  // Schwung nach dem Loslassen: Geschwindigkeit (Grad pro ms) klingt weich ab.
  let schwungRaf = 0;
  const spuren = [];
  function stoppeSchwung() { cancelAnimationFrame(schwungRaf); schwungRaf = 0; }
  function schwung(vx, vy, danachDrehen) {
    stoppeSchwung();
    const max = 0.9; // Grad/ms, sonst fliegt der Globus bei einem schnellen Wisch davon
    vx = Math.max(-max, Math.min(max, vx)); vy = Math.max(-max, Math.min(max, vy));
    if (Math.hypot(vx, vy) < 0.004) { if (danachDrehen) spinning = true; return; }
    let letzt = performance.now();
    const schritt = (now) => {
      const dt = Math.min(48, now - letzt); letzt = now;
      const r = projection.rotate();
      projection.rotate([r[0] + vx * dt, Math.max(-85, Math.min(85, r[1] + vy * dt)), 0]);
      redrawGlobe();
      const f = Math.exp(-dt / 420);
      vx *= f; vy *= f;
      if (Math.hypot(vx, vy) < 0.003) { schwungRaf = 0; if (danachDrehen) spinning = true; return; }
      schwungRaf = requestAnimationFrame(schritt);
    };
    schwungRaf = requestAnimationFrame(schritt);
  }
  function enableDrag(svg) {
    // v15.10.0: Jede Bedienung im Lagezentrum (auch Seitenleiste, Knöpfe, Fenster darin) zählt als „etwas gemacht“.
    const lageEl = $("lage");
    if (lageEl && !lageEl.dataset.ruheWache) {
      lageEl.dataset.ruheWache = "1";
      for (const t of ["pointerdown", "wheel", "keydown"]) lageEl.addEventListener(t, aktion, { capture: true, passive: true });
    }
    let drag = null, ziehRaf = 0;
    const toUser = (e) => { const r = svg.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H }; };
    // v5.2.0: Zwei Finger = zoomen (die Zoom-Knöpfe sind im Vollbild weg).
    const finger = new Map();
    let pinch = 0;
    const abstand = () => { const [a, b] = [...finger.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    svg.addEventListener("pointerdown", (e) => {
      stoppeSchwung();
      spuren.length = 0;
      finger.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (finger.size === 2) { pinch = abstand(); drag = null; spinning = false; return; }
      drag = { ...toUser(e), r: projection.rotate(), moved: false }; spinning = false;
    });
    svg.addEventListener("pointermove", (e) => {
      if (finger.has(e.pointerId)) finger.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (finger.size === 2 && pinch) {
        const d = abstand();
        if (d > 0 && Math.abs(d / pinch - 1) > 0.02) { zoomBy(d / pinch, true); pinch = d; }
        return;
      }
      if (!drag) return;
      const p = toUser(e);
      if (Math.hypot(p.x - drag.x, p.y - drag.y) > 4) drag.moved = true; // erst ab echter Bewegung drehen
      if (!drag.moved) return;
      const k = 0.3 * (baseScale / projection.scale());
      projection.rotate([drag.r[0] + (p.x - drag.x) * k, Math.max(-85, Math.min(85, drag.r[1] - (p.y - drag.y) * k)), 0]);
      const jetzt = performance.now(), rr = projection.rotate();
      spuren.push([jetzt, rr[0], rr[1]]);
      while (spuren.length > 2 && jetzt - spuren[0][0] > 90) spuren.shift();
      // Höchstens einmal pro Bild neu zeichnen (Maus/Trackpad melden oft 120+ Bewegungen pro Sekunde).
      if (!ziehRaf) ziehRaf = requestAnimationFrame(() => { ziehRaf = 0; redrawGlobe(); });
    });
    const end = () => {
      dragMoved = Boolean(drag && drag.moved);
      if (dragMoved) setTimeout(() => { dragMoved = false; }, 0); // Klick nach echtem Ziehen unterdrücken
      const weiterDrehen = drag && !selected && !document.querySelector(".lage-region-tab.active");
      // v8.10.0: Loslassen mit Schwung – der Globus läuft sanft aus, statt hart stehenzubleiben.
      if (dragMoved && spuren.length >= 2 && performance.now() - spuren.at(-1)[0] < 60) {
        const [t0, a0, b0] = spuren[0], [t1, a1, b1] = spuren.at(-1);
        const dt = Math.max(8, t1 - t0);
        schwung((a1 - a0) / dt, (b1 - b0) / dt, weiterDrehen);
      } else if (weiterDrehen) spinning = true;
      spuren.length = 0;
      drag = null;
    };
    const los = (e) => { finger.delete(e.pointerId); if (finger.size < 2) pinch = 0; end(); };
    svg.addEventListener("pointerup", los);
    svg.addEventListener("pointercancel", los);
    svg.addEventListener("pointerleave", los);
  }

  // ---------- Daten laden ----------
  async function load(force) {
    $("lage").classList.add("scanning");
    try {
      const res = await api("/api/lage" + (force ? "?t=" + Date.now() : ""));
      if (!res.ok) throw new Error((await res.json()).error || "Fehler");
      const data = await res.json();
      countries = data.laender;
      maxCount = Math.max(1, ...countries.map((c) => c.meldungen));
      await mapReady;
      render();
      fillDatalist();
      updateStand(data);
      // Solange der Scanner die Welt durchläuft, alle paar Sekunden nachladen,
      // danach laufend im Hintergrund frisch halten (immer aktuell).
      clearTimeout(pollTimer);
      if (data.scannt || data.geladen < data.gesamt) {
        pollTimer = setTimeout(() => load(false), 3000);
      } else {
        $("lage").classList.remove("scanning");
        pollTimer = setTimeout(() => load(false), 90 * 1000);
      }
    } catch (err) {
      $("lage-stand").textContent = `Lage nicht verfügbar: ${err.message}`;
      $("lage").classList.remove("scanning");
    }
  }

  function updateStand(data) {
    if (data.scannt || data.geladen < data.gesamt) {
      $("lage-stand").textContent = `Scanne Welt... ${data.geladen}/${data.gesamt} Länder`;
    } else {
      const time = data.stand ? new Date(data.stand).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }) : "jetzt";
      $("lage-stand").textContent = `● Live · ${data.gesamt} Länder · Stand ${time}`;
    }
  }

  async function loadQuakes() {
    try {
      quakes = await (await api("/api/lage-beben")).json();
      await mapReady;
      renderQuakes();
    } catch { /* Erdbeben optional */ }
  }

  let datalistDone = false;
  function fillDatalist() {
    if (datalistDone) return;
    const dl = $("lage-countries");
    if (!dl) return;
    dl.replaceChildren(...[...countries].sort((a, b) => a.name.localeCompare(b.name, "de")).map((c) => {
      const o = document.createElement("option"); o.value = c.name; return o;
    }));
    datalistDone = true;
  }

  const ratingClass = (c) => c.bewertung || (c.meldungen ? "aktiv" : "offen");

  function heat(c) {
    // 0..1 Aktivität, für die Einfärbung der Länder ohne Einschätzung.
    return c.meldungen ? Math.min(1, 0.2 + Math.log1p(c.meldungen) / Math.log1p(maxCount) * 0.8) : 0;
  }

  function render() {
    // Länderflächen einfärben: nach Einschätzung, sonst nach Aktivität (Hitze).
    document.querySelectorAll("#lage-map .land").forEach((p) => {
      const c = countries.find((x) => x.id === p.getAttribute("data-id"));
      const plus = [...p.classList].filter((k) => k.startsWith("gp-")).map((k) => ` ${k}`).join(""); // v8.10.0 Vergleich-Markierung behalten
      if (!c) { p.setAttribute("class", `land${plus}`); p.style.fillOpacity = ""; return; }
      const cls = `land watched ${c.bewertung || "aktiv"}${selected === c.id ? " selected" : ""}${plus}`;
      p.setAttribute("class", cls);
      if (!c.bewertung) p.style.fillOpacity = heat(c).toFixed(2);
      else p.style.fillOpacity = "";
    });

    // Marker nur für die aktivsten Länder, damit die Karte nicht zukleistert.
    const markers = $("lage-markers");
    markers.replaceChildren();
    const hot = [...countries].filter((c) => c.meldungen > 0).sort((a, b) => b.meldungen - a.meldungen).slice(0, 25);
    for (const c of hot) {
      const pos = project?.(c.lon, c.lat);
      if (!pos) continue;
      const r = 3 + (c.meldungen / maxCount) * 8;
      const g = el("g", { class: `marker ${ratingClass(c)}${selected === c.id ? " selected" : ""}`, transform: `translate(${pos[0].toFixed(1)},${pos[1].toFixed(1)})`, tabindex: "0", role: "button", "aria-label": `${c.name}, ${countLabel(c)} Meldungen` });
      g.dataset.lon = c.lon; g.dataset.lat = c.lat; g.dataset.id = c.id; g.dataset.r = r.toFixed(1);
      if (!visible(c.lon, c.lat)) g.style.display = "none";
      g.append(el("circle", { r: (r * 2.2).toFixed(1), class: "pulse" }), el("circle", { r: r.toFixed(1), class: "core" }));
      const title = el("title");
      title.textContent = `${c.name}: ${countLabel(c)} Meldungen`;
      g.append(title);
      g.addEventListener("click", () => select(c.id));
      g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(c.id); } });
      markers.append(g);
    }

    buildLabels();
    const meldungen = new Map(countries.map((c) => [String(c.id), c.meldungen || 0]));
    for (const t of $("lage-labels")?.children || []) t.dataset.meldungen = meldungen.get(String(t.dataset.id)) || 0;
    renderList();
    renderTicker(hot);
  }

  const countLabel = (c) => (c.meldungen >= 100 ? "100+" : String(c.meldungen));

  function renderList() {
    const list = $("lage-list");
    if (!list) return;
    list.replaceChildren();
    for (const c of [...countries].sort((a, b) => b.meldungen - a.meldungen || a.name.localeCompare(b.name, "de")).slice(0, 60)) {
      const li = document.createElement("li");
      li.innerHTML = `<button class="lage-row ${selected === c.id ? "active" : ""}"><i class="dot ${ratingClass(c)}"></i><span>${escapeHtml(c.name)}</span><b>${countLabel(c)}</b></button>`;
      li.firstElementChild.addEventListener("click", () => select(c.id));
      list.append(li);
    }
  }

  function renderTicker(hot) {
    const t = $("lage-ticker");
    if (!t) return;
    const lines = hot.filter((c) => c.top).slice(0, 12).map((c) => `<span class="tick"><b>${escapeHtml(c.name)}</b> ${escapeHtml(c.top)}</span>`);
    t.innerHTML = lines.length ? `<div class="tick-track">${lines.join('<span class="tick-sep">◆</span>')}${lines.join('<span class="tick-sep">◆</span>')}</div>` : "";
  }

  function renderQuakes() {
    const g = $("lage-quakes");
    if (!g) return;
    g.replaceChildren();
    if (!$("lage-quakes-on")?.checked) return;
    for (const q of quakes) {
      const pos = project?.(q.lon, q.lat);
      if (!pos) continue;
      const r = Math.max(2, (q.staerke || 0) * 1.3);
      const node = el("circle", { cx: pos[0].toFixed(1), cy: pos[1].toFixed(1), r: r.toFixed(1), class: "quake" });
      node.dataset.lon = q.lon; node.dataset.lat = q.lat;
      node.dataset.titel = `Erdbeben M${q.staerke} · ${q.ort}`; node.dataset.mag = q.staerke;
      if (!visible(q.lon, q.lat)) node.style.display = "none";
      const title = el("title");
      title.textContent = node.dataset.titel;
      node.append(title);
      g.append(node);
    }
  }

  // ---------- Tag/Nacht-Grenze (Terminator) ----------
  function subsolar() {
    const now = new Date();
    const start = Date.UTC(now.getUTCFullYear(), 0, 0);
    const day = (now.getTime() - start) / 86400000;
    const decl = 23.44 * Math.sin((2 * Math.PI * (day - 81)) / 365.25); // Sonnen-Deklination grob
    const utcH = now.getUTCHours() + now.getUTCMinutes() / 60 + now.getUTCSeconds() / 3600;
    const lon = -15 * (utcH - 12);
    return [lon, decl];
  }
  function drawNight() {
    const g = $("lage-night");
    if (!g || !d3geo || !geoPath) return;
    // v8.10.0: Mit Satellitenbild malt drawSat die Nachtseite (mit Stadtlichtern) – hier nur noch der Schatten fürs Kartenbild.
    if (!nachtAn() || satAn()) { g.replaceChildren(); return; }
    const [slon, slat] = subsolar();
    const circle = d3geo.geoCircle().center([slon + 180, -slat]).radius(90)();
    let p = g.firstElementChild;
    if (!p) { p = el("path", { class: "lage-night" }); g.append(p); }
    p.setAttribute("d", geoPath(circle) || "");
  }

  // ---------- Naturereignisse (NASA EONET): Feuer, Vulkane, Unwetter, Fluten ----------
  let events = { feuer: [], vulkane: [], stuerme: [], fluten: [] };
  async function loadEvents() {
    try {
      events = await (await api("/api/lage-ereignisse")).json();
      await mapReady;
      renderEvents();
    } catch { /* Ereignisse optional */ }
  }
  function renderEventGroup(gid, cls, list, toggleId) {
    const g = $(gid);
    if (!g) return;
    g.replaceChildren();
    if (!$(toggleId)?.checked) return 0;
    let n = 0;
    for (const ev of list || []) {
      if (zuAlt(ev.zeit)) continue;
      const pos = project?.(ev.lon, ev.lat);
      if (!pos) continue;
      const node = el("circle", { cx: pos[0].toFixed(1), cy: pos[1].toFixed(1), r: cls === "fire" ? 2.6 : 3.6, class: cls });
      node.dataset.lon = ev.lon; node.dataset.lat = ev.lat;
      node.dataset.titel = ev.titel || ""; node.dataset.link = ev.link || ""; node.dataset.zeit = ev.zeit || "";
      if (!visible(ev.lon, ev.lat)) node.style.display = "none";
      const t = el("title"); t.textContent = ev.titel || ""; node.append(t);
      g.append(node); n++;
    }
    return n;
  }
  // Nur Aktuelles: alles, dessen letzte Meldung älter als 48 Stunden ist, bleibt weg (v1.117.0).
  const zuAlt = (iso) => { const t = Date.parse(iso || ""); return !Number.isFinite(t) || Date.now() - t > 48 * 3600 * 1000; };
  const frische = (l) => (l || []).filter((e) => !zuAlt(e.zeit));
  const setCount = (id, n) => { const e = $(id); if (e) e.textContent = n ? ` (${n})` : ""; };
  function renderEvents() {
    renderEventGroup("lage-fires", "fire", events.feuer, "lage-fires-on");
    renderEventGroup("lage-volcanoes", "volcano", events.vulkane, "lage-volc-on");
    renderEventGroup("lage-storms", "storm", [...(events.stuerme || []), ...(events.fluten || [])], "lage-storms-on");
    renderEventGroup("lage-weitere", "eevent", [...(events.erdrutsch || []), ...(events.staub || []), ...(events.duerre || []), ...(events.eis || [])], "lage-weitere-on");
    setCount("cnt-fires", frische(events.feuer).length);
    setCount("cnt-volc", frische(events.vulkane).length);
    setCount("cnt-storms", frische(events.stuerme).length + frische(events.fluten).length);
    setCount("cnt-weitere", frische(events.erdrutsch).length + frische(events.staub).length + frische(events.duerre).length + frische(events.eis).length);
  }

  // ---------- Infrastruktur: große Flughäfen + Kraftwerke ----------
  let infra = { flughaefen: null, kraftwerke: null };
  async function loadInfra(typ, gid, cls, toggleId) {
    if (!$(toggleId)?.checked) { $(gid)?.replaceChildren(); return; }
    try {
      if (!infra[typ]) infra[typ] = await (await api("/api/lage-infra?typ=" + typ)).json();
      await mapReady;
      renderInfra(typ, gid, cls, toggleId);
    } catch { /* optional */ }
  }
  function renderInfra(typ, gid, cls, toggleId) {
    const g = $(gid);
    if (!g) return;
    g.replaceChildren();
    if (!$(toggleId)?.checked || !infra[typ]) return;
    for (const o of infra[typ]) {
      const pos = project?.(o.lon, o.lat);
      if (!pos) continue;
      const node = el("circle", { cx: pos[0].toFixed(1), cy: pos[1].toFixed(1), r: 1.7, class: cls });
      node.dataset.lon = o.lon; node.dataset.lat = o.lat;
      node.dataset.titel = typ === "flughaefen" ? `✈ ${o.n}${o.iata ? " (" + o.iata + ")" : ""}`
        : typ === "staedte" ? `🏙️ ${o.n} · ${Number(o.pop).toLocaleString("de-DE")} Einw.`
        : `⚡ ${o.n} · ${o.mw} MW · ${o.f}`;
      if (!visible(o.lon, o.lat)) node.style.display = "none";
      const t = el("title"); t.textContent = node.dataset.titel; node.append(t);
      g.append(node);
    }
  }

  // ---------- Satelliten ----------
  // Seit v1.113.0 zeichnet satelliten.js ALLE öffentlich gelisteten Satelliten auf einer eigenen Leinwand.
  let satTimer = null;
  function loadSats() { /* siehe satelliten.js */ }
  function placeSats() { /* siehe satelliten.js */ }


  // ---------- Brennpunkte: Reiter, rote Routen, Krisenpunkte ----------
  async function loadBrennpunkte() {
    if (brennReady) return;
    try {
      const b = await (await api("/api/lage-brennpunkte")).json();
      regions = b.regionen || [];
      await mapReady;
      // Reiter oben
      const bar = $("lage-regions");
      if (bar) {
        bar.replaceChildren(...regions.map((r) => {
          const btn = document.createElement("button");
          btn.className = "lage-region-tab"; btn.textContent = r.name; btn.dataset.id = r.id;
          btn.addEventListener("click", () => selectRegion(r.id));
          return btn;
        }));
      }
      // Rote Routen auf dem Globus
      const rg = $("lage-routes");
      routeGeo = [];
      if (rg && projection) {
        rg.replaceChildren();
        (b.routen || []).forEach((r, i) => {
          routeGeo.push({ type: "LineString", coordinates: r.punkte });
          rg.append(el("path", { class: `route route-${r.art || "gefahr"}`, "data-i": i, d: geoPath(routeGeo[i]) || "" }));
        });
      }
      // Krisenpunkte (pulsierend, rot)
      const hg = $("lage-hotspots");
      if (hg && projection) {
        hg.replaceChildren();
        for (const h of b.hotspots || []) {
          const pos = projection([h.lon, h.lat]);
          const g2 = el("g", { class: "hotspot", transform: `translate(${pos[0].toFixed(1)},${pos[1].toFixed(1)})` });
          g2.dataset.lon = h.lon; g2.dataset.lat = h.lat;
          if (!visible(h.lon, h.lat)) g2.style.display = "none";
          g2.append(el("circle", { r: 14, class: "pulse" }), el("circle", { r: 4, class: "core" }));
          const t = el("title"); t.textContent = `Brennpunkt: ${h.name}`; g2.append(t);
          hg.append(g2);
        }
      }
      brennReady = true;
      redrawGlobe();
    } catch { /* Brennpunkte optional */ }
  }

  async function selectRegion(id) {
    const r = regions.find((x) => x.id === id);
    if (!r) return;
    document.querySelectorAll(".lage-region-tab").forEach((b) => b.classList.toggle("active", b.dataset.id === id));
    selected = null;
    document.querySelectorAll("#lage-map .land.selected, #lage-markers .selected").forEach((n) => n.classList.remove("selected"));
    if (id === "welt") { showSide(false); $("lage-land").textContent = "Land wählen"; $("lage-detail").innerHTML = "Tippe auf der Karte, in der Liste oder oben auf einen Brennpunkt."; $("lage-world").classList.add("hidden"); flyToWorld(); return; }
    $("lage-world").classList.remove("hidden");
    await mapReady;
    animateGlobe([-r.lon, -r.lat, 0], baseScale * (r.zoom || 3), 1000);
    showSide(true);
    loadShipsFor({ region: id });
    loadPlanesFor({ region: id });
    $("lage-land").textContent = r.name;
    const box = $("lage-detail"); box.className = "";
    box.innerHTML = `<p class="muted">Lade Lage in ${escapeHtml(r.name)}...</p>`;
    try {
      const data = await (await api(`/api/lage-region/${id}`)).json();
      const news = (data.meldungen || []).slice(0, 14);
      box.innerHTML = `${lzSection("Live-Bild", "🛰", satBlock(r.lon, r.lat, r.name))}${lzSection(`Meldungen <b class="lz-count">${news.length}</b>`, "≡", newsHtml(news))}`;
      box.querySelector(".lage-satview")?.addEventListener("click", () => openSat(r.lon, r.lat, 6, r.name));
    } catch (err) {
      box.innerHTML = `<p class="error">${escapeHtml(err.message)}</p>`;
    }
  }

  // ---------- Satellitenansicht (Esri, öffentlich, kein Schlüssel) ----------
  let leafletReady = null, satMap = null;
  async function ladeLeaflet() {
    if (!document.getElementById("leaflet-css")) {
      const l = document.createElement("link"); l.id = "leaflet-css"; l.rel = "stylesheet";
      l.href = "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css"; document.head.append(l);
    }
    if (!window.L) await import("https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet-src.esm.js").then((m) => { window.L = m; });
  }
  async function openSat(lon, lat, zoom, title) {
    $("sat-title").textContent = `Satellit: ${title}`;
    $("sat").classList.remove("hidden");
    leafletReady ??= ladeLeaflet();
    try {
      await leafletReady;
      const L = window.L;
      if (!satMap) {
        satMap = L.map("sat-map", { attributionControl: false, zoomControl: true });
        L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 18 }).addTo(satMap);
        L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}", { maxZoom: 18, opacity: 0.7 }).addTo(satMap);
      }
      satMap.setView([lat, lon], zoom);
      setTimeout(() => satMap.invalidateSize(), 60);
      addSatShips(lon, lat);
    } catch {
      $("sat-map").innerHTML = '<p class="error" style="padding:16px">Satellitenkarte konnte nicht geladen werden.</p>';
    }
  }
  $("sat-x").addEventListener("click", () => $("sat").classList.add("hidden"));

  // Satellitenbild direkt im Panel (automatisch), klick öffnet die große Karte.
  function satBlock(lon, lat, name) {
    const dLon = 9, dLat = 6;
    const bbox = `${(lon - dLon).toFixed(2)},${(lat - dLat).toFixed(2)},${(lon + dLon).toFixed(2)},${(lat + dLat).toFixed(2)}`;
    const url = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=${bbox}&bboxSR=4326&imageSR=4326&size=560,300&format=jpg&f=image`;
    return `<div class="lage-satview" title="Satellitenkarte öffnen">
      <img loading="lazy" src="${encodeURI(url)}" alt="Satellit ${escapeHtml(name)}" onerror="this.closest('.lage-satview').remove()">
      <span class="sat-label">🛰 Satellit · tippen für groß</span>
    </div>`;
  }

  // Schiffe auf der Satellitenkarte (mit Detail-Popup).
  let satShipLayer = null;
  async function addSatShips(lon, lat) {
    const L = window.L;
    if (!L || !satMap) return;
    if (satShipLayer) { satMap.removeLayer(satShipLayer); satShipLayer = null; }
    try {
      const data = await (await api(`/api/lage-schiffe?near=${encodeURIComponent(lon + "," + lat)}`)).json();
      if (!data.aktiv || !data.schiffe?.length) return;
      satShipLayer = L.layerGroup().addTo(satMap);
      for (const s of data.schiffe) {
        if (s.lat == null) continue;
        const m = L.circleMarker([s.lat, s.lon], { radius: 5, color: "#ff8a1e", weight: 1, fillColor: "#ff8a1e", fillOpacity: 0.8 });
        m.bindPopup(`<b>🚢 ${escapeHtml(s.name)}</b><br>${escapeHtml(s.typ)}${s.tempo_kn != null ? " · " + s.tempo_kn + " kn" : ""}${s.kurs != null ? " · Kurs " + s.kurs + "°" : ""}${s.laenge_m ? "<br>Länge " + s.laenge_m + " m" : ""}${s.ziel ? "<br>Ziel: " + escapeHtml(s.ziel) : ""}`);
        satShipLayer.addLayer(m);
      }
    } catch { /* Schiffe optional */ }
  }

  // ---------- Schiffe (AIS, braucht Gratis-Schlüssel) ----------
  let shipAktiv = true;
  async function loadShipsFor(params) {
    // Seit v1.114.0 zeigt schiffe.js ALLE Schiffe weltweit auf der Globus-Leinwand.
    if (window.FridaySchiffe) return;
    const g = $("lage-ships");
    if (g) g.replaceChildren();
    if (!$("lage-ships-on")?.checked) return;
    const q = params.region ? `region=${params.region}` : `near=${encodeURIComponent(params.near)}`;
    try {
      const data = await (await api(`/api/lage-schiffe?${q}`)).json();
      shipAktiv = data.aktiv;
      if (!data.aktiv || !Array.isArray(data.schiffe)) return;
      renderShips(data.schiffe);
    } catch { /* Schiffe optional */ }
  }

  function renderShips(list) {
    const g = $("lage-ships");
    if (!g || !projection) return;
    g.replaceChildren();
    for (const s of list.slice(0, 60)) {
      if (s.lat == null) continue;
      const node = el("g", { class: "ship", role: "button", tabindex: "0" });
      node.dataset.lon = s.lon; node.dataset.lat = s.lat; node.dataset.cog = s.kurs || 0;
      if (!visible(s.lon, s.lat)) node.style.display = "none";
      else { const p = projection([s.lon, s.lat]); node.setAttribute("transform", `translate(${p[0].toFixed(1)},${p[1].toFixed(1)}) rotate(${s.kurs || 0})`); }
      node.append(el("path", { d: "M0,-5 L3.2,5 L-3.2,5 Z", class: "ship-tri" }));
      const t = el("title"); t.textContent = `${s.name} · ${s.typ}${s.tempo_kn != null ? " · " + s.tempo_kn + " kn" : ""}`; node.append(t);
      node.addEventListener("click", () => showShipCard(s));
      node.addEventListener("keydown", (e) => { if (e.key === "Enter") showShipCard(s); });
      g.append(node);
    }
  }

  function showShipCard(s) {
    let card = $("lage-shipcard");
    if (!card) {
      card = document.createElement("div"); card.id = "lage-shipcard"; card.className = "lage-shipcard";
      $("lage").append(card);
    }
    card.innerHTML = `<button class="ship-x" aria-label="Schließen">✕</button>
      <h3>🚢 ${escapeHtml(s.name)}</h3>
      <div class="ship-rows">
        <span>Typ</span><b>${escapeHtml(s.typ)}</b>
        ${s.tempo_kn != null ? `<span>Tempo</span><b>${s.tempo_kn} kn</b>` : ""}
        ${s.kurs != null ? `<span>Kurs</span><b>${s.kurs}°</b>` : ""}
        ${s.laenge_m ? `<span>Länge</span><b>${s.laenge_m} m</b>` : ""}
        ${s.ziel ? `<span>Ziel</span><b>${escapeHtml(s.ziel)}</b>` : ""}
      </div>`;
    card.querySelector(".ship-x").addEventListener("click", () => card.remove());
    card.classList.remove("hidden");
  }

  // ---------- Flugzeuge (adsb.lol) ----------
  let planeParams = null;
  async function loadPlanesFor(params) {
    planeParams = params;
    // Seit v1.115.0 zeigt flugzeuge.js ALLE Flugzeuge weltweit auf der Globus-Leinwand.
    if (window.FridayFlugzeuge) return;
    const g = $("lage-planes");
    if (g) g.replaceChildren();
    if (!$("lage-planes-on")?.checked) return;
    const q = params.region ? `region=${params.region}` : `near=${encodeURIComponent(params.near)}`;
    try {
      const data = await (await api(`/api/lage-flug?${q}`)).json();
      if (Array.isArray(data.flugzeuge)) renderPlanes(data.flugzeuge);
    } catch { /* optional */ }
  }
  function renderPlanes(list) {
    const g = $("lage-planes");
    if (!g || !projection) return;
    g.replaceChildren();
    for (const f of list.slice(0, 80)) {
      if (f.lat == null) continue;
      const node = el("g", { class: "plane", role: "button", tabindex: "0" });
      node.dataset.lon = f.lon; node.dataset.lat = f.lat; node.dataset.cog = f.kurs || 0;
      if (!visible(f.lon, f.lat)) node.style.display = "none";
      else { const p = projection([f.lon, f.lat]); node.setAttribute("transform", `translate(${p[0].toFixed(1)},${p[1].toFixed(1)}) rotate(${f.kurs || 0})`); }
      node.append(el("path", { d: "M0,-5 L1.5,-1 L5,1.5 L1.5,2 L1,4.5 L2.5,5.5 L0,5 L-2.5,5.5 L-1,4.5 L-1.5,2 L-5,1.5 L-1.5,-1 Z", class: "plane-glyph" }));
      const t = el("title"); t.textContent = `${f.flug} · ${f.typ}${f.hoehe_ft ? " · " + f.hoehe_ft + " ft" : ""}`; node.append(t);
      node.addEventListener("click", () => showPlaneCard(f));
      g.append(node);
    }
  }
  function showPlaneCard(f) {
    let card = $("lage-shipcard");
    if (!card) { card = document.createElement("div"); card.id = "lage-shipcard"; card.className = "lage-shipcard"; $("lage").append(card); }
    card.innerHTML = `<button class="ship-x" aria-label="Schließen">✕</button>
      <h3>✈ ${escapeHtml(f.flug)}</h3>
      <div class="ship-rows">
        ${f.typ ? `<span>Typ</span><b>${escapeHtml(f.typ)}</b>` : ""}
        ${f.hoehe_ft != null ? `<span>Höhe</span><b>${Number(f.hoehe_ft).toLocaleString("de-DE")} ft</b>` : ""}
        ${f.tempo_kn != null ? `<span>Tempo</span><b>${f.tempo_kn} kn</b>` : ""}
        ${f.kurs != null ? `<span>Kurs</span><b>${f.kurs}°</b>` : ""}
      </div>`;
    card.querySelector(".ship-x").addEventListener("click", () => card.remove());
  }

  document.addEventListener("change", (e) => {
    if (e.target?.id === "lage-ships-on") {
      if (!e.target.checked) { $("lage-ships")?.replaceChildren(); $("lage-shipcard")?.remove(); }
      else if (selected) loadShipsFor({ near: (() => { const c = countries.find((x) => x.id === selected); return c ? `${c.lon},${c.lat}` : ""; })() });
    }
    if (e.target?.id === "lage-planes-on") {
      if (!e.target.checked) $("lage-planes")?.replaceChildren();
      else if (planeParams && !window.FridayFlugzeuge) loadPlanesFor(planeParams);
    }
    if (["lage-fires-on", "lage-volc-on", "lage-storms-on", "lage-weitere-on"].includes(e.target?.id)) renderEvents();
    if (e.target?.id === "lage-night-on") { try { localStorage.setItem("friday_globus_nacht", e.target.checked ? "1" : "0"); } catch { /* egal */ } satZustand = ""; redrawGlobe(); }
    if (e.target?.id === "lage-city-on") loadInfra("staedte", "lage-cities", "city", "lage-city-on");
    if (e.target?.id === "lage-air-on") loadInfra("flughaefen", "lage-airports", "airport", "lage-air-on");
    if (e.target?.id === "lage-kw-on") loadInfra("kraftwerke", "lage-powerplants", "plant", "lage-kw-on");
  });

  // Info-Karte beim Antippen eines Markers: Was, Wo (Ort + Koordinaten), Live-Daten
  const MARKER_KINDS = [
    ["sat", "🛰️ Satellit"], ["fire", "🔥 Feuer / Brand"], ["volcano", "🌋 Vulkan"],
    ["storm", "🌪️ Unwetter"], ["eevent", "🌊 Naturereignis"], ["quake", "💥 Erdbeben"],
    ["city", "🏙️ Stadt"], ["airport", "✈️ Flughafen"], ["plant", "⚡ Kraftwerk"],
  ];
  const kindOf = (node) => MARKER_KINDS.find(([c]) => node.classList.contains(c)) || ["", "Objekt"];
  const fmtCoord = (lat, lon) => `${Math.abs(lat).toFixed(2)}° ${lat >= 0 ? "N" : "S"}, ${Math.abs(lon).toFixed(2)}° ${lon >= 0 ? "O" : "W"}`;
  function nearestCountry(lon, lat) {
    let best = null, bd = Infinity;
    for (const c of countries) { const d = (c.lat - lat) ** 2 + (c.lon - lon) ** 2; if (d < bd) { bd = d; best = c; } }
    return best ? best.name : "";
  }
  async function reverseGeo(lat, lon) {
    try {
      const r = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=de`);
      const d = await r.json();
      const parts = [d.city || d.locality, d.principalSubdivision, d.countryName].filter(Boolean);
      return [...new Set(parts)].join(", ");
    } catch { return ""; }
  }
  let markerCardTimer = null;
  $("lage-map")?.addEventListener("click", (e) => {
    if (dragMoved) return;
    const n = e.target.closest(".sat, .fire, .volcano, .storm, .eevent, .quake, .city, .airport, .plant");
    if (n) showMarkerCard(n);
  });
  function fillLive(card, node) {
    const lat = +node.dataset.lat, lon = +node.dataset.lon;
    const live = card.querySelector(".mc-live");
    if (!live) return;
    let html = `<span>Koordinaten</span><b>${fmtCoord(lat, lon)}</b>`;
    if (node.classList.contains("sat")) {
      if (node.dataset.alt) html += `<span>Höhe</span><b>${Number(node.dataset.alt).toLocaleString("de-DE")} km</b>`;
      if (node.dataset.spd) html += `<span>Tempo</span><b>${Number(node.dataset.spd).toLocaleString("de-DE")} km/h</b>`;
    }
    if (node.dataset.mag) html += `<span>Stärke</span><b>M ${node.dataset.mag}</b>`;
    if (node.dataset.zeit) { const d = new Date(node.dataset.zeit); if (!isNaN(d)) html += `<span>Stand</span><b>${d.toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</b>`; }
    live.innerHTML = html;
  }
  function showMarkerCard(node) {
    clearInterval(markerCardTimer); markerCardTimer = null;
    $("lage-markercard")?.remove();
    const [, label] = kindOf(node);
    const titel = node.dataset.titel || node.querySelector("title")?.textContent || label;
    const link = node.dataset.link || "";
    const lat = +node.dataset.lat, lon = +node.dataset.lon;
    const isSat = node.classList.contains("sat");
    const card = document.createElement("div");
    card.id = "lage-markercard"; card.className = "lage-shipcard";
    card.innerHTML = `<button class="ship-x" title="Schließen">✕</button>
      <div class="mc-type">${label}${isSat ? ' · <span class="mc-dot">● live</span>' : ""}</div>
      <div class="mc-title">${escapeHtml(titel)}</div>
      <div class="mc-rows"><span>Ort</span><b class="mc-ort">${escapeHtml(nearestCountry(lon, lat) || "wird ermittelt…")}</b></div>
      <div class="mc-rows mc-live"></div>
      ${link ? `<a class="chip" href="${encodeURI(link)}" target="_blank" rel="noopener">Mehr dazu</a>` : ""}`;
    $("lage")?.append(card);
    fillLive(card, node);
    card.querySelector(".ship-x").addEventListener("click", () => { clearInterval(markerCardTimer); markerCardTimer = null; card.remove(); });
    // Genauen Ort (Stadt/Land) live nachladen
    reverseGeo(lat, lon).then((ort) => { const b = card.querySelector(".mc-ort"); if (b && ort) b.textContent = ort; });
    // Satelliten: Position/Höhe/Tempo laufend aktualisieren
    if (isSat) markerCardTimer = setInterval(() => { if (!document.body.contains(card)) { clearInterval(markerCardTimer); return; } fillLive(card, node); }, 2000);
  }

  // ---------- Ein Land ----------
  // ---------- Bausteine für das Länder-Panel ----------
  function lzSection(title, icon, body, cls = "") {
    return `<section class="lz-sec ${cls}"><h3 class="lz-h"><i>${icon}</i>${title}</h3>${body}</section>`;
  }

  // Meldungen als Karten: erste groß (Top-Meldung), Quelle als Etikett, Zeit relativ.
  function newsHtml(list) {
    if (!list.length) return `<p class="muted lz-empty">Keine Meldungen in den letzten 24 Stunden.</p>`;
    return `<ol class="lz-news">${list.map((n, i) => {
      const d = new Date(n.date);
      const when = Number.isNaN(d.getTime()) ? "" : relTime(d);
      const title = escapeHtml(n.title);
      const inner = `<span class="lz-n-meta"><span class="lz-src">${escapeHtml(n.source || "Quelle")}</span>${n.bewertung ? `<span class="lz-vt s${Number(n.bewertung.stufe) || 3}" title="Quellen-Art: ${escapeHtml(n.bewertung.name || "")}${n.quellen > 1 ? ` · von ${n.quellen} Quellen gemeldet` : ""}">${escapeHtml(n.bewertung.name || "")}${n.quellen > 1 ? ` · ✓ ${n.quellen} Quellen` : ""}</span>` : ""}${n.thema ? `<span class="lz-thema">${escapeHtml(n.thema)}</span>` : ""}${when ? `<time>${escapeHtml(when)}</time>` : ""}</span><span class="lz-n-title">${title}</span>`;
      const tag = n.link ? `a href="${escapeHtml(n.link)}" target="_blank" rel="noopener noreferrer"` : "div";
      return `<li class="lz-n${i === 0 ? " top" : ""}${n.bezug === false ? " fremd" : ""}"${n.bezug === false ? ' title="Meldung nennt das Land nicht ausdrücklich (vielleicht ein Nachbarland)"' : ""}><${tag} class="lz-n-link">${i === 0 ? '<span class="lz-n-img"></span><span class="lz-top-tag">Top-Meldung</span>' : ""}${inner}</${tag.split(" ")[0]}></li>`;
    }).join("")}</ol>`;
  }

  // Großansicht für Bilder (mit Blättern und Link zur Quelle).
  let lbList = [], lbIdx = 0;
  const lightbox = document.createElement("div");
  lightbox.className = "lz-lightbox hidden";
  lightbox.innerHTML = `<button class="lz-lb-x" aria-label="Schließen">✕</button>
    <button class="lz-lb-nav prev" aria-label="Zurück">‹</button>
    <figure><img alt=""><figcaption><span class="lz-lb-title"></span><a class="lz-lb-src" target="_blank" rel="noopener noreferrer">Quelle öffnen ↗</a></figcaption></figure>
    <button class="lz-lb-nav next" aria-label="Weiter">›</button>`;
  document.body.append(lightbox);
  function showLightbox(i) {
    if (!lbList.length) return;
    lbIdx = (i + lbList.length) % lbList.length;
    const f = lbList[lbIdx];
    lightbox.querySelector("img").src = f.bild;
    lightbox.querySelector("img").alt = f.titel || "";
    lightbox.querySelector(".lz-lb-title").textContent = [f.titel, f.quelle].filter(Boolean).join(" · ");
    lightbox.querySelector(".lz-lb-src").href = f.seite || f.bild;
    lightbox.classList.remove("hidden");
  }
  lightbox.addEventListener("click", (e) => {
    if (e.target.closest(".prev")) showLightbox(lbIdx - 1);
    else if (e.target.closest(".next")) showLightbox(lbIdx + 1);
    else if (e.target === lightbox || e.target.closest(".lz-lb-x")) lightbox.classList.add("hidden");
  });
  document.addEventListener("keydown", (e) => {
    if (lightbox.classList.contains("hidden")) return;
    if (e.key === "Escape") lightbox.classList.add("hidden");
    if (e.key === "ArrowLeft") showLightbox(lbIdx - 1);
    if (e.key === "ArrowRight") showLightbox(lbIdx + 1);
  });

  const ytEmbed = (vid, muted) => `https://www.youtube-nocookie.com/embed/${encodeURIComponent(vid)}?autoplay=1&mute=${muted ? 1 : 0}&playsinline=1&rel=0&modestbranding=1`;

  // ---------- Welt-Alarm: die größten aktuellen Katastrophen als Lage-Briefing ----------
  let alarmRun = 0, alarmEv = null;
  const pauseMs = (ms) => new Promise((r) => setTimeout(r, ms));
  const nf = (v, d = 0) => Number(v).toLocaleString("de-DE", { maximumFractionDigits: d });
  const people = (n) => (n >= 1e6 ? `${nf(n / 1e6, 1)} Millionen` : nf(n));
  const prettyName = (n) => String(n || "").replace(/-\d+$/, "").toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());

  function placeAlarm() {
    const g = $("lage-alarm");
    if (!g || !projection) return;
    if (!alarmEv) { g.replaceChildren(); return; }
    let track = g.querySelector(".alarm-track"), ring = g.querySelector(".alarm-ring"), core = g.querySelector(".alarm-core");
    if (!track) { track = el("path", { class: "alarm-track" }); ring = el("circle", { class: "alarm-ring", r: 26 }); core = el("circle", { class: "alarm-core", r: 6 }); g.replaceChildren(track, ring, core); }
    track.setAttribute("d", alarmEv.spur.length > 1 ? geoPath({ type: "LineString", coordinates: alarmEv.spur }) || "" : "");
    const show = visible(alarmEv.lon, alarmEv.lat);
    const [x, y] = projection([alarmEv.lon, alarmEv.lat]);
    for (const c of [ring, core]) { c.style.display = show ? "" : "none"; c.setAttribute("cx", x.toFixed(1)); c.setAttribute("cy", y.toFixed(1)); }
  }

  function countUp(node, to, decimals, ms = 1400) {
    const start = performance.now();
    const step = (now) => {
      if (!node.isConnected) return;
      const k = Math.min(1, (now - start) / ms), e = 1 - Math.pow(1 - k, 3);
      node.textContent = nf(to * e, decimals);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  async function speakLine(text) {
    $("alarm-sub2").textContent = text;
    if ($("voice-toggle")?.checked) await say(text); else await pauseMs(Math.min(7000, 1500 + text.length * 50));
  }

  function sentence(ev) {
    const land = ev.laender.split(",").slice(0, 2).join(" und ").trim();
    const stufe = ev.stufe === "Red" ? "Höchste Warnstufe. " : "";
    if (ev.typ === "TC") return `${ev.titel === ev.titel.toUpperCase() ? ev.titel.charAt(0) + ev.titel.slice(1).toLowerCase() : ev.titel} ${prettyName(ev.name)}, ${land}. ${stufe}Wind bis ${nf(ev.wert)} Kilometer pro Stunde.${ev.menschen ? ` ${people(ev.menschen)} Menschen im Sturmgebiet.` : ""}`;
    if (ev.typ === "EQ") return `Erdbeben, ${land}. Stärke ${nf(ev.wert, 1)}. ${stufe}${ev.menschen ? `${people(ev.menschen)} Menschen im betroffenen Gebiet.` : ""}`;
    return `${ev.titel.charAt(0) + ev.titel.slice(1).toLowerCase()}, ${land}. ${stufe}${ev.text}`;
  }

  function stopAlarm() {
    alarmRun++;
    alarmEv = null;
    $("lage-alarm-hud")?.classList.add("hidden");
    document.querySelector(".lage-map-wrap")?.classList.remove("alarm-sweeping");
    placeAlarm();
  }

  async function playAlarm() {
    const run = ++alarmRun;
    if ($("lage").classList.contains("hidden")) open();
    await mapReady;
    const hud = $("lage-alarm-hud"), wrap = document.querySelector(".lage-map-wrap");
    spinning = false;
    hud.classList.remove("hidden");
    $("alarm-titel").textContent = "SCANNE ERDE …"; $("alarm-zahl").textContent = ""; $("alarm-einheit").textContent = ""; $("alarm-stufe").textContent = ""; $("alarm-sub").textContent = ""; $("alarm-bild").removeAttribute("src");
    wrap.classList.add("alarm-sweeping");
    const dataP = api("/api/lage-alarm").then((r) => r.json());
    await speakLine("Moment, Chef. Ich scanne die Erde.");
    let data;
    try { data = await dataP; } catch { data = null; } // Fehler = keine Daten, nicht "Entwarnung"
    wrap.classList.remove("alarm-sweeping");
    if (run !== alarmRun) return;
    if (!data || !Array.isArray(data.ereignisse)) { $("alarm-titel").textContent = "DATEN NICHT ERREICHBAR"; await speakLine("Chef, ich komme gerade nicht an die Katastrophen-Daten. Ich versuche es später noch einmal."); return stopAlarm(); }
    if (!data.ereignisse.length) { $("alarm-titel").textContent = "KEINE GROSSE LAGE"; await speakLine("Entwarnung, Chef. Gerade gibt es keine große Katastrophe."); return stopAlarm(); }
    if (data.ruhig) { $("alarm-titel").textContent = "KEINE GROSSE LAGE"; await speakLine("Gute Nachricht, Chef: Gerade gibt es keine große Katastrophe. Ich zeige dir die stärksten laufenden Ereignisse."); }
    for (const ev of data.ereignisse) {
      if (run !== alarmRun) return;
      alarmEv = ev;
      animateGlobe([-ev.lon, -ev.lat, 0], baseScale * 2.6, 1600);
      $("alarm-stufe").textContent = ev.stufe === "Red" ? "HÖCHSTE WARNSTUFE" : ev.stufe === "Orange" ? "WARNSTUFE ORANGE" : "BEOBACHTUNG";
      $("alarm-stufe").className = `alarm-stufe ${String(ev.stufe).toLowerCase()}`;
      $("alarm-titel").textContent = ev.titel;
      $("alarm-sub").textContent = `${prettyName(ev.name)} · ${ev.laender.split(",").slice(0, 3).join(",")}`;
      const unit = ev.typ === "EQ" ? "MAGNITUDE" : ev.einheit === "km/h" ? "KM/H" : (ev.einheit || "").toUpperCase();
      $("alarm-einheit").textContent = unit;
      if (ev.wert) countUp($("alarm-zahl"), ev.wert, ev.typ === "EQ" ? 1 : 0); else { $("alarm-zahl").textContent = ""; $("alarm-einheit").textContent = ""; }
      const img = $("alarm-bild");
      if (ev.bild) { img.src = ev.bild; img.onerror = () => img.removeAttribute("src"); } else img.removeAttribute("src");
      const talk = speakLine(sentence(ev));
      if (ev.menschen) {
        await pauseMs(2600);
        if (run !== alarmRun) return;
        $("alarm-einheit").textContent = "MENSCHEN IM GEBIET";
        countUp($("alarm-zahl"), ev.menschen, 0, 1800);
      }
      await talk;
      await pauseMs(900);
    }
    if (run !== alarmRun) return;
    alarmEv = null; placeAlarm();
    $("alarm-titel").textContent = data.ruhig ? `${data.ereignisse.length} EREIGNISSE · GRÜN` : `${data.ereignisse.length} KATASTROPHEN`; $("alarm-zahl").textContent = ""; $("alarm-einheit").textContent = ""; $("alarm-stufe").textContent = ""; $("alarm-sub").textContent = `Quelle: ${data.quelle}`; $("alarm-bild").removeAttribute("src");
    flyToWorld();
    await speakLine(data.ruhig ? "Alles im grünen Bereich, Chef. Ich behalte die Lage im Auge." : `${data.ereignisse.length} Katastrophen in wenigen Wochen, Chef. Und hier merkt keiner was davon.`);
    if (run === alarmRun) setTimeout(() => { if (run === alarmRun) stopAlarm(); }, 2500);
  }
  $("lage-alarm-btn")?.addEventListener("click", () => playAlarm());
  $("alarm-x")?.addEventListener("click", () => stopAlarm());
  window.FridayAlarm = { play: playAlarm, stop: stopAlarm };
  // Von außen (Länder-Fenster): Lagezentrum öffnen und direkt ein Land anfliegen
  // Bewertung aus dem Sprach-Briefing anzeigen (Friday liest die Einschätzung selbst vor).
  function zeigeBewertung(id, wert) {
    const box = $("lage-assess");
    const label = { gut: "GUT", schlecht: "SCHLECHT", gemischt: "GEMISCHT" }[wert];
    if (!box || !label || selected !== String(id)) return;
    box.innerHTML = `<span class="rating ${wert}">${label}</span><span class="speaking-note">🔊 Friday spricht</span>`;
    const c = countries.find((x) => x.id === String(id));
    if (c) { c.bewertung = wert; render(); }
  }
  window.FridayLage = {
    open,
    close, // v3.7.0: die Welt-Zentrale schaltet zwischen Lagezentrum und Überwachung um
    offen: () => !$("lage").classList.contains("hidden"),
    showCountry: async (id, opts = {}) => {
      leicht = Boolean(opts.leicht);
      if (leicht) detailAus();
      // v2.0.1: Auf dem iPhone bricht ein startendes Video (auch stumm) Fridays Stimme ab. Spricht sie
      // gleich (stumm = Friday erzählt selbst, z. B. Welt-Runde), starten Videos und Live-Kamera erst per Tipp.
      open(opts); await mapReady; await select(String(id), { ohneAutoplay: AUF_IOS && Boolean(opts.stumm) });
      if (opts.bewertung) zeigeBewertung(id, opts.bewertung);
    },
  };

  // ---------- Robuster YouTube-Player ----------
  // Lädt die YouTube-IFrame-API einmal; der Player überspringt nicht einbettbare
  // Videos (Fehler 150/153/100/101) automatisch, damit immer direkt etwas läuft.
  let ytApiReady = null;
  function loadYtApi() {
    if (window.YT && window.YT.Player) return Promise.resolve();
    if (ytApiReady) return ytApiReady;
    ytApiReady = new Promise((resolve) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { if (prev) prev(); resolve(); };
      if (!document.getElementById("yt-iframe-api")) {
        const s = document.createElement("script");
        s.id = "yt-iframe-api"; s.src = "https://www.youtube.com/iframe_api";
        document.head.append(s);
      }
    });
    return ytApiReady;
  }
  // Baut einen Player in container, spielt ids der Reihe nach, überspringt kaputte.
  // Gibt ein Handle mit play(vid) und onActive-Callback (für aktive Miniatur).
  async function mountYtPlayer(container, ids, { muted = true, onActive } = {}) {
    if (!container || !ids || !ids.length) return null;
    try { await Promise.race([loadYtApi(), new Promise((r) => setTimeout(r, 3500))]); } catch { /* API nicht erreichbar */ }
    if (!window.YT || !window.YT.Player) {
      container.innerHTML = `<iframe src="${ytEmbed(ids[0], muted)}" title="Video" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen loading="lazy"></iframe>`;
      return { play: (vid) => { const f = container.querySelector("iframe"); if (f) f.src = ytEmbed(vid, false); } };
    }
    container.innerHTML = '<div class="yt-mount"></div><a class="yt-fallback hidden" target="_blank" rel="noopener noreferrer"></a>';
    const fb = container.lastElementChild;
    let list = ids.slice();
    let idx = 0;
    let autoSkip = true; // beim ersten Laden kaputte Videos überspringen; nach Klick nicht
    const showFallback = (vid) => {
      fb.href = `https://www.youtube.com/watch?v=${encodeURIComponent(vid)}`;
      fb.innerHTML = `<img src="https://img.youtube.com/vi/${encodeURIComponent(vid)}/hqdefault.jpg" alt="" onerror="this.style.display='none'">
        <span class="yt-fb-play">▶</span>
        <span class="yt-fb-note">Dieses Video erlaubt kein Einbetten · auf YouTube ansehen</span>`;
      fb.classList.remove("hidden");
      if (onActive) onActive(vid);
    };
    const hideFallback = () => fb.classList.add("hidden");
    const player = new window.YT.Player(container.firstElementChild, {
      width: "100%", height: "100%", videoId: list[0],
      playerVars: { autoplay: 1, mute: muted ? 1 : 0, playsinline: 1, rel: 0, modestbranding: 1, origin: location.origin },
      events: {
        onReady: (e) => { try { if (muted) e.target.mute(); e.target.playVideo(); } catch { /* egal */ } if (onActive) onActive(list[idx]); },
        onStateChange: (e) => { if (e.data === 1 || e.data === 3) hideFallback(); }, // läuft -> Hinweis weg
        onError: () => { // nicht einbettbar
          if (autoSkip && idx < list.length - 1) { idx++; try { player.loadVideoById(list[idx]); } catch { /* egal */ } if (onActive) onActive(list[idx]); }
          else showFallback(list[idx]); // nichts mehr/Klick -> Vorschau + YouTube-Link statt Fehler
        },
      },
    });
    return {
      play: (vid) => { autoSkip = false; hideFallback(); idx = Math.max(0, list.indexOf(vid)); try { player.loadVideoById(vid); } catch { /* egal */ } if (onActive) onActive(vid); },
    };
  }

  // ---------- Welt-Videos: aktuelle Nachrichten-Videos direkt im Weltgeschehen ----------
  let worldVids = null, worldPlayer = null;
  async function openWorldVideos() {
    const box = $("lage-vids");
    if (!box) return;
    box.classList.remove("hidden");
    const player = $("lage-vids-player"), thumbs = $("lage-vids-thumbs");
    const titleEl = box.querySelector(".lage-vids-top h2");
    if (player) player.innerHTML = `<div class="lz-skel-video"></div>`;
    if (thumbs) thumbs.innerHTML = "";
    // Ist ein Land gewählt? Dann dessen Videos, sonst Welt-Videos.
    const c = selected ? countries.find((x) => x.id === selected) : null;
    if (titleEl) titleEl.textContent = c ? `📺 Videos: ${c.name}` : "📺 Welt-Videos";
    try {
      let ids = [];
      if (c) {
        const m = await (await api(`/api/lage/${c.id}/medien`)).json();
        ids = m.videos && m.videos.length ? m.videos : (m.video ? [m.video] : []);
      } else {
        if (!worldVids) worldVids = await (await api("/api/lage-videos")).json();
        ids = worldVids.videos || [];
      }
      if (!ids.length) { if (player) player.innerHTML = `<p class="muted" style="padding:16px">Gerade keine Videos gefunden.</p>`; return; }
      const markActive = (vid) => thumbs?.querySelectorAll(".lz-thumb").forEach((x) => x.classList.toggle("on", x.dataset.vid === vid));
      worldPlayer = await mountYtPlayer(player, ids, { muted: true, onActive: markActive });
      if (thumbs) {
        thumbs.innerHTML = ids.map((vid, k) =>
          `<button type="button" class="lz-thumb${k === 0 ? " on" : ""}" data-vid="${escapeHtml(vid)}" title="Dieses Video abspielen">
             <img loading="lazy" src="https://img.youtube.com/vi/${encodeURIComponent(vid)}/mqdefault.jpg" alt="Video ${k + 1}" onerror="this.closest('button').remove()">
             <span class="play">▶</span></button>`).join("");
        thumbs.querySelectorAll(".lz-thumb").forEach((b) => b.addEventListener("click", () => worldPlayer?.play(b.dataset.vid)));
      }
    } catch { if (player) player.innerHTML = `<p class="error" style="padding:16px">Videos konnten nicht geladen werden.</p>`; }
  }
  function closeWorldVideos() {
    $("lage-vids")?.classList.add("hidden");
    const p = $("lage-vids-player"); if (p) p.innerHTML = ""; // stoppt das Video
    worldPlayer = null;
  }
  $("lage-videos-btn")?.addEventListener("click", openWorldVideos);
  $("lage-vids-x")?.addEventListener("click", closeWorldVideos);

  // iPhone/iPad (auch iPad mit "Desktop-Seite"): Video-Wiedergabe nimmt dort der Stimme den Ton.
  const AUF_IOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  async function select(id, { ohneAutoplay = false } = {}) {
    selected = id;
    showSide(true);
    document.querySelectorAll(".lage-region-tab.active").forEach((b) => b.classList.remove("active"));
    render();
    const c = countries.find((x) => x.id === id);
    $("lage-land").textContent = c ? c.name : "Land";
    await mapReady;
    flyToCountry(id);
    const box = $("lage-detail");
    box.className = "";
    box.innerHTML = `<p class="muted">Lade Meldungen...</p>`;
    try {
      const data = await (await api(`/api/lage/${id}`)).json();
      if (data.error) throw new Error(data.error);
      if (selected !== id) return;
      const news = data.meldungen.slice(0, 14);
      box.innerHTML = `
        <div id="lage-info" class="lz-stats"><span class="lz-stat skel"></span><span class="lz-stat skel"></span><span class="lz-stat skel"></span></div>
        <div id="lage-assess" class="lage-assess">
          <button id="lage-assess-btn" class="lz-assess-btn"><span class="lz-pulse"></span>Friday, schätz die Lage ein</button>
        </div>
        ${c ? lzSection("Live-Bild", "🛰", satBlock(c.lon, c.lat, c.name)) : ""}
        ${lzSection("Videos", "▶", `<div id="lage-video" class="lage-video-wrap"><div class="lz-skel-video"></div></div>`, "lz-sec-video")}
        ${lzSection("Bilder", "◧", `<div id="lage-media" class="lage-media"><div class="lage-fotos lage-skeleton"><span></span><span></span><span></span></div></div>`, "lz-sec-media")}
        ${lzSection(`Meldungen <b class="lz-count">${news.length}</b>`, "≡", newsHtml(news))}`;
      $("lage-assess-btn").addEventListener("click", () => assess(id));
      box.querySelector(".lage-satview")?.addEventListener("click", () => { if (c) openSat(c.lon, c.lat, 6, c.name); });
      loadInfo(id);
      loadMedia(id, { ohneAutoplay });
      if (!leicht) {
        loadShipsFor({ near: `${c?.lon},${c?.lat}` });
        loadPlanesFor({ near: `${c?.lon},${c?.lat}` });
      }
    } catch (err) {
      box.innerHTML = `<p class="error">${escapeHtml(err.message)}</p>`;
    }
  }

  // Echte Bilder aus aktuellen Nachrichten (GDELT).
  async function loadNewsImages(id) {
    const wrap = $("lage-newsimg");
    if (!wrap) return;
    try {
      const imgs = await (await api(`/api/lage/${id}/nachrichten-bilder`)).json();
      if (selected !== id || !wrap.isConnected) return;
      wrap.classList.remove("lage-skeleton");
      if (!Array.isArray(imgs) || !imgs.length) { wrap.remove(); return; }
      wrap.innerHTML = imgs.slice(0, 9).map((f) =>
        `<a href="${escapeHtml(f.seite || f.bild)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(f.titel)}${f.quelle ? " · " + escapeHtml(f.quelle) : ""}">
           <img loading="lazy" src="${escapeHtml(f.bild)}" alt="${escapeHtml(f.titel)}" onerror="this.closest('a').remove()"></a>`).join("");
    } catch {
      wrap.remove();
    }
  }

  // Steckbrief zum Land (Flagge, Hauptstadt, Einwohner, Währung, Luft) – alles kostenlos.
  // v10.10.0 „lebendig“: Puls-Leiste mit tickender Ortszeit + Wetter der Hauptstadt, Kacheln mit Symbolen,
  // die nacheinander einfliegen, Einwohner zählen hoch, Luft als Farbskala statt abgeschnittenem Text.
  const REGION_DE = { Africa: "Afrika", Americas: "Amerika", Asia: "Asien", Europe: "Europa", Oceania: "Ozeanien", Antarctic: "Antarktis" };
  const wetterSymbol = (code, tag) => {
    if (code == null) return "🌡";
    if (code === 0) return tag === false ? "🌙" : "☀️";
    if (code <= 2) return tag === false ? "☁️" : "⛅";
    if (code === 3) return "☁️";
    if (code === 45 || code === 48) return "🌫";
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "❄️";
    if (code >= 95) return "⛈";
    if (code >= 51) return "🌧";
    return "🌡";
  };
  let infoUhr = null;
  async function loadInfo(id) {
    const wrap = $("lage-info");
    if (!wrap) return;
    try {
      const i = await (await api(`/api/lage/${id}/info`)).json();
      if (selected !== id || !wrap.isConnected || i.error) return;
      // Flagge neben den Ländernamen in die Überschrift.
      const h = $("lage-land");
      if (h && i.flagge && !h.querySelector(".lage-flag")) h.insertAdjacentHTML("afterbegin", `<span class="lage-flag">${escapeHtml(i.flagge)}</span> `);
      const zahl = (n, d = 0) => Number(n).toLocaleString("de-DE", { maximumFractionDigits: d });
      // Kacheln mit Symbol; --i staffelt das Einfliegen.
      const tiles = [];
      const tile = (icon, label, value, { cls = "", extra = "", attr = "" } = {}) => tiles.push(
        `<div class="lz-stat lzp-kachel ${cls}" style="--i:${tiles.length}"${attr}><span class="lzp-ic" aria-hidden="true">${icon}</span><span class="lzp-nr" aria-hidden="true">${String(tiles.length + 1).padStart(2, "0")}</span><small>${label}</small><b>${escapeHtml(value)}</b>${extra}</div>`);
      const j = i.jetzt || null;
      const stadt = j?.ort || i.hauptstadt;
      if (stadt) tile("🏛", "Hauptstadt", stadt);
      if (i.einwohner) {
        const mio = i.einwohner >= 1e6;
        const ziel = mio ? i.einwohner / 1e6 : Math.round(i.einwohner);
        tile("👥", "Einwohner", mio ? `${zahl(ziel, 1)} Mio.` : zahl(ziel), { attr: ` data-zaehl="${ziel}" data-mio="${mio ? 1 : 0}"` });
      }
      if (i.waehrung) tile("💱", "Währung", i.waehrung);
      if (i.region) tile("🌍", "Region", REGION_DE[i.region] || i.region);
      if (i.flaeche?.wert) tile("📐", "Fläche", `${zahl(i.flaeche.wert)} km²`);
      if (i.lebenserwartung?.wert) tile("❤️", "Ø Lebensdauer", `${zahl(i.lebenserwartung.wert, 0)} Jahre`);
      if (i.luft && i.luft.luftqualitaet_index != null) {
        const b = String(i.luft.bewertung || "");
        const aqi = Math.round(Number(i.luft.luftqualitaet_index) || 0);
        const stufe = /schlecht|ungesund|sehr/i.test(b) ? "bad" : /gut/i.test(b) ? "good" : "mid";
        const pos = Math.max(2, Math.min(98, aqi)); // Europäischer Index: 0 sehr gut … 100+ extrem schlecht
        tile("🌬", "Luft", `${b || "unbekannt"} · Index ${aqi}`, {
          cls: `lzp-luft ${stufe}`,
          // Segment-Anzeige: 20 Balken, leuchten bis zum Wert (5 Indexpunkte je Balken), Farbe nach Stufe.
          extra: `<span class="lzp-skala" title="Europäischer Luftqualitäts-Index ${aqi}">${Array.from({ length: 20 }, (_, k) =>
            `<i class="${k < Math.ceil(pos / 5) ? "an " : ""}${k < 8 ? "g" : k < 13 ? "y" : "r"}" style="--k:${k}"></i>`).join("")}</span>`,
        });
      }
      // Puls-Leiste: Ortszeit (tickt) + Wetter der Hauptstadt.
      let leiste = "";
      const offset = Number.isFinite(j?.utcOffsetMin) ? j.utcOffsetMin : null;
      if (offset != null || j?.grad != null) {
        const diffH = offset != null ? (offset + new Date().getTimezoneOffset()) / 60 : null;
        const diff = diffH == null || diffH === 0 ? "gleiche Zeit wie hier" : `${diffH > 0 ? "+" : "−"}${zahl(Math.abs(diffH), 1)} Std. zu hier`;
        leiste = `<div class="lzp-leiste">
          <span class="lzp-live"><i></i>LIVE</span>
          ${offset != null ? `<span class="lzp-zeit"><span class="lzp-radar" aria-hidden="true"></span><b class="lzp-uhr">--:--:--</b><small>Ortszeit ${escapeHtml(stadt || "")} · ${diff}</small></span>` : ""}
          ${j?.grad != null ? `<span class="lzp-wetter"><em aria-hidden="true">${wetterSymbol(j.code, j.tag)}</em><b>${zahl(j.grad, 0)}°</b><small>${escapeHtml(j.wetter || "")}${j.wind != null ? ` · Wind ${zahl(j.wind, 0)} km/h` : ""}</small></span>` : ""}
        </div>`;
      }
      if (!tiles.length && !leiste) { wrap.remove(); return; }
      wrap.classList.add("lzp");
      if (j?.tag === false) wrap.classList.add("lzp-nacht");
      // HUD-Kopfzeile mit Ländercode + Koordinaten, Eckwinkel, wandernder Scan-Strahl.
      const land = countries.find((x) => x.id === id);
      const grad = (v, p, n) => `${Math.abs(v).toFixed(1).replace(".", ",")}°${v >= 0 ? p : n}`;
      const kopf = `<div class="lzp-kopf"><span class="lzp-kt">◢ Landesdaten</span>
        <span class="lzp-code">${escapeHtml(i.cca2 || land?.cca2 || id)}${land ? ` · ${grad(land.lat, "N", "S")} ${grad(land.lon, "O", "W")}` : ""}</span>
        <span class="lzp-scan">Scan<i></i></span></div>`;
      const ecken = ["lo", "ro", "lu", "ru"].map((e) => `<span class="lzp-e ${e}" aria-hidden="true"></span>`).join("");
      wrap.innerHTML = `${kopf}${leiste}<div class="lzp-kacheln">${tiles.join("")}</div>${ecken}<span class="lzp-strahl" aria-hidden="true"></span>`;
      requestAnimationFrame(() => { if (wrap.isConnected) wrap.style.setProperty("--lzp-h", `${wrap.offsetHeight + 10}px`); });
      // Ortszeit jede Sekunde weiterzählen, endet von selbst, wenn das Feld weg ist.
      clearInterval(infoUhr); infoUhr = null;
      const uhr = wrap.querySelector(".lzp-uhr");
      if (uhr && offset != null) {
        const stelle = () => {
          if (!uhr.isConnected) { clearInterval(infoUhr); infoUhr = null; return; }
          const d = new Date(Date.now() + offset * 60000);
          uhr.textContent = [d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()].map((x) => String(x).padStart(2, "0")).join(":");
        };
        stelle(); infoUhr = setInterval(stelle, 1000);
      }
      // Einwohner hochzählen (einmal, ~0,9 s).
      const zk = wrap.querySelector("[data-zaehl] b");
      const still = matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.classList.contains("perf-fluessig");
      if (zk && !still) {
        const box = zk.parentElement, ziel = Number(box.dataset.zaehl), mio = box.dataset.mio === "1", t0 = performance.now();
        const schritt = (t) => {
          if (!zk.isConnected) return;
          const p = Math.min(1, (t - t0) / 900), w = ziel * (1 - Math.pow(1 - p, 3));
          zk.textContent = mio ? `${zahl(w, 1)} Mio.` : zahl(Math.round(w));
          if (p < 1) requestAnimationFrame(schritt);
        };
        requestAnimationFrame(schritt);
      }
    } catch { wrap.remove(); }
  }

  // Öffentliche Kameras/Videos als Links + Fotos als Rückfall, falls keine Nachrichtenbilder.
  async function loadMedia(id, { ohneAutoplay = false } = {}) {
    const wrap = $("lage-media");
    if (!wrap) return;
    try {
      const m = await (await api(`/api/lage/${id}/medien`)).json();
      if (selected !== id || !wrap.isConnected) return;
      // Mehrere aktuelle Videos als anklickbare Vorschau (öffnen das echte Video).
      const vids = (m.videos && m.videos.length ? m.videos : (m.video ? [m.video] : []));
      const vbox = $("lage-video");
      if (vbox) {
        // Echte Live-Kamera (Windy) automatisch, darunter aktuelle Videos (erstes spielt automatisch).
        let html = "";
        if (ohneAutoplay && (m.webcam?.embed || vids.length)) {
          // v2.0.1 iPhone: nichts von selbst abspielen, solange Friday spricht. Ein Tipp startet das Video
          // (und hält die Welt-Runde an, damit Video und Stimme sich nicht gegenseitig abwürgen).
          const vorschau = vids.slice(0, 8);
          vbox.innerHTML = `${m.webcam?.embed ? `<button type="button" class="chip lz-cam-tipp">📹 Live-Kamera${m.webcam.titel ? " · " + escapeHtml(m.webcam.titel) : ""} ansehen</button>` : ""}
            ${vorschau.length ? `<div class="lz-thumbs lz-tipp">${vorschau.map((vid) =>
              `<button type="button" class="lz-thumb" data-vid="${escapeHtml(vid)}" title="Video abspielen">
                 <img loading="lazy" src="https://img.youtube.com/vi/${encodeURIComponent(vid)}/mqdefault.jpg" alt="Video" onerror="this.closest('button').remove()">
                 <span class="play">▶</span></button>`).join("")}</div>
              <p class="muted lz-tipp-hinweis">Antippen zum Abspielen</p>` : ""}`;
          const anhalten = () => { try { window.FridayWelttour?.pause?.(); } catch { /* egal */ } };
          vbox.querySelector(".lz-cam-tipp")?.addEventListener("click", (e) => {
            anhalten();
            e.currentTarget.outerHTML = `<div class="lage-player livecam"><iframe src="${escapeHtml(m.webcam.embed)}" title="Live-Kamera" allow="autoplay; fullscreen"></iframe>
              <span class="vlabel">📹 Live-Kamera · ${escapeHtml(m.webcam.titel || "")}</span></div>`;
          });
          vbox.querySelectorAll(".lz-tipp .lz-thumb").forEach((b) => b.addEventListener("click", async () => {
            anhalten();
            const start = b.dataset.vid;
            const rest = vorschau.filter((v) => v !== start);
            vbox.querySelector(".lz-tipp")?.remove(); vbox.querySelector(".lz-tipp-hinweis")?.remove();
            const ziel = document.createElement("div");
            ziel.className = "lage-player lz-main"; ziel.id = "lage-mainvid";
            vbox.append(ziel);
            await mountYtPlayer(ziel, [start, ...rest], { muted: false });
          }));
        } else {
        if (m.webcam && m.webcam.embed) {
          html += `<div class="lage-player livecam">
            <iframe src="${escapeHtml(m.webcam.embed)}" title="Live-Kamera" allow="autoplay; fullscreen" loading="lazy"></iframe>
            <span class="vlabel">📹 Live-Kamera · ${escapeHtml(m.webcam.titel || "")}</span></div>`;
        }
        if (vids.length) {
          html += `<div class="lage-player lz-main" id="lage-mainvid"></div>
            ${vids.length > 1 ? `<div class="lz-thumbs">${vids.slice(0, 8).map((vid, k) =>
              `<button type="button" class="lz-thumb${k === 0 ? " on" : ""}" data-vid="${escapeHtml(vid)}" title="Dieses Video abspielen">
                 <img loading="lazy" src="https://img.youtube.com/vi/${encodeURIComponent(vid)}/mqdefault.jpg" alt="Video ${k + 1}" onerror="this.closest('button').remove()">
                 <span class="play">▶</span></button>`).join("")}</div>` : ""}`;
        }
        if (!html) vbox.innerHTML = `<p class="muted lz-empty">Gerade keine Videos gefunden.</p>`;
        else vbox.innerHTML = html;
        if (vids.length) {
          // Robuster Player: überspringt nicht einbettbare Videos automatisch (Fehler 153).
          const markActive = (vid) => vbox.querySelectorAll(".lz-thumb").forEach((x) => x.classList.toggle("on", x.dataset.vid === vid));
          const cvp = await mountYtPlayer($("lage-mainvid"), vids, { muted: true, onActive: markActive });
          vbox.querySelectorAll(".lz-thumb").forEach((b) => b.addEventListener("click", () => cvp?.play(b.dataset.vid)));
        }
        }
      }
      if (m.nachrichten_videos && vbox) vbox.insertAdjacentHTML("beforeend", `<a class="lz-more" href="${escapeHtml(m.nachrichten_videos)}" target="_blank" rel="noopener noreferrer">Mehr Videos ansehen ↗</a>`);
      wrap.innerHTML = `<div id="lage-images" class="lage-fotos lz-gallery lage-skeleton"><span></span><span></span><span></span></div>`;
      loadImages(id, m.fotos || []);
    } catch {
      document.querySelectorAll("#lage-detail .lz-sec-video, #lage-detail .lz-sec-media").forEach((n) => n.remove());
    }
  }

  // Aktuelle Bilder: zuerst Nachrichtenbilder (GDELT), sonst allgemeine Fotos (Openverse).
  function imgHtml(list) {
    return list.map((f, k) => `<button type="button" class="lz-ph${k === 0 ? " big" : ""}" data-k="${k}" title="${escapeHtml(f.titel || "")}">
        <img loading="lazy" src="${escapeHtml(f.bild)}" alt="${escapeHtml(f.titel || "")}" onerror="this.closest('button').remove()">
        ${f.quelle ? `<span class="lz-ph-src">${escapeHtml(f.quelle)}</span>` : ""}</button>`).join("");
  }
  async function loadImages(id, fallback) {
    const wrap = $("lage-images");
    if (!wrap) return;
    let news = [];
    try { news = await (await api(`/api/lage/${id}/nachrichten-bilder`)).json(); } catch { /* optional */ }
    if (selected !== id || !wrap.isConnected) return;
    wrap.classList.remove("lage-skeleton");
    const list = (Array.isArray(news) && news.length ? news : fallback).filter((f) => f && f.bild).slice(0, 9);
    if (!list.length) { wrap.closest(".lz-sec")?.remove(); return; }
    wrap.innerHTML = imgHtml(list);
    wrap.querySelectorAll(".lz-ph").forEach((b) => b.addEventListener("click", () => { lbList = list; showLightbox(Number(b.dataset.k)); }));
    // Top-Meldung mit dem ersten Nachrichtenbild schmücken.
    const top = document.querySelector("#lage-detail .lz-n.top .lz-n-img");
    if (top && Array.isArray(news) && news.length) {
      const img = new Image();
      img.onload = () => { top.style.backgroundImage = `url("${encodeURI(news[0].bild)}")`; top.closest(".lz-n").classList.add("has-img"); };
      img.src = news[0].bild;
    }
  }

  async function assess(id) {
    const box = $("lage-assess");
    box.innerHTML = `<p class="muted">Friday analysiert die Meldungen...</p>`;
    try {
      const res = await api(`/api/lage/${id}/einschaetzung`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Fehler");
      if (selected !== id) return;
      const label = { gut: "GUT", schlecht: "SCHLECHT", gemischt: "GEMISCHT" }[data.bewertung];
      // Nur vorlesen: Text nur zeigen, wenn Vorlesen aus ist.
      const voiceOn = $("voice-toggle")?.checked;
      // v14.0.0: Trend, Kernpunkte mit Quelle und Ausblick (Text nur, wenn Vorlesen aus ist – Kevins Wunsch).
      const trend = { verschaerft: "▲ verschärft sich", entspannt: "▼ entspannt sich", stabil: "● stabil" }[data.trend] || "";
      const punkte = (data.kernpunkte || []).length ? `<ul class="lz-kernpunkte">${data.kernpunkte.map((k) => `<li>${escapeHtml(k)}</li>`).join("")}</ul>` : "";
      box.innerHTML = `<span class="rating ${data.bewertung}">${label}</span>${trend ? `<span class="lz-trend ${escapeHtml(data.trend)}">${trend}</span>` : ""}${data.meldungen ? `<span class="muted lz-basis"> aus ${data.meldungen} Meldungen</span>` : ""}${voiceOn ? '<span class="speaking-note">🔊 Friday spricht</span>' : `<p>${escapeHtml(data.zusammenfassung)}</p>${punkte}`}${data.ausblick && !voiceOn ? `<p class="lz-ausblick">Im Blick behalten: ${escapeHtml(data.ausblick)}</p>` : ""}`;
      const c = countries.find((x) => x.id === id);
      if (c) { c.bewertung = data.bewertung; render(); }
      say(data.ausblick ? `${data.zusammenfassung} Im Blick behalten: ${data.ausblick}` : data.zusammenfassung);
    } catch (err) {
      box.innerHTML = `<p class="error">${escapeHtml(err.message)}</p>`;
    }
  }

  // Erdbeben-Schalter
  document.addEventListener("change", (e) => {
    if (e.target?.id === "lage-quakes-on") renderQuakes();
  });
})();
