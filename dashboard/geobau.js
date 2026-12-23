// F.R.Ai.D.A.Y Geo-Bau (v10.1.0): Friday baut direkt in der 3D-Karte.
// „Friday, bau mir hier eine Brücke“ / „reiß das IKEA weg und bau hier ein Hochhaus mit 30 Etagen“ / „reiß das weg“.
// Der Server analysiert die Stelle mit echten Geodaten (server/src/geobau.js) und liefert einen Bauplan.
// Hier wird daraus ein echtes 3D-Modell (glTF, im Browser erzeugt) und Schritt für Schritt an die Stelle in
// Cesium gesetzt. Abgerissene Gebäude verschwinden. Rechts: Lage, Kennzahlen, Skizze, Knopf „Bauschritte“.
(() => {
  "use strict";
  const F = () => window.Friday || {};
  const W3 = () => window.FridayWelt3d;
  const handy = () => { try { return !!window.FridayLeistung?.istHandy?.(); } catch { return false; } };
  const esc = (s) => (F().escapeHtml ? F().escapeHtml(String(s ?? "")) : String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])));

  const css = `
  #geobau { position: fixed; z-index: 61; top: calc(64px + env(safe-area-inset-top, 0px)); right: 14px; width: min(380px, calc(100vw - 28px)); max-height: calc(100vh - 110px); overflow: auto;
    border-radius: 18px; border: 1px solid color-mix(in srgb, var(--cyan, #ff8a1e) 55%, transparent); background: linear-gradient(160deg, rgba(26, 14, 4, .9), rgba(6, 4, 2, .94));
    box-shadow: 0 0 28px color-mix(in srgb, var(--cyan, #ff8a1e) 30%, transparent); color: #f3ece4; font: 14px/1.4 system-ui, sans-serif; padding: 14px 16px 16px; -webkit-backdrop-filter: blur(12px); backdrop-filter: blur(12px); }
  #geobau.hidden { display: none; }
  #geobau .gb-kopf { display: flex; align-items: center; gap: 10px; }
  #geobau .gb-titel { flex: 1; font-weight: 700; font-size: 16px; }
  #geobau .gb-mini { font: 600 10px/1 system-ui, sans-serif; letter-spacing: .2em; color: var(--cyan, #ff8a1e); text-shadow: 0 0 8px var(--cyan, #ff8a1e); margin-bottom: 6px; }
  #geobau .gb-zu { width: 30px; height: 30px; border-radius: 50%; border: 1px solid color-mix(in srgb, var(--cyan, #ff8a1e) 50%, transparent); background: transparent; color: inherit; cursor: pointer; }
  #geobau .gb-ort { opacity: .7; font-size: 12px; margin: 2px 0 10px; }
  #geobau .gb-schritte { list-style: none; margin: 0 0 8px; padding: 0; font-size: 13px; }
  #geobau .gb-schritte li { padding: 3px 0 3px 22px; position: relative; opacity: .85; }
  #geobau .gb-schritte li::before { content: "✓"; position: absolute; left: 2px; color: #4dffa6; }
  #geobau .gb-schritte li.jetzt::before { content: "◌"; color: var(--cyan, #ff8a1e); animation: gb-dreh 1s linear infinite; display: inline-block; }
  @keyframes gb-dreh { to { transform: rotate(360deg); } }
  #geobau .gb-balken { height: 3px; border-radius: 2px; background: rgba(255,255,255,.08); overflow: hidden; margin: 6px 0 10px; }
  #geobau .gb-balken i { display: block; height: 100%; width: 30%; background: var(--cyan, #ff8a1e); box-shadow: 0 0 8px var(--cyan, #ff8a1e); animation: gb-lauf 1.3s ease-in-out infinite; }
  @keyframes gb-lauf { from { transform: translateX(-100%); } to { transform: translateX(330%); } }
  #geobau .gb-werte { display: grid; grid-template-columns: 1fr 1fr; grid-auto-flow: dense; gap: 8px; margin: 10px 0; }
  #geobau .gb-wert { border: 1px solid rgba(255, 170, 90, .18); border-radius: 12px; padding: 8px 10px; background: rgba(255, 140, 40, .05); }
  #geobau .gb-wert b { display: block; font-size: 15px; color: #fff; }
  #geobau .gb-wert span { font: 600 10px/1.2 system-ui, sans-serif; letter-spacing: .08em; text-transform: uppercase; color: #d9b48a; }
  #geobau .gb-wert.gross { grid-column: span 2; }
  #geobau .gb-skizze { width: 100%; border-radius: 12px; border: 1px solid rgba(80, 160, 255, .3); cursor: zoom-in; display: block; margin: 8px 0; background: #081420; }
  #geobau .gb-knoepfe { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
  #geobau .gb-knoepfe button { flex: 1 1 auto; min-height: 38px; border-radius: 19px; border: 1px solid color-mix(in srgb, var(--cyan, #ff8a1e) 55%, transparent); background: rgba(255, 140, 40, .12); color: inherit; font: 600 13px system-ui, sans-serif; cursor: pointer; padding: 0 12px; }
  #geobau .gb-quelle { font-size: 10.5px; opacity: .55; margin-top: 10px; }
  #geobau .gb-fehler { color: #ffb0a0; }
  #geobau-gross { position: fixed; inset: 0; z-index: 75; background: rgba(0,0,0,.86); display: grid; place-items: center; padding: 16px; cursor: zoom-out; }
  #geobau-gross img { max-width: 100%; max-height: 100%; border-radius: 12px; }
  @media (max-width: 900px) {
    #geobau { top: auto; bottom: calc(10px + env(safe-area-inset-bottom, 0px)); right: 10px; left: 10px; width: auto; max-height: 46vh; }
  }`;

  let box = null;
  function bauen() {
    if (box) return box;
    const st = document.createElement("style"); st.textContent = css; document.head.append(st);
    box = document.createElement("div"); box.id = "geobau"; box.className = "hidden"; box.setAttribute("role", "region"); box.setAttribute("aria-label", "Friday baut auf der Karte");
    document.body.append(box);
    return box;
  }

  // ---------- Zustand ----------
  let lauf = 0, aktuell = null; // { id, ergebnis, modelle[], entities[] }
  const warte = (ms) => new Promise((r) => setTimeout(r, ms));

  function zeigeLaden(job) {
    bauen().classList.remove("hidden");
    const art = job?.art === "bruecke" ? "BRÜCKE" : job?.art === "abriss" ? "ABRISS" : "HOCHHAUS";
    const s = job?.schritte || [];
    box.innerHTML = `<div class="gb-mini">◆ FRIDAY BAUT HIER · ${art}</div>
      <div class="gb-kopf"><div class="gb-titel">Lage-Analyse</div><button class="gb-zu" type="button" aria-label="Schließen">✕</button></div>
      <div class="gb-balken"><i></i></div>
      <ul class="gb-schritte">${s.map((x, i) => `<li class="${i === s.length - 1 ? "jetzt" : ""}">${esc(x.text)}</li>`).join("") || `<li class="jetzt">Schaue mir die Stelle an</li>`}</ul>`;
    box.querySelector(".gb-zu").onclick = () => weg();
  }

  function zeigeFehler(text) {
    bauen().classList.remove("hidden");
    box.innerHTML = `<div class="gb-mini">◆ FRIDAY BAUT HIER</div><div class="gb-kopf"><div class="gb-titel">Geht hier nicht</div><button class="gb-zu" type="button" aria-label="Schließen">✕</button></div><p class="gb-fehler">${esc(text)}</p>`;
    box.querySelector(".gb-zu").onclick = () => weg();
  }

  async function skizzeUrl(id) {
    try { const r = await F().api(`/api/geobau/${id}/skizze`); if (!r.ok) return null; return URL.createObjectURL(await r.blob()); } catch { return null; }
  }

  function zeigeErgebnis(job, skizze) {
    const e = job.ergebnis;
    bauen().classList.remove("hidden");
    const art = e.art === "bruecke" ? "BRÜCKE" : e.art === "abriss" ? "ABRISS" : "HOCHHAUS";
    const lageZeilen = [];
    if (e.lage?.gewaesser) {
            if (e.lage.schiff) lageZeilen.push(["Schifffahrt", e.lage.schiff.klasse ? `Klasse ${e.lage.schiff.klasse} · ${e.lage.schiff.schiff}` : e.lage.schiff.schiff]);
      if (e.lage.pegel?.wert != null) lageZeilen.push(["Pegel", `${e.lage.pegel.name}: ${e.lage.pegel.wert} ${e.lage.pegel.einheit}`]);
      if (e.lage.bruecken?.[0]) lageZeilen.push(["Nächste Brücke", `${e.lage.bruecken[0].name || e.lage.bruecken[0].art} · ${e.lage.bruecken[0].d} m`]);
    }
    const kz = [...lageZeilen.map(([label, wert]) => ({ label, wert, lage: true })), ...(e.kennzahlen || [])];
    box.innerHTML = `<div class="gb-mini">◆ FRIDAY BAUT HIER · ${art}</div>
      <div class="gb-kopf"><div class="gb-titel">${esc(e.titel || "")}</div><button class="gb-zu" type="button" aria-label="Schließen">✕</button></div>
      <div class="gb-ort">${esc(e.ort?.name || "")}</div>
      <div class="gb-werte">${kz.map((k) => `<div class="gb-wert ${String(k.wert).length > 26 ? "gross" : ""}"><span>${esc(k.label)}</span><b>${esc(k.wert)}</b></div>`).join("")}</div>
      ${skizze ? `<img class="gb-skizze" alt="Skizze" src="${skizze}">` : ""}
      <div class="gb-knoepfe">
        ${e.werkstattId ? `<button type="button" data-k="werkstatt">🛠 Bauschritte</button>` : ""}
        ${skizze ? `<button type="button" data-k="skizze">✏️ Skizze groß</button>` : ""}
        <button type="button" data-k="nochmal">🔄 Nochmal ansehen</button>
        <button type="button" data-k="weg">✕ Entfernen</button>
      </div>
      <div class="gb-quelle">Daten: ${esc((e.quellen || []).join(", "))}</div>`;
    box.querySelector(".gb-zu").onclick = () => weg();
    box.querySelectorAll("[data-k]").forEach((b) => b.addEventListener("click", () => {
      const k = b.dataset.k;
      if (k === "weg") weg();
      if (k === "werkstatt") werkstatt();
      if (k === "nochmal") hinfliegen(e);
      if (k === "skizze") gross(skizze);
    }));
    box.querySelector(".gb-skizze")?.addEventListener("click", () => gross(skizze));
  }

  function gross(url) {
    if (!url) return;
    const d = document.createElement("div"); d.id = "geobau-gross"; d.innerHTML = `<img alt="Skizze" src="${url}">`;
    d.addEventListener("click", () => d.remove());
    document.body.append(d);
  }

  // ---------- 3D-Modell aus dem Bauplan (glTF/GLB im Browser) ----------
  const COLORS = { cyan: 0x4fd8ff, weiss: 0xf2f6ff, rot: 0xd8453a, orange: 0xff8a1e, gelb: 0xffd84d, gruen: 0x4d9a66, blau: 0x3d7dff, lila: 0xb57bff, grau: 0x9aa4b2, schwarz: 0x2a2f38, glas: 0x8fc8e8, chrom: 0xd8e2ee, braun: 0x8a6440, hellorange: 0xffc078, alu: 0xcfd6de, gummi: 0x26282c };
  const MATS = {
    stahl_rot: [0xb8432b, 0.6, 0.45], stahl_weiss: [0xf0f0ee, 0.5, 0.4], stahl_grau: [0x868d95, 0.7, 0.45], stahl_gruen: [0x3e6a4a, 0.5, 0.5],
    beton: [0xb3aea4, 0, 0.9], beton_hell: [0xd4d0c6, 0, 0.85], asphalt: [0x303236, 0, 0.95], markierung: [0xf4f4f0, 0, 0.8], seil: [0xc9d1da, 0.9, 0.3], edelstahl: [0xd0d6dc, 0.9, 0.25],
    metall_schwarz: [0x25272b, 0.6, 0.5], licht: [0xfff2b0, 0, 0.4], holz_dunkel: [0x6b4a2e, 0, 0.8], schotter: [0x8a857c, 0, 1], stein: [0xa59d8f, 0, 0.9], alu: [0xc9ced4, 0.85, 0.3],
  };
  function materialVon(p) {
    if (p.farbe === "glas") return { key: "glas", farbe: 0x86bfe0, metall: 0.1, rau: 0.05, alpha: 0.55 };
    const m = MATS[p.mat];
    if (m) return { key: p.mat, farbe: m[0], metall: m[1], rau: m[2], alpha: 1, leuchten: p.mat === "licht" };
    return { key: `f_${p.farbe}`, farbe: COLORS[p.farbe] ?? 0x9aa4b2, metall: 0.1, rau: 0.7, alpha: 1 };
  }
  function geometrie(THREE, p) {
    const v = (a, i, d) => (Array.isArray(a) && Number.isFinite(a[i]) ? Math.max(0.005, a[i]) : d);
    let geo = null, pos = p.pos || [0, 0, 0];
    if (p.form === "box") geo = new THREE.BoxGeometry(v(p.groesse, 0, 1), v(p.groesse, 1, 1), v(p.groesse, 2, 1));
    else if (p.form === "kugel") geo = new THREE.SphereGeometry(p.radius || 0.5, 12, 8);
    else if (p.form === "zylinder") {
      const r1 = Math.max(0.002, Number(p.radius) || 0.3), r2 = Number.isFinite(p.radius2) ? Math.max(0, p.radius2) : r1;
      geo = new THREE.CylinderGeometry(r2, r1, p.hoehe || 1, 14);
      if (p.achse === "x") geo.rotateZ(Math.PI / 2);
      if (p.achse === "z") geo.rotateX(Math.PI / 2);
    } else if (p.form === "rohr" && Array.isArray(p.punkte) && p.punkte.length >= 2) {
      const path = new THREE.CurvePath();
      for (let i = 1; i < p.punkte.length; i++) path.add(new THREE.LineCurve3(new THREE.Vector3(...p.punkte[i - 1]), new THREE.Vector3(...p.punkte[i])));
      geo = new THREE.TubeGeometry(path, Math.max(2, Math.min(80, (p.punkte.length - 1) * 2)), Math.max(0.02, (p.dicke || 0.05) / 2), 6, false);
      pos = [0, 0, 0];
    } else if (p.form === "profil") {
      const pts = (p.punkte2d || []).filter((q) => Array.isArray(q) && Number.isFinite(q[0]) && Number.isFinite(q[1]));
      if (pts.length < 3) return null;
      const breite = Math.max(0.02, Number(p.breite) || 1);
      geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: breite, bevelEnabled: false });
      geo.translate(0, 0, -breite / 2);
      pos = [0, 0, Array.isArray(p.pos) && Number.isFinite(p.pos[2]) ? p.pos[2] : 0];
    } else if (p.form === "flaeche") {
      const pts = (p.punkte2d || []).filter((q) => Array.isArray(q) && Number.isFinite(q[0]) && Number.isFinite(q[1]));
      if (pts.length < 3) return null;
      const d = Math.max(0.01, Number(p.dicke) || 0.1);
      geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z))), { depth: d, bevelEnabled: false });
      geo.translate(0, 0, -d / 2); geo.rotateX(-Math.PI / 2);
    }
    if (!geo) return null;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    if (Array.isArray(p.drehung)) q.setFromEuler(new THREE.Euler(...p.drehung.map((d) => (Number(d) || 0) * Math.PI / 180)));
    const sk = Array.isArray(p.skala) && p.skala.length === 3 && p.skala.every((k) => Number.isFinite(k) && k > 0) ? new THREE.Vector3(...p.skala) : new THREE.Vector3(1, 1, 1);
    m.compose(new THREE.Vector3(...pos), q, sk);
    geo.applyMatrix4(m);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    return geo;
  }

  /** Teile → GLB (ArrayBuffer). Koordinaten gleich in Ost/Nord/Oben um den Ursprung (achse = Kompassrichtung der Plan-X-Achse). */
  function glb(teile, achse) {
    const THREE = window.THREE;
    const b = (achse || 0) * Math.PI / 180, sb = Math.sin(b), cb = Math.cos(b);
    const gruppen = new Map();
    for (const p of teile) {
      const geo = geometrie(THREE, p);
      if (!geo) continue;
      const mat = materialVon(p);
      const g = gruppen.get(mat.key) || { mat, pos: [], nor: [], idx: [], n: 0 };
      const P = geo.attributes.position, N = geo.attributes.normal;
      for (let i = 0; i < P.count; i++) {
        const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
        g.pos.push(x * sb + z * cb, x * cb - z * sb, y); // Ost, Nord, Oben
        const nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i);
        g.nor.push(nx * sb + nz * cb, nx * cb - nz * sb, ny);
      }
      if (geo.index) for (let i = 0; i < geo.index.count; i++) g.idx.push(g.n + geo.index.getX(i));
      else for (let i = 0; i < P.count; i++) g.idx.push(g.n + i);
      g.n += P.count;
      gruppen.set(mat.key, g);
      geo.dispose();
    }
    if (!gruppen.size) return null;
    const json = { asset: { version: "2.0", generator: "F.R.Ai.D.A.Y Geo-Bau" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: [] }], materials: [], accessors: [], bufferViews: [], buffers: [{ byteLength: 0 }] };
    const stuecke = [];
    let laenge = 0;
    const ansicht = (arr, target) => {
      const buf = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
      json.bufferViews.push({ buffer: 0, byteOffset: laenge, byteLength: buf.byteLength, target });
      stuecke.push(buf); laenge += buf.byteLength;
      const pad = (4 - (laenge % 4)) % 4; if (pad) { stuecke.push(new Uint8Array(pad)); laenge += pad; }
      return json.bufferViews.length - 1;
    };
    for (const g of gruppen.values()) {
      const pos = new Float32Array(g.pos), nor = new Float32Array(g.nor), idx = new Uint32Array(g.idx);
      const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], pos[i + k]); max[k] = Math.max(max[k], pos[i + k]); }
      const a0 = json.accessors.push({ bufferView: ansicht(pos, 34962), componentType: 5126, count: pos.length / 3, type: "VEC3", min, max }) - 1;
      const a1 = json.accessors.push({ bufferView: ansicht(nor, 34962), componentType: 5126, count: nor.length / 3, type: "VEC3" }) - 1;
      const a2 = json.accessors.push({ bufferView: ansicht(idx, 34963), componentType: 5125, count: idx.length, type: "SCALAR" }) - 1;
      const c = g.mat.farbe, lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      const m = { pbrMetallicRoughness: { baseColorFactor: [lin((c >> 16) & 255), lin((c >> 8) & 255), lin(c & 255), g.mat.alpha], metallicFactor: g.mat.metall, roughnessFactor: g.mat.rau }, doubleSided: true };
      if (g.mat.alpha < 1) m.alphaMode = "BLEND";
      if (g.mat.leuchten) m.emissiveFactor = [1, 0.9, 0.55];
      json.materials.push(m);
      json.meshes[0].primitives.push({ attributes: { POSITION: a0, NORMAL: a1 }, indices: a2, material: json.materials.length - 1 });
    }
    json.buffers[0].byteLength = laenge;
    const enc = new TextEncoder();
    let js = enc.encode(JSON.stringify(json));
    const jpad = (4 - (js.byteLength % 4)) % 4;
    if (jpad) { const t = new Uint8Array(js.byteLength + jpad); t.set(js); t.fill(0x20, js.byteLength); js = t; }
    const total = 12 + 8 + js.byteLength + 8 + laenge;
    const out = new ArrayBuffer(total), dv = new DataView(out), u8 = new Uint8Array(out);
    dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true);
    dv.setUint32(12, js.byteLength, true); dv.setUint32(16, 0x4e4f534a, true); u8.set(js, 20);
    let o = 20 + js.byteLength;
    dv.setUint32(o, laenge, true); dv.setUint32(o + 4, 0x004e4942, true); o += 8;
    for (const s of stuecke) { u8.set(s, o); o += s.byteLength; }
    return out;
  }
  window.FridayGeobauGlb = glb; // für Tests

  async function viewerBereit(ms = 20000) {
    const t0 = performance.now();
    while (performance.now() - t0 < ms) {
      const v = W3()?._viewer?.();
      if (v && window.Cesium && !v.isDestroyed?.()) return v;
      await warte(250);
    }
    return null;
  }

  async function bodenHoehe(v, lat, lon, ersatz) {
    const C = window.Cesium;
    if (v.terrainProvider instanceof C.EllipsoidTerrainProvider) return 0; // Gelände lädt nicht → flache Erde, Modell auf 0
    try {
      const [c] = await C.sampleTerrainMostDetailed(v.terrainProvider, [C.Cartographic.fromDegrees(lon, lat)]);
      if (Number.isFinite(c?.height)) return c.height;
    } catch { /* weiter */ }
    return Number.isFinite(ersatz) ? ersatz : 0;
  }

  function hinfliegen(e) {
    const k = e.karte;
    W3()?.fliege({ lat: k.lat, lon: k.lon, radius: k.radius || 300, name: e.titel || "" });
  }

  async function aufbauen(e, nr) {
    const C = window.Cesium, v = await viewerBereit();
    if (!v || nr !== lauf) return;
    const k = e.karte;
    if (k.abriss?.length) W3()?.verstecke(k.abriss);
    const h = await bodenHoehe(v, k.lat, k.lon, e.art === "bruecke" ? k.wasserHoehe : null);
    if (nr !== lauf) return;
    const mm = C.Transforms.eastNorthUpToFixedFrame(C.Cartesian3.fromDegrees(k.lon, k.lat, h));
    // Überblick: Flussbreite / Abriss-Umrisse
    const ents = aktuell.entities;
    if (e.art === "bruecke" && k.ufer?.length === 2) {
      ents.push(v.entities.add({ polyline: { positions: C.Cartesian3.fromDegreesArrayHeights([k.ufer[0].lon, k.ufer[0].lat, h + 0.4, k.ufer[1].lon, k.ufer[1].lat, h + 0.4]), width: 3, material: new C.PolylineDashMaterialProperty({ color: C.Color.fromCssColorString("#4aa3ff") }) } }));
    }
    for (const g of k.abriss || []) {
      if (!g.polygon?.length) continue;
      ents.push(v.entities.add({ polyline: { positions: C.Cartesian3.fromDegreesArrayHeights([...g.polygon, g.polygon[0]].flatMap(([la, lo]) => [lo, la, h + 0.6])), width: 2.5, material: C.Color.fromCssColorString("#ff5a4a") } }));
    }
    const titelHoehe = e.art === "hochhaus" ? (e.werte?.hoehe || 60) + 12 : e.art === "bruecke" ? (e.werte?.deck || 8) + 30 : 25;
    ents.push(v.entities.add({ position: C.Cartesian3.fromDegrees(k.lon, k.lat, h + titelHoehe), label: { text: e.art === "bruecke" ? `${e.werte.typName} · ${e.werte.spannweite} m` : e.art === "hochhaus" ? `${e.werte.etagen} Etagen · ${String(e.werte.hoehe).replace(".", ",")} m` : "Abriss", font: "600 15px system-ui", fillColor: C.Color.WHITE, outlineColor: C.Color.BLACK, outlineWidth: 3, style: C.LabelStyle.FILL_AND_OUTLINE, showBackground: true, backgroundColor: C.Color.fromCssColorString("rgba(20,10,2,0.7)"), pixelOffset: new C.Cartesian2(0, -10), disableDepthTestDistance: Number.POSITIVE_INFINITY } }));
    v.scene.requestRender();
    // Schritt für Schritt aufbauen (ohne Gelände: das echte Gelände ist ja da)
    const schritte = (e.schritte || []).map((s) => ({ ...s, teile: (s.teile || []).filter((t) => !t.umgebung && !t.unterirdisch) })).filter((s) => s.teile.length);
    const pause = handy() ? 500 : 900;
    for (const s of schritte) {
      if (nr !== lauf || !W3()?.offen?.()) return;
      const daten = glb(s.teile, k.achse);
      if (!daten) continue;
      const url = URL.createObjectURL(new Blob([daten], { type: "model/gltf-binary" }));
      try {
        const m = await C.Model.fromGltfAsync({ url, modelMatrix: mm, upAxis: C.Axis.Z, forwardAxis: C.Axis.X, shadows: handy() ? C.ShadowMode.DISABLED : C.ShadowMode.ENABLED });
        if (nr !== lauf || v.isDestroyed()) { URL.revokeObjectURL(url); return; }
        v.scene.primitives.add(m);
        aktuell.modelle.push({ m, url });
        v.scene.requestRender();
      } catch (err) { console.warn("Geo-Bau Modell:", err); URL.revokeObjectURL(url); }
      await warte(pause);
    }
  }

  async function start(id) {
    const nr = ++lauf;
    weg({ still: true, behalteLauf: true });
    aktuell = { id, ergebnis: null, modelle: [], entities: [] };
    zeigeLaden({ schritte: [] });
    const t0 = Date.now();
    let job = null;
    while (nr === lauf && Date.now() - t0 < 90000) {
      try { const r = await F().api(`/api/geobau/${id}`); job = r.ok ? await r.json() : null; } catch { job = null; }
      if (!job) { await warte(1000); continue; }
      if (job.status !== "laeuft") break;
      zeigeLaden(job);
      await warte(700);
    }
    if (nr !== lauf) return;
    if (!job || job.status === "laeuft") { zeigeFehler("Die Analyse dauert zu lange. Versuch es gleich nochmal."); return; }
    if (job.status === "fehler") { zeigeFehler(job.fehler); F().say?.(job.fehler); return; }
    const e = job.ergebnis;
    aktuell.ergebnis = e;
    const skizze = e.hatSkizze ? await skizzeUrl(id) : null;
    aktuell.skizze = skizze;
    zeigeErgebnis(job, skizze);
    hinfliegen(e);
    aufbauen(e, nr).catch((err) => console.warn("Geo-Bau:", err));
    if (e.sprechen) F().say?.(e.sprechen);
  }

  function weg({ still = false, behalteLauf = false } = {}) {
    if (!behalteLauf) lauf++;
    const v = W3()?._viewer?.();
    if (aktuell) {
      for (const { m, url } of aktuell.modelle) { try { if (v && !v.isDestroyed()) v.scene.primitives.remove(m); } catch { /* egal */ } URL.revokeObjectURL(url); }
      for (const en of aktuell.entities) { try { v?.entities.remove(en); } catch { /* egal */ } }
      if (aktuell.skizze) URL.revokeObjectURL(aktuell.skizze);
      aktuell = null;
      try { W3()?.verstecke([]); } catch { /* egal */ }
      try { v?.scene.requestRender(); } catch { /* egal */ }
    }
    if (!behalteLauf) box?.classList.add("hidden");
    void still;
  }

  async function werkstatt() {
    const id = aktuell?.ergebnis?.werkstattId;
    if (!id || !window.FridayWerkstatt) return;
    try {
      const r = await F().api(`/api/werkstatt/job/${id}`);
      if (!r.ok) return;
      const entry = await r.json();
      W3()?.rundflugStopp?.();
      document.documentElement.classList.add("geobau-werkstatt");
      box?.classList.add("hidden");
      window.FridayWerkstatt.play(entry);
      const wb = document.getElementById("werkstatt");
      if (wb) {
        const ob = new MutationObserver(() => {
          if (wb.classList.contains("hidden")) { ob.disconnect(); document.documentElement.classList.remove("geobau-werkstatt"); if (aktuell) box?.classList.remove("hidden"); }
        });
        ob.observe(wb, { attributes: true, attributeFilter: ["class"] });
      }
    } catch { /* egal */ }
  }

  // Aktionen aus Fridays Antworten
  function aktionen(liste = []) {
    const a = (liste || []).filter((x) => typeof x === "string");
    const g = a.find((x) => /^geobau:\d+$/.test(x));
    if (g) { start(Number(g.slice(7))); return; }
    if (a.includes("geobau_weg")) weg();
    if (a.includes("geobau_werkstatt")) werkstatt();
  }

  window.FridayGeobau = { aktionen, start, weg, werkstatt, glb };
})();
