// F.R.Ai.D.A.Y 3D-Welt (v7.2.0) – echte 3D-Erde mit CesiumJS und Kevins eigenem Cesium-ion-Schlüssel.
// Gelände (Cesium World Terrain), Satellitenbild mit Ortsnamen, 3D-Gebäude aus OpenStreetMap
// (oder fotorealistische Google-Städte, Einstellung im Fenster Verbindungen).
// Bedienung vor allem per Sprache: „Friday, zeig mir Berlin in 3D“, „zeig mir das in 3D“, „Gebäude als Hologramm“,
// „3D-Welt aus“ / „Friday, schließen“. Ziehen = drehen, zwei Finger/Mausrad = zoomen.
// Cesium wird erst beim ersten Öffnen geladen (jsdelivr) und beim Schließen komplett abgebaut (gibt Grafikspeicher frei).
(() => {
  "use strict";
  const VERSION = "1.148.1";
  const BASIS = `https://cdn.jsdelivr.net/npm/cesium@${VERSION}/Build/Cesium/`;
  const F = () => window.Friday || {};
  const handy = () => { try { return !!window.FridayLeistung?.istHandy?.(); } catch { return false; } };

  // ---------- Oberfläche ----------
  const css = `
  #welt3d { position: fixed; inset: 0; z-index: 60; background: #020203; color: #f3ece4; }
  #welt3d.hidden { display: none; }
  #welt3d-karte { position: absolute; inset: 0; }
  #welt3d-karte .cesium-viewer, #welt3d-karte .cesium-widget, #welt3d-karte canvas { width: 100%; height: 100%; }
  #welt3d .w3-kopf { position: absolute; top: calc(12px + env(safe-area-inset-top, 0px)); left: 14px; right: 14px; display: flex; align-items: center; gap: 12px; pointer-events: none; }
  #welt3d .w3-titel { font: 600 11px/1 system-ui, sans-serif; letter-spacing: .22em; color: var(--cyan, #ff8a1e); text-shadow: 0 0 10px var(--cyan, #ff8a1e); }
  #welt3d .w3-ort { font: 600 18px/1.2 system-ui, sans-serif; text-shadow: 0 1px 8px #000; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  #welt3d .w3-zu { pointer-events: auto; width: 38px; height: 38px; border-radius: 50%; border: 1px solid color-mix(in srgb, var(--cyan, #ff8a1e) 60%, transparent); background: rgba(10, 6, 3, .55); color: #f3ece4; font-size: 16px; cursor: pointer; }
  #welt3d .w3-zu:hover { box-shadow: 0 0 14px var(--cyan, #ff8a1e); }
  #welt3d .w3-hinweis { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); max-width: min(440px, calc(100vw - 40px)); text-align: center; font: 15px/1.45 system-ui, sans-serif; padding: 16px 20px; border-radius: 14px; border: 1px solid color-mix(in srgb, var(--cyan, #ff8a1e) 45%, transparent); background: rgba(10, 6, 3, .72); }
  #welt3d .w3-hinweis:empty { display: none; }
  #welt3d .w3-hinweis button { margin-top: 12px; pointer-events: auto; }
  #welt3d .w3-hinweis { pointer-events: none; } /* v14.1.0: Hinweise blockieren das Antippen von Punkten nicht */
  #welt3d .w3-quelle { position: absolute; left: 10px; bottom: calc(6px + env(safe-area-inset-bottom, 0px)); max-width: calc(100vw - 20px); font: 10px/1.3 system-ui, sans-serif; opacity: .65; }
  #welt3d .w3-quelle img { max-height: 14px; vertical-align: middle; }
  #welt3d .w3-quelle a { color: inherit; }
  /* v10.3.0 Geo-Bau: Suchfeld (Fadenkreuz seit v11.8.0 weg) */
  #welt3d .w3-suche { pointer-events: auto; width: min(240px, 38vw); height: 34px; border-radius: 17px; border: 1px solid color-mix(in srgb, var(--cyan, #ff8a1e) 50%, transparent); background: rgba(10, 6, 3, .6); color: #f3ece4; padding: 0 14px; font: 15px system-ui, sans-serif; outline: none; }
  #welt3d .w3-suche:focus { box-shadow: 0 0 12px var(--cyan, #ff8a1e); }
  #welt3d .w3-tipp { position: absolute; left: 50%; bottom: calc(34px + env(safe-area-inset-bottom, 0px)); transform: translateX(-50%); max-width: min(560px, calc(100vw - 32px)); text-align: center; font: 14px/1.4 system-ui, sans-serif; padding: 10px 16px; border-radius: 14px; border: 1px solid color-mix(in srgb, var(--cyan, #ff8a1e) 45%, transparent); background: rgba(10, 6, 3, .7); pointer-events: none; }
  #welt3d .w3-tipp:empty { display: none; }
  html.geobau-werkstatt #welt3d { visibility: hidden; }
  /* v14.1.0 Punkte antippen (A/B) zum Bauen dazwischen */
  #welt3d .w3-punkte { pointer-events: auto; height: 34px; border-radius: 17px; border: 1px solid color-mix(in srgb, var(--cyan, #ff8a1e) 55%, transparent); background: rgba(10, 6, 3, .6); color: #f3ece4; padding: 0 12px; font: 600 13px system-ui, sans-serif; cursor: pointer; white-space: nowrap; }
  #welt3d .w3-punkte[hidden] { display: none; }
  #welt3d .w3-punkte:hover { box-shadow: 0 0 12px var(--cyan, #ff8a1e); }
  #welt3d.lage .w3-titel::after { content: " · LAGEZENTRUM"; }
  @media (max-width: 900px) { #welt3d .w3-suche { width: min(170px, 34vw); } #welt3d .w3-titel { display: none; } }
  `;
  function bauen() {
    if (document.getElementById("welt3d")) return document.getElementById("welt3d");
    const st = document.createElement("style"); st.id = "welt3d-css"; st.textContent = css; document.head.append(st);
    const box = document.createElement("div");
    box.id = "welt3d"; box.className = "hidden"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "3D-Welt");
    box.innerHTML = `<div id="welt3d-karte"></div>
      <div class="w3-kopf"><span class="w3-titel">◆ 3D-WELT</span><span class="w3-ort"></span><input class="w3-suche" type="search" enterkeyhint="go" placeholder="Ort suchen …" aria-label="Ort suchen"><button class="w3-punkte" type="button" hidden aria-label="Punkte löschen">✕ Punkte</button><button class="w3-zu" type="button" aria-label="3D-Welt schließen">✕</button></div>
      <div class="w3-tipp"></div>
      <div class="w3-hinweis"></div>
      <div class="w3-quelle"></div>`;
    document.body.append(box);
    box.querySelector(".w3-zu").addEventListener("click", close);
    box.querySelector(".w3-punkte").addEventListener("click", () => punkteLoeschen());
    // v10.3.0: Ort suchen und hinfliegen (ohne dass Friday etwas sagt)
    const su = box.querySelector(".w3-suche");
    su.addEventListener("keydown", async (e) => {
      if (e.key !== "Enter" || !su.value.trim()) return;
      e.preventDefault(); su.blur();
      try {
        const r = await F().api(`/api/geobau/suche?q=${encodeURIComponent(su.value.trim())}`);
        const o = r.ok ? await r.json() : null;
        if (o?.lat != null) fliege(o); else { hinweis(`„${su.value.trim()}“ finde ich nicht.`); setTimeout(() => hinweis(""), 3500); }
      } catch { /* egal */ }
    });
    return box;
  }
  const $ = (sel) => document.querySelector(`#welt3d ${sel}`);
  const hinweis = (text, knopf) => {
    const h = $(".w3-hinweis"); if (!h) return;
    h.textContent = text || "";
    if (knopf) {
      const b = document.createElement("button"); b.className = "chip"; b.type = "button"; b.textContent = knopf.text;
      b.addEventListener("click", knopf.tun); h.append(document.createElement("br"), b);
    }
  };
  const ortName = (t) => { const o = $(".w3-ort"); if (o) o.textContent = t || ""; };

  // ---------- Cesium laden ----------
  let laden = null;
  function ladeCesium() {
    if (window.Cesium?.Viewer) return Promise.resolve(window.Cesium);
    laden ??= new Promise((ok, fehler) => {
      window.CESIUM_BASE_URL = BASIS;
      if (!document.getElementById("cesium-css")) {
        const l = document.createElement("link"); l.id = "cesium-css"; l.rel = "stylesheet"; l.href = BASIS + "Widgets/widgets.css"; document.head.append(l);
      }
      const s = document.createElement("script");
      s.src = BASIS + "Cesium.js"; s.async = true;
      s.onload = () => (window.Cesium?.Viewer ? ok(window.Cesium) : fehler(new Error("Cesium fehlt")));
      s.onerror = () => { laden = null; s.remove(); fehler(new Error("Cesium nicht ladbar")); };
      document.head.append(s);
    });
    return laden;
  }
  function webgl() {
    try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { return false; }
  }

  // ---------- Zustand ----------
  let viewer = null, start = null, offen = false, gebaeude = null, gebaeudeArt = "", wahl = "osm", holo = false, rundflug = null, warteFlug = null;
  // v14.1.0: Lagezentrum-Modus (echtes Foto-3D bis auf die Straße) und angetippte Punkte A/B
  let lageModus = false, punkte = [], punktEnts = [], tippHandler = null;

  async function schluessel() {
    const api = F().api;
    if (!api) return { an: false };
    try { const r = await api("/api/welt3d/schluessel"); return r.ok ? await r.json() : { an: false }; } catch { return { an: false, netz: true }; }
  }

  const themaFarbe = () => {
    const v = getComputedStyle(document.documentElement).getPropertyValue("--cyan").trim();
    return /^#[0-9a-f]{3,8}$/i.test(v) ? v : "#ff8a1e";
  };

  // v10.3.0 Geo-Bau: abgerissene Gebäude (OpenStreetMap-IDs + Umriss) verschwinden aus der 3D-Welt.
  let versteckt = { ids: [], polygone: [] };
  function abrissAnwenden() {
    const C = window.Cesium;
    if (!C || !gebaeude) return;
    if (gebaeudeArt === "google") {
      try {
        gebaeude.clippingPolygons = versteckt.polygone.length
          ? new C.ClippingPolygonCollection({ polygons: versteckt.polygone.map((p) => new C.ClippingPolygon({ positions: C.Cartesian3.fromDegreesArray(p.flatMap(([la, lo]) => [lo, la])) })) })
          : undefined;
      } catch (err) { console.warn("3D-Welt Abriss:", err); }
    }
  }
  function stilAnwenden() {
    const C = window.Cesium;
    if (!C || !gebaeude) return;
    abrissAnwenden();
    if (gebaeudeArt !== "osm") return;
    const show = versteckt.ids.length ? { conditions: [...versteckt.ids.map((id) => [`\${elementId} === ${Number(id)}`, "false"]), ["true", "true"]] } : "true";
    gebaeude.style = holo
      ? new C.Cesium3DTileStyle({ color: `color('${themaFarbe()}', 0.62)`, show })
      : new C.Cesium3DTileStyle({ color: "color('#f1ece4', 1.0)", show });
    viewer?.scene.requestRender();
  }
  function verstecke(liste = []) {
    versteckt = { ids: liste.map((g) => Number(g.id)).filter(Number.isFinite), polygone: liste.map((g) => g.polygon).filter((p) => Array.isArray(p) && p.length >= 3) };
    stilAnwenden();
  }
  // Wohin schaut Kevin? Mitte des Bildes auf dem Gelände (Fadenkreuz).
  function blick() {
    const C = window.Cesium;
    if (!offen || !viewer || !C) return null;
    try {
      const cv = viewer.canvas, mitte = new C.Cartesian2(cv.clientWidth / 2, cv.clientHeight / 2);
      const ray = viewer.camera.getPickRay(mitte);
      const p = (ray && viewer.scene.globe.pick(ray, viewer.scene)) || viewer.camera.pickEllipsoid(mitte);
      if (!p) return null;
      const c = C.Cartographic.fromCartesian(p);
      const hoehe = viewer.camera.positionCartographic.height - (c.height || 0);
      if (hoehe > 60000) return null; // vom Weltall aus gibt es kein „hier“
      return { lat: +C.Math.toDegrees(c.latitude).toFixed(6), lon: +C.Math.toDegrees(c.longitude).toFixed(6), hoehe: Math.round(hoehe) };
    } catch { return null; }
  }
  const tipp = (t) => { const e = $(".w3-tipp"); if (e) e.textContent = t || ""; };

  // ---------- v14.1.0 Punkte antippen ----------
  const PUNKT_NAME = ["A", "B"];
  const fmtM = (m) => (m >= 1000 ? `${(m / 1000).toLocaleString("de-DE", { maximumFractionDigits: 2 })} km` : `${Math.round(m).toLocaleString("de-DE")} m`);
  function abstand(a, b) {
    const k = Math.cos(((a.lat + b.lat) / 2) * Math.PI / 180);
    return Math.hypot((b.lon - a.lon) * 111320 * k, (b.lat - a.lat) * 110540);
  }
  function punkteZeichnen() {
    const C = window.Cesium;
    for (const e of punktEnts) try { viewer?.entities.remove(e); } catch { /* egal */ }
    punktEnts = [];
    const knopf = $(".w3-punkte"); if (knopf) knopf.hidden = !punkte.length;
    if (!viewer || !C) return;
    const farbe = C.Color.fromCssColorString(themaFarbe());
    punkte.forEach((p, i) => {
      const pos = C.Cartesian3.fromDegrees(p.lon, p.lat, (p.h ?? 0) + 1.5);
      punktEnts.push(viewer.entities.add({ position: pos,
        point: { pixelSize: 15, color: farbe, outlineColor: C.Color.WHITE, outlineWidth: 2, disableDepthTestDistance: Number.POSITIVE_INFINITY },
        label: { text: PUNKT_NAME[i], font: "700 16px system-ui", fillColor: C.Color.WHITE, outlineColor: C.Color.BLACK, outlineWidth: 3, style: C.LabelStyle.FILL_AND_OUTLINE, pixelOffset: new C.Cartesian2(0, -22), disableDepthTestDistance: Number.POSITIVE_INFINITY } }));
    });
    if (punkte.length === 2) {
      const [a, b] = punkte, ha = (a.h ?? 0) + 1.5, hb = (b.h ?? 0) + 1.5;
      punktEnts.push(viewer.entities.add({ polyline: { positions: C.Cartesian3.fromDegreesArrayHeights([a.lon, a.lat, ha, b.lon, b.lat, hb]), width: 3, material: new C.PolylineDashMaterialProperty({ color: farbe, dashLength: 18 }), depthFailMaterial: new C.PolylineDashMaterialProperty({ color: farbe.withAlpha(0.5), dashLength: 18 }) } }));
      const dh = Number.isFinite(a.h) && Number.isFinite(b.h) ? Math.round(Math.abs(b.h - a.h)) : null;
      punktEnts.push(viewer.entities.add({ position: C.Cartesian3.fromDegrees((a.lon + b.lon) / 2, (a.lat + b.lat) / 2, Math.max(ha, hb) + 8),
        label: { text: `${fmtM(abstand(a, b))}${dh != null ? ` · ${dh.toLocaleString("de-DE")} m Höhenunterschied` : ""}`, font: "600 14px system-ui", fillColor: C.Color.WHITE, showBackground: true, backgroundColor: C.Color.fromCssColorString("rgba(20,10,2,0.75)"), disableDepthTestDistance: Number.POSITIVE_INFINITY } }));
    }
    viewer.scene.requestRender();
  }
  function stelleBei(pos) {
    const C = window.Cesium, sc = viewer.scene;
    const alsOrt = (p) => {
      const c = p ? C.Cartographic.fromCartesian(p) : null;
      if (!c || !Number.isFinite(c.latitude) || !Number.isFinite(c.height) || Math.abs(c.height) > 12000) return null;
      return { lat: +C.Math.toDegrees(c.latitude).toFixed(6), lon: +C.Math.toDegrees(c.longitude).toFixed(6), h: Math.round(c.height * 10) / 10 };
    };
    // 1. echte 3D-Oberfläche (Foto-3D, Gebäude), 2. Gelände, 3. Ellipsoid (Gelände lädt noch)
    let o = null;
    try { if (sc.pickPositionSupported) o = alsOrt(sc.pickPosition(pos)); } catch { o = null; }
    if (!o) { try { const ray = viewer.camera.getPickRay(pos); o = alsOrt(ray ? sc.globe.pick(ray, sc) : null); } catch { o = null; } }
    if (!o) o = alsOrt(viewer.camera.pickEllipsoid(pos));
    return o;
  }
  function punktSetzen(p) {
    if (!p) return;
    if (punkte.length >= 2) punkte = [];
    punkte.push(p);
    punkteZeichnen();
    if (punkte.length === 1) tipp("Punkt A gesetzt. Tipp jetzt den zweiten Punkt an.");
    else tipp(`A – B: ${fmtM(abstand(punkte[0], punkte[1]))}. Sag: „Friday, spann hier eine Brücke drüber“ oder „bau eine Seilbahn dazwischen“.`);
    clearTimeout(punktSetzen.t); punktSetzen.t = setTimeout(() => tipp(""), 14000);
  }
  function punkteLoeschen() { punkte = []; punkteZeichnen(); tipp(""); }
  function tippenAn() {
    const C = window.Cesium;
    if (!viewer || !C || tippHandler) return;
    tippHandler = new C.ScreenSpaceEventHandler(viewer.scene.canvas);
    tippHandler.setInputAction((e) => {
      if (!offen || window.FridayGeobau?.laeuft?.()) return;
      // ein Tipp auf einen gebauten Teil oder Punkt zählt nicht als neuer Punkt
      try { const g = viewer.scene.pick(e.position); if (g?.id && punktEnts.includes(g.id)) return; } catch { /* egal */ }
      punktSetzen(stelleBei(e.position));
    }, C.ScreenSpaceEventType.LEFT_CLICK);
  }
  // „Friday, setz hier einen Punkt“ → Bildmitte
  function punktMitte() {
    if (!viewer) return false;
    const cv = viewer.canvas;
    punktSetzen(stelleBei(new window.Cesium.Cartesian2(cv.clientWidth / 2, cv.clientHeight / 2)));
    return true;
  }

  let bodenTimer = null;
  function fotoBodenSteuern(ts) {
    viewer.scene.globe.show = true;
    const setze = (an) => {
      if (!viewer || gebaeude !== ts || viewer.scene.globe.show === an) return;
      viewer.scene.globe.show = an;
      viewer.scene.requestRender();
    };
    ts.tileLoadProgressEvent?.addEventListener((wartend, inArbeit) => {
      const offen = (wartend || 0) + (inArbeit || 0);
      if (offen > 8) { clearTimeout(bodenTimer); bodenTimer = null; setze(true); }
      else if (offen === 0 && !bodenTimer) bodenTimer = setTimeout(() => { bodenTimer = null; setze(false); }, 1000);
    });
    // Sicherheitsnetz: Fehlt das letzte Ereignis, nach 20 s auf Foto-Boden umschalten, sofern die Kacheln fertig sind
    setTimeout(() => { if (ts.tilesLoaded !== false) setze(false); }, 20000);
  }

  async function gebaeudeSetzen(art) {
    const C = window.Cesium;
    if (!viewer || !C) return;
    if (gebaeude && gebaeudeArt === art) { stilAnwenden(); return; }
    if (gebaeude) { viewer.scene.primitives.remove(gebaeude); gebaeude = null; gebaeudeArt = ""; }
    viewer.scene.globe.show = true;
    if (art === "aus") { viewer.scene.requestRender(); return; }
    const opt = { maximumScreenSpaceError: handy() ? 24 : 16 };
    try {
      const ts = art === "google" ? await C.createGooglePhotorealistic3DTileset(undefined, opt) : await C.createOsmBuildingsAsync(opt);
      if (!viewer) return;
      gebaeude = viewer.scene.primitives.add(ts); gebaeudeArt = art;
      // Fotorealistische Städte bringen ihren eigenen Boden mit – aber erst, wenn ihre Kacheln da sind.
      // v11.9.5: Vorher blieb das Bild schwarz (nur Linien zu sehen). Jetzt bleibt die normale Erde sichtbar,
      // solange viele Foto-Kacheln laden, und geht erst nach einer ruhigen Sekunde aus.
      if (art === "google") fotoBodenSteuern(ts);
      stilAnwenden();
    } catch (err) {
      console.warn("3D-Welt Gebäude:", err);
      if (art === "google") { hinweis("Fotorealistische Städte gehen mit deinem Cesium-Schlüssel gerade nicht. Ich zeige die Gebäude aus OpenStreetMap."); setTimeout(() => hinweis(""), 6000); return gebaeudeSetzen("osm"); }
    }
  }

  // v10.5.0: Für „bau mir hier …“ die fotorealistische Umgebung einschalten (wenn der Cesium-Schlüssel sie hergibt).
  async function fotoWelt() {
    if (!viewer || gebaeudeArt === "google" || wahl === "aus") return gebaeudeArt === "google";
    await gebaeudeSetzen("google");
    if (gebaeudeArt === "google") { hinweis("Echte Foto-3D-Ansicht an."); setTimeout(() => hinweis(""), 3000); }
    return gebaeudeArt === "google";
  }
  // Höhe der echten Oberfläche im Foto-3D (Wasser, Wiese, Straße) – null ohne Foto-3D.
  async function fotoHoehe(lat, lon) {
    const C = window.Cesium;
    if (!viewer || !C || gebaeudeArt !== "google" || !viewer.scene.sampleHeightSupported) return null;
    for (let i = 0; i < 3; i++) {
      try {
        const [c] = await viewer.scene.sampleHeightMostDetailed([C.Cartographic.fromDegrees(lon, lat)], [], 1);
        if (Number.isFinite(c?.height)) return c.height;
      } catch { /* Kacheln laden noch */ }
      await new Promise((r) => setTimeout(r, 1500));
    }
    return null;
  }

  async function aufbauen() {
    if (viewer) return true;
    if (start) return start;
    start = (async () => {
      bauen();
      if (!webgl()) { hinweis("Dieser Browser kann kein 3D (WebGL)."); return false; }
      hinweis("3D-Welt wird geladen …");
      const k = await schluessel();
      if (!k.an || !k.token) {
        hinweis(k.netz ? "Friday ist gerade nicht erreichbar." : "Für die 3D-Welt brauche ich deinen Cesium-Schlüssel. Trag ihn im Fenster Verbindungen ein (Karte „Cesium 3D-Welt“).",
          k.netz ? null : { text: "Verbindungen öffnen", tun: () => { close(); window.openDienste?.(); } });
        return false;
      }
      wahl = k.gebaeude || "osm";
      let C;
      try { C = await ladeCesium(); } catch { hinweis("Die 3D-Bibliothek (Cesium) lässt sich gerade nicht laden. Hat das Gerät Internet?"); return false; }
      if (!offen) return false;
      C.Ion.defaultAccessToken = k.token;
      const h = handy();
      // Gelände: schlägt es fehl (Schlüssel ohne Gelände-Recht, Netz), bliebe die Erde schwarz → dann flache Erde mit Bild.
      const gelaende = C.Terrain.fromWorldTerrain({ requestVertexNormals: true, requestWaterMask: !h });
      gelaende.errorEvent.addEventListener((err) => {
        console.warn("3D-Welt Gelände:", err);
        try { if (viewer) { viewer.terrainProvider = new C.EllipsoidTerrainProvider(); viewer.scene.requestRender(); } } catch { /* egal */ }
        hinweis("Das 3D-Gelände lädt gerade nicht, ich zeige die Erde flach. Prüf den Schlüssel unter Verbindungen → Cesium.");
        setTimeout(() => hinweis(""), 7000);
      });
      try {
        viewer = new C.Viewer("welt3d-karte", {
          baseLayer: C.ImageryLayer.fromProviderAsync(C.IonImageryProvider.fromAssetId(3)), // Satellit mit Ortsnamen
          terrain: gelaende,
          animation: false, timeline: false, baseLayerPicker: false, geocoder: false, homeButton: false, sceneModePicker: false,
          navigationHelpButton: false, fullscreenButton: false, infoBox: false, selectionIndicator: false, vrButton: false,
          creditContainer: $(".w3-quelle"), requestRenderMode: true, maximumRenderTimeChange: Infinity, msaaSamples: h ? 1 : 4,
        });
      } catch (err) {
        console.warn("3D-Welt:", err);
        hinweis("Die 3D-Welt ließ sich nicht starten. Lade Friday neu und versuch es nochmal.");
        return false;
      }
      const sc = viewer.scene;
      sc.globe.depthTestAgainstTerrain = true;
      sc.globe.enableLighting = false;
      sc.fog.enabled = true;
      if (h) { viewer.resolutionScale = 0.85; sc.globe.maximumScreenSpaceError = 2.5; }
      // v14.1.0: ganz nah ran (bis zur Straßenlaterne) und Punkte antippen
      sc.screenSpaceCameraController.minimumZoomDistance = 2;
      tippenAn();
      // Jede Berührung beendet den Rundflug.
      const stopp = () => rundflugStopp();
      viewer.canvas.addEventListener("pointerdown", stopp, { passive: true });
      viewer.canvas.addEventListener("wheel", stopp, { passive: true });
      viewer.canvas.addEventListener("touchstart", stopp, { passive: true });
      // Startblick: Europa von weit oben.
      viewer.camera.setView({ destination: C.Cartesian3.fromDegrees(10.5, 46, 9000000) });
      hinweis("");
      // v14.1.0: Im Lagezentrum gleich das echte Foto-3D (wie Google Earth) – fällt bei Fehler selbst auf OpenStreetMap zurück
      gebaeudeSetzen(lageModus && wahl !== "aus" ? "google" : wahl);
      return true;
    })();
    const ok = await start;
    start = null;
    return ok;
  }

  function abbauen() {
    rundflugStopp();
    try { viewer?.destroy(); } catch { /* egal */ }
    try { tippHandler?.destroy(); } catch { /* egal */ }
    tippHandler = null; punktEnts = [];
    viewer = null; gebaeude = null; gebaeudeArt = "";
    const k = document.getElementById("welt3d-karte"); if (k) k.innerHTML = "";
    const q = $(".w3-quelle"); if (q) q.innerHTML = "";
  }

  // ---------- Rundflug nach der Landung (stoppt bei Berührung, nach 45 s) ----------
  function rundflugStopp() {
    if (!rundflug) return;
    cancelAnimationFrame(rundflug.raf);
    try { viewer?.camera.lookAtTransform(window.Cesium.Matrix4.IDENTITY); } catch { /* egal */ }
    rundflug = null;
  }
  function rundflugStart(mitte, range, pitch) {
    const C = window.Cesium;
    if (!viewer || !C) return;
    rundflugStopp();
    const t0 = performance.now();
    let heading = viewer.camera.heading;
    const r = { raf: 0 };
    const schritt = (t) => {
      if (!viewer || rundflug !== r) return;
      if (t - t0 > 45000) { rundflugStopp(); return; }
      heading += 0.0009;
      viewer.camera.lookAt(mitte, new C.HeadingPitchRange(heading, pitch, range));
      viewer.scene.requestRender();
      r.raf = requestAnimationFrame(schritt);
    };
    rundflug = r;
    r.raf = requestAnimationFrame(schritt);
  }

  // ---------- Hinfliegen ----------
  async function fliege(ziel) {
    const C = window.Cesium;
    if (!viewer || !C) { warteFlug = ziel; return; }
    rundflugStopp();
    const lat = +ziel.lat, lon = +ziel.lon, radius = Math.max(ziel.nah ? 30 : 150, Math.min(2500000, +ziel.radius || 1500));
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
    ortName(ziel.name || "");
    let hoehe = 0;
    if (radius < 60000) {
      try {
        const [c] = await C.sampleTerrainMostDetailed(viewer.terrainProvider, [C.Cartographic.fromDegrees(lon, lat)]);
        hoehe = Number.isFinite(c?.height) ? c.height : 0;
      } catch { /* ohne Höhe weiter */ }
    }
    if (!viewer) return;
    const mitte = C.Cartesian3.fromDegrees(lon, lat, hoehe);
    const range = ziel.nah ? Math.max(60, radius * 1.6) : Math.min(8000000, Math.max(450, radius * 2.3)); // v10.6.0: Bauplatz nah zeigen
    const pitch = C.Math.toRadians(radius > 300000 ? -80 : radius > 40000 ? -55 : radius > 3000 ? -38 : -28);
    viewer.camera.flyToBoundingSphere(new C.BoundingSphere(mitte, 1), {
      offset: new C.HeadingPitchRange(C.Math.toRadians(20), pitch, range),
      duration: 3.2,
      complete: () => { if (radius <= 40000) rundflugStart(mitte, range, pitch); },
    });
  }

  // ---------- Öffnen / Schließen ----------
  async function open(ziel) {
    bauen();
    const box = document.getElementById("welt3d");
    offen = true;
    box.classList.remove("hidden");
    document.documentElement.classList.add("welt3d-offen");
    if (ziel) warteFlug = ziel;
    if (ziel?.lage) lageModus = true;
    box.classList.toggle("lage", lageModus);
    const ok = await aufbauen();
    if (!ok || !offen) return;
    if (warteFlug) { const z = warteFlug; warteFlug = null; fliege(z); }
    punkteZeichnen();
    if (lageModus && gebaeudeArt !== "google" && wahl !== "aus") gebaeudeSetzen("google");
    if (lageModus && !punkte.length) { tipp("Zum Bauen: tipp zwei Stellen an (A und B), dann sag zum Beispiel „Friday, spann hier eine Brücke drüber“ oder „bau eine Gondel dazwischen“."); setTimeout(() => tipp(""), 16000); }
  }
  function close() {
    offen = false; warteFlug = null; versteckt = { ids: [], polygone: [] }; lageModus = false; punkte = [];
    try { window.FridayGeobau?.weg?.({ still: true }); } catch { /* egal */ }
    document.getElementById("welt3d")?.classList.add("hidden");
    document.documentElement.classList.remove("welt3d-offen");
    ortName(""); hinweis("");
    abbauen();
  }

  function gebaeudeBefehl(art) {
    if (art === "holo") { holo = true; if (gebaeudeArt !== "osm") gebaeudeSetzen("osm"); else stilAnwenden(); return; }
    if (art === "echt") { holo = false; if (gebaeudeArt !== "osm") gebaeudeSetzen("osm"); else stilAnwenden(); return; }
    if (["osm", "google", "aus"].includes(art)) gebaeudeSetzen(art);
  }

  // Aktionen aus Fridays Antworten (siehe server/src/welt3d.js).
  function aktionen(liste = []) {
    const a = (liste || []).filter((x) => typeof x === "string");
    if (a.includes("verbindungen")) window.openDienste?.();
    if (a.includes("welt3d_aus")) { if (offen) close(); return; }
    // v14.1.0: aus dem Lagezentrum heraus (bleibt darunter offen, ✕ führt zurück zum Globus)
    if (a.includes("welt3d_lage")) { lageModus = true; try { if (!window.FridayLage?.offen?.()) window.FridayLage?.open?.(); } catch { /* egal */ } }
    // v15.3.0: Bau-Befehl aus der Detailkarte des Lagezentrums → 3D-Welt gehört zum Lagezentrum
    try { if (!offen && window.FridayLage?.offen?.()) lageModus = true; } catch { /* egal */ }
    if (a.includes("welt3d_punkte_aus")) { punkte = []; punkteZeichnen(); }
    if (a.includes("welt3d_punkt") && offen) punktMitte();
    const ort = a.find((x) => x.startsWith("welt3d_ort:"));
    if (ort) {
      const [lat, lon, radius, ...name] = ort.slice(11).split("|");
      open({ lat: Number(lat), lon: Number(lon), radius: Number(radius), name: name.join("|") });
    } else if (a.includes("welt3d")) open();
    if (a.includes("geobau_planer")) { tipp("Flieg zu einer Stelle und sag: „Friday, bau mir hier eine Brücke“ – oder „reiß das weg und bau hier ein Hochhaus mit 30 Etagen“. „Hier“ ist die Mitte des Bildes."); setTimeout(() => tipp(""), 20000); }
    const g = a.find((x) => x.startsWith("welt3d_gebaeude:"));
    if (g && offen) gebaeudeBefehl(g.slice(16));
  }

  // Esc / „Friday, schließen“ (schickt Esc): zuerst die 3D-Welt zu, sonst nichts anderes.
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && offen) { e.stopImmediatePropagation(); e.preventDefault(); close(); }
  }, true);

  window.FridayWelt3d = { open: (z) => open(z && typeof z === "object" ? z : undefined), close, punkte: () => punkte.map(({ lat, lon, h }) => ({ lat, lon, hoehe: h })), punktSetzen: (p) => punktSetzen(p && { lat: +p.lat, lon: +p.lon, h: Number.isFinite(+p.h) ? +p.h : null }), punkteLoeschen, lage: () => lageModus, offen: () => offen, fliege: (z) => open(z), aktionen, gebaeude: gebaeudeBefehl, _viewer: () => viewer, blick, verstecke, tipp, rundflugStopp, fotoWelt, fotoHoehe, _gebaeudeArt: () => gebaeudeArt };
})();
