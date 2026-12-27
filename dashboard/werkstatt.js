// F.R.Ai.D.A.Y Werkstatt: baut einen 3D-Bauplan Schritt für Schritt als Hologramm auf und erklärt ihn.
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const { api, say, escapeHtml } = window.Friday;
  const box = $("werkstatt");
  if (!box || !window.THREE) return;
  const THREE = window.THREE;

  const COLORS = { cyan: 0x4fd8ff, weiss: 0xf2f6ff, rot: 0xff4d5e, orange: 0xff8a1e, gelb: 0xffd84d, gruen: 0x4dffa6, blau: 0x3d7dff, lila: 0xb57bff, grau: 0x9aa4b2, schwarz: 0x2a2f38, glas: 0x9fe8ff, chrom: 0xd8e2ee, braun: 0xc08850, hellorange: 0xffc078,
    // v1.207.0: Werkstoffe (im Hologramm als Farbton, in "Massiv" als echtes Material)
    alu: 0xcfe3f5, titan: 0xa9b8c9, kupfer: 0xff9a5c, gummi: 0x5a6270, solar: 0x3d7dff, ziegel: 0xff6a4d, holz: 0xd7a066 };
  // Hausmodus: wie durchsichtig die Ebenen im Hologramm sind (viele Wände sollen nicht alles überstrahlen).
  const ALPHA = { struktur: 0.05, raeume: 0.1 };
  const EDGE = { struktur: 0.22, raeume: 0.18, moebel: 0.5 };
  let ambient, sun, himmel, boden, umgebung = null, modellObj = null, modellId = "", bauwerk = false;
  let renderer, scene, camera, root, grid, raf = 0, plan = null, built = [], running = 0;
  let wartend = [], innenLicht = null, himmelVorher = null; // v6.0.0: Möbel großer Häuser erst bei Bedarf bauen; Licht im Rundgang
  let solid = (() => { try { return localStorage.getItem("friday_werkstatt_massiv") === "1"; } catch { return false; } })();
  let innen = null; const blickPunkt = new THREE.Vector3(); // v2.6.2: Rundgang (Ich-Perspektive im Raum)
  let zerleger = null, zgDist = 0, zgZeit = 0, zgSchilder = []; // v6.0.0: Zerlegen direkt in der Werkstatt (dashboard/zerleger.js)
  let zoomMax = 80, yaw = 0.7, pitch = 0.42, dist = 9, target = new THREE.Vector3(0, 0.8, 0), autoSpin = true;
  // v16.9.0 – Kevin: „Sichtweise, die baut? So wie im Windpark?“ Beim Hausbau fährt die Kamera zu jedem Bauschritt
  // in eine eigene Sichtweise (Grundriss von oben, Wände von vorn, Dach von hinten, Leitungen von der Seite …).
  let fahrt = null, bauKamera = false, roentgen = false; // roentgen: Massiv kurz aus, damit man die Leitungen in den Wänden sieht

  // ---------- Szene ----------
  function init() {
    if (renderer) return;
    const canvas = $("werkstatt-canvas");
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.localClippingEnabled = true;
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x02060b);
    scene.fog = new THREE.Fog(0x02060b, 14, 46);
    camera = new THREE.PerspectiveCamera(45, 1, 0.05, 200);
    ambient = new THREE.AmbientLight(0xffffff, 0.55);
    scene.add(ambient);
    sun = new THREE.DirectionalLight(0xffffff, 0.9);
    sun.position.set(6, 10, 4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    scene.add(sun, sun.target);
    // v1.207.0: Himmel/Boden-Fülllicht, damit Schattenseiten nicht absaufen (nur "Massiv").
    himmel = new THREE.HemisphereLight(0xdfeaff, 0x2a2118, 0);
    scene.add(himmel);
    // v1.125.0: weicher Schatten unter dem Modell (nur "Massiv").
    boden = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: 0.45 }));
    boden.rotation.x = -Math.PI / 2; boden.position.y = 0.002; boden.receiveShadow = true; boden.scale.setScalar(200);
    scene.add(boden);
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    grid = new THREE.GridHelper(80, 80, 0x4fd8ff, 0x0f5a75);
    grid.material.transparent = true; grid.material.opacity = 0.55;
    scene.add(grid);
    root = new THREE.Group();
    scene.add(root);
    enableOrbit(canvas);
    stil();
    window.addEventListener("resize", resize);
    resize();
  }

  // ---------- v1.125.0: echte Optik ("Massiv") ----------
  // Studio-Umgebung für Spiegelungen auf Lack, Chrom und Glas (selbst gerechnet, keine Datei nötig).
  function studioUmgebung() {
    if (umgebung) return umgebung;
    // v1.175.0: echtes Studio-Licht (HDR-Aufnahme + Softboxen) aus fotostudio.js
    if (window.FridayFoto) {
      umgebung = window.FridayFoto.umgebung(renderer, { hell: false, fertig: (t) => { umgebung = t; if (solid) scene.environment = t; } });
      return umgebung;
    }
    const env = new THREE.Scene();
    const raum = new THREE.Mesh(new THREE.BoxGeometry(20, 10, 20), new THREE.MeshBasicMaterial({ color: 0x2b3038, side: THREE.BackSide }));
    raum.position.y = 4;
    env.add(raum);
    const licht = (w, h, pos, rot, k) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 1, 1).multiplyScalar(k), side: THREE.DoubleSide }));
      m.position.set(...pos); m.rotation.set(...rot); env.add(m);
    };
    licht(12, 4, [0, 8.9, 0], [Math.PI / 2, 0, 0], 4); // Deckenfeld
    licht(6, 3, [-9.9, 4, 0], [0, Math.PI / 2, 0], 3); // Softbox links
    licht(6, 3, [9.9, 4, 2], [0, -Math.PI / 2, 0], 2.2); // Softbox rechts
    licht(10, 1.2, [0, 2.5, -9.9], [0, 0, 0], 2.5); // Lichtstreifen hinten
    licht(20, 1, [0, 0.4, 9.9], [0, Math.PI, 0], 0.9); // Bodenlicht vorne
    const pm = new THREE.PMREMGenerator(renderer);
    umgebung = pm.fromScene(env, 0.035).texture;
    pm.dispose();
    return umgebung;
  }
  function stil() {
    if (!renderer) return;
    renderer.shadowMap.enabled = solid;
    renderer.outputEncoding = solid ? THREE.sRGBEncoding : THREE.LinearEncoding;
    renderer.toneMapping = solid ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
    renderer.toneMappingExposure = 1.05;
    scene.environment = solid ? studioUmgebung() : null;
    ambient.intensity = solid ? 0.18 : 0.55;
    himmel.intensity = solid ? 0.45 : 0;
    sun.intensity = solid ? 1.6 : 0.9;
    boden.visible = solid;
    grid.material.opacity = solid ? 0.3 : 0.55;
    grid.material.needsUpdate = true;
  }
  const lin = (hex) => new THREE.Color(hex).convertSRGBToLinear();
  // Echte Materialien: Lack mit Klarlack, Chrom, getöntes Glas, Gummi.
  function echtesMaterial(name, hex) {
    if (name === "glas") return new THREE.MeshPhysicalMaterial({ color: lin(0x6f8798), metalness: 0, roughness: 0.04, transparent: true, opacity: 0.38, envMapIntensity: 1.6, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false });
    if (name === "chrom") return new THREE.MeshStandardMaterial({ color: lin(0xe8edf2), metalness: 1, roughness: 0.12, envMapIntensity: 1.3 });
    if (name === "schwarz") return new THREE.MeshStandardMaterial({ color: lin(0x17191d), metalness: 0, roughness: 0.82 });
    if (name === "grau") return new THREE.MeshStandardMaterial({ color: lin(0x8d939b), metalness: 0.55, roughness: 0.38 });
    if (name === "braun") return new THREE.MeshStandardMaterial({ color: lin(0x8a5a32), metalness: 0, roughness: 0.6 });
    // v1.207.0: Werkstoffe für Konstruktionen
    if (name === "alu") return new THREE.MeshStandardMaterial({ color: lin(0xc9ced4), metalness: 1, roughness: 0.3, envMapIntensity: 1.2 });
    if (name === "titan") return new THREE.MeshStandardMaterial({ color: lin(0x8e939b), metalness: 1, roughness: 0.24, envMapIntensity: 1.25 });
    if (name === "kupfer") return new THREE.MeshStandardMaterial({ color: lin(0xd08a5e), metalness: 1, roughness: 0.22, envMapIntensity: 1.2 });
    if (name === "gummi") return new THREE.MeshStandardMaterial({ color: lin(0x1d1f23), metalness: 0, roughness: 0.92 });
    if (name === "solar") return new THREE.MeshPhysicalMaterial({ color: lin(0x0f1f4d), metalness: 0.55, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.4 });
    if (name === "ziegel") return new THREE.MeshStandardMaterial({ color: lin(0x7e2e1d), metalness: 0, roughness: 0.78 });
    if (name === "holz") return new THREE.MeshStandardMaterial({ color: lin(0xb7864f), metalness: 0, roughness: 0.74 });
    // Lackfarben: metallic mit Klarlack-Schicht
    return new THREE.MeshPhysicalMaterial({ color: lin(hex), metalness: 0.45, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.1 });
  }

  // ---------- v6.0.0: echte Innenraum-Materialien (Haus: Massiv + Rundgang) ----------
  // Matte Oberflächen (Putz, Parkett, Fliesen, Stoff) statt Lack – sonst spiegeln Wände den Himmel.
  const MATS = {
    putz: { c: 0xf1ede6, r: 0.92 }, fassade: { c: 0xe8e4dc, r: 0.88 }, beton: { c: 0xa9a7a2, r: 0.9, tex: "beton" }, decke: { c: 0xf7f5f1, r: 0.95 },
    parkett: { c: 0xc69563, r: 0.55, tex: "parkett" }, fliesen: { c: 0xdfe1e2, r: 0.35, tex: "fliesen" }, fliesen_wand: { c: 0xf4f5f5, r: 0.25, tex: "fliesen" },
    estrich: { c: 0x9b9a95, r: 0.85 }, stein: { c: 0xc9c4bb, r: 0.6 }, dach: { c: 0x3b3f45, r: 0.8 }, solar: { c: 0x102246, r: 0.18, m: 0.5, env: 1.2 },
    rahmen: { c: 0x3a3e44, r: 0.45, m: 0.3 }, lack: { c: 0xf5f4f1, r: 0.38 }, fuge: { c: 0x8f949a, r: 0.6 }, sockel: { c: 0x2b2d31, r: 0.7 },
    fensterglas: { c: 0xbfd8e6, r: 0.03, glas: 0.22 }, spiegel: { c: 0xdfe7ee, r: 0.02, m: 1, env: 1.6 }, wasser: { c: 0x8fc6dc, r: 0.05, glas: 0.6 },
    stoff: { c: 0x6c7077, r: 1 }, stoff_hell: { c: 0x8a8e95, r: 1 }, stoff_blau: { c: 0x3f5675, r: 1 }, kissen: { c: 0xebe5da, r: 1 }, kissen_akzent: { c: 0xd9773a, r: 1 }, bettwaesche: { c: 0xf4f1ea, r: 0.95 },
    teppich: { c: 0x8c8379, r: 1 }, teppich_hell: { c: 0xd6cfc2, r: 1 }, karton: { c: 0xb08a5a, r: 0.95 },
    holz_hell: { c: 0xc99c6b, r: 0.6, tex: "holz" }, holz_dunkel: { c: 0x5e4029, r: 0.55, tex: "holz" },
    metall_schwarz: { c: 0x1f2124, r: 0.45, m: 0.6 }, chrom: { c: 0xe6eaee, r: 0.12, m: 1, env: 1.2 }, edelstahl: { c: 0xb9bec4, r: 0.28, m: 1 },
    keramik: { c: 0xfafafa, r: 0.12, env: 0.8 }, keramik_matt: { c: 0xece8e1, r: 0.7 }, arbeitsplatte: { c: 0x2c2e31, r: 0.3 }, glaskeramik: { c: 0x0c0d10, r: 0.08, env: 1 },
    tv: { c: 0x07080a, r: 0.06, env: 1 }, pflanze: { c: 0x3d7a3a, r: 0.9 }, lampenschirm: { c: 0xf3e6c8, r: 1, e: 0xffd9a0, ei: 0.6 }, licht: { c: 0xfff3dc, r: 1, e: 0xfff0d6, ei: 1.4 },
    // v7.3.0 Bauwerke (Brücken, Metallpresse)
    asphalt: { c: 0x2c2e31, r: 0.88, tex: "asphalt" }, markierung: { c: 0xf4f4ef, r: 0.55 }, markierung_gelb: { c: 0xf2c418, r: 0.55 }, beton_hell: { c: 0xc9c6bf, r: 0.86, tex: "beton" },
    stahl_rot: { c: 0xb8402c, r: 0.48, m: 0.25, env: 0.6 }, stahl_weiss: { c: 0xeef0f1, r: 0.4, m: 0.15, env: 0.6 }, stahl_gruen: { c: 0x45614c, r: 0.55, m: 0.25, env: 0.5 },
    stahl_grau: { c: 0x6f757c, r: 0.45, m: 0.6, env: 0.6 }, seil: { c: 0x9aa0a6, r: 0.32, m: 0.9, env: 0.9 }, schotter: { c: 0x77716a, r: 1 },
    gras: { c: 0x5d7f3b, r: 0.96 }, fels: { c: 0x575148, r: 0.97 }, erde: { c: 0x5f4b39, r: 1 }, fluss: { c: 0x1b3f4c, r: 0.05, m: 0.1, env: 1.1 },
    maschine_blau: { c: 0x2a4f86, r: 0.4, m: 0.2, env: 0.7 }, maschine_grau: { c: 0x4d535b, r: 0.5, m: 0.35, env: 0.6 }, maschine_gelb: { c: 0xe5ab17, r: 0.42, m: 0.1 },
    granit: { c: 0x8e8c88, r: 0.7, tex: "asphalt" }, asphalt_rot: { c: 0x8a3b2e, r: 0.9 }, gitter: { c: 0x3a3f45, r: 0.5, m: 0.5, glas: 0.55 }, scheibe: { c: 0x0b0d10, r: 0.05, env: 1.2 },
    plane: { c: 0xe7e8ea, r: 0.85 }, rueck: { c: 0xb81e16, r: 0.5, e: 0xff2a1a, ei: 1 },
    hydraulik: { c: 0xb3261e, r: 0.5 }, licht_gruen: { c: 0x3fe07a, r: 0.6, e: 0x3fe07a, ei: 1.2 },
    buch_rot: { c: 0x8e2f2a, r: 0.8 }, buch_blau: { c: 0x2c4a73, r: 0.8 }, buch_gruen: { c: 0x3d5e3a, r: 0.8 }, buch_beige: { c: 0xcbb994, r: 0.8 },
  };
  const matCache = new Map(), texCache = new Map();
  function musterTextur(art) {
    if (texCache.has(art)) return texCache.get(art);
    const c = document.createElement("canvas"); c.width = c.height = 256;
    const g = c.getContext("2d");
    if (art === "parkett") { // Dielen 1 m × 20 cm, versetzt, leicht unterschiedlich
      for (let k = 0; k < 5; k++) for (let j = -1; j < 3; j++) {
        const v = 0.86 + ((k * 7 + j * 3) % 5) * 0.035;
        g.fillStyle = `rgb(${Math.round(255 * v)},${Math.round(236 * v)},${Math.round(214 * v)})`;
        const x = (j * 128 + (k % 2) * 64 + k * 23) % 256;
        g.fillRect(x, k * 51.2, 128, 51.2); g.fillRect(x - 256, k * 51.2, 128, 51.2);
      }
      g.strokeStyle = "rgba(60,38,20,.35)"; g.lineWidth = 1.2;
      for (let k = 0; k <= 5; k++) { g.beginPath(); g.moveTo(0, k * 51.2); g.lineTo(256, k * 51.2); g.stroke(); }
      for (let k = 0; k < 5; k++) for (let j = 0; j < 3; j++) { const x = (j * 128 + (k % 2) * 64 + k * 23) % 256; g.beginPath(); g.moveTo(x, k * 51.2); g.lineTo(x, k * 51.2 + 51.2); g.stroke(); }
      g.globalAlpha = 0.07; for (let i = 0; i < 260; i++) { g.fillStyle = i % 2 ? "#3a2412" : "#fff"; g.fillRect(Math.random() * 256, Math.random() * 256, 30 + Math.random() * 60, 1); }
    } else if (art === "fliesen") { // 50 × 50 cm mit Fugen
      g.fillStyle = "#fff"; g.fillRect(0, 0, 256, 256);
      g.fillStyle = "rgba(0,0,0,.03)"; g.fillRect(0, 0, 128, 128); g.fillRect(128, 128, 128, 128);
      g.fillStyle = "#b9bcbf"; for (const k of [0, 128]) { g.fillRect(k, 0, 3, 256); g.fillRect(0, k, 256, 3); }
    } else if (art === "beton") { // v10.5.0 Sichtbeton: Körnung, Poren, Schalungsfugen (1 Kachel = 1 m)
      g.fillStyle = "#fff"; g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 2600; i++) { const v = 200 + Math.random() * 55 | 0; g.fillStyle = `rgba(${v},${v},${v - 4},.5)`; g.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 3, 2 + Math.random() * 3); }
      g.fillStyle = "rgba(60,60,58,.35)"; for (let i = 0; i < 140; i++) g.fillRect(Math.random() * 256, Math.random() * 256, 1.4, 1.4);
      g.globalAlpha = 0.08; g.fillStyle = "#5a5852"; for (let i = 0; i < 6; i++) g.fillRect(0, Math.random() * 256, 256, 6 + Math.random() * 18); g.globalAlpha = 1;
      g.fillStyle = "rgba(90,88,84,.45)"; g.fillRect(0, 0, 256, 1.5); g.fillRect(0, 0, 1.5, 256);
    } else if (art === "asphalt") { // v10.5.0 Splitt-Körnung statt glatter Fläche
      g.fillStyle = "#fff"; g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 5200; i++) { const v = 150 + Math.random() * 105 | 0; g.fillStyle = `rgb(${v},${v},${v})`; const r = 0.8 + Math.random() * 1.8; g.fillRect(Math.random() * 256, Math.random() * 256, r, r); }
    } else { // Holzmaserung
      g.fillStyle = "#fff"; g.fillRect(0, 0, 256, 256);
      g.globalAlpha = 0.12; for (let i = 0; i < 90; i++) { g.fillStyle = "#4a2c14"; const y = Math.random() * 256; g.fillRect(0, y, 256, 1 + Math.random() * 2); }
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
    texCache.set(art, t);
    if (art === "beton" || art === "asphalt") fotoDrueber(art, c, t);
    return t;
  }
  // v10.5.0: echtes Oberflächen-Foto (Poly Haven, CC0) über die gezeichnete Struktur legen, sobald es da ist.
  // Helligkeit angleichen und halb entsättigen – die Farbe kommt weiter vom Material.
  async function fotoDrueber(art, c, t) {
    try {
      const r = await api(`/api/texturen/${art}`);
      if (!r.ok) return;
      const bild = await createImageBitmap(await r.blob());
      const n = c.width; // Größe nicht ändern (WebGL2-Texturspeicher ist fest)
      const g = c.getContext("2d"); g.drawImage(bild, 0, 0, n, n);
      const d = g.getImageData(0, 0, n, n), px = d.data;
      let summe = 0; for (let i = 0; i < px.length; i += 4) summe += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
      const k = 240 / Math.max(20, summe / (px.length / 4));
      for (let i = 0; i < px.length; i += 4) { const l = 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]; for (let j = 0; j < 3; j++) px[i + j] = Math.min(255, (l * 0.6 + px[i + j] * 0.4) * k); }
      g.putImageData(d, 0, 0);
      t.needsUpdate = true;
    } catch { /* bleibt gezeichnet */ }
  }
  function innenMaterial(name) {
    if (matCache.has(name)) return matCache.get(name);
    const d = MATS[name];
    if (!d) return null;
    const opt = { color: lin(d.c), roughness: d.r ?? 0.8, metalness: d.m ?? 0, envMapIntensity: d.env ?? 0.35 };
    if (d.tex) opt.map = musterTextur(d.tex);
    if (d.e) { opt.emissive = lin(d.e); opt.emissiveIntensity = d.ei ?? 1; }
    if (d.glas) Object.assign(opt, { transparent: true, opacity: d.glas, depthWrite: false, side: THREE.DoubleSide });
    const m = d.glas ? new THREE.MeshPhysicalMaterial({ ...opt, clearcoat: 1 }) : new THREE.MeshStandardMaterial(opt);
    matCache.set(name, m);
    return m;
  }
  // Muster in echter Größe (1 Kachel = 1 m): UVs der Box mit ihren Maßen strecken.
  function uvInMetern(geo, [sx, sy, sz]) {
    const uv = geo.attributes.uv; if (!uv) return;
    const flach = sy < Math.min(sx, sz);
    const [ku, kv] = flach ? [sx, sz] : [Math.max(sx, sz), sy];
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ku, uv.getY(i) * kv);
    uv.needsUpdate = true;
  }

  function resize() {
    if (!renderer) return;
    const c = renderer.domElement, w = c.clientWidth || 800, h = c.clientHeight || 500;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function enableOrbit(el) {
    let drag = null;
    el.addEventListener("pointerdown", (e) => {
      if (!innen && !zerleger && window.FridayWerkzeuge?.ziehenStart?.(e)) { drag = null; el.setPointerCapture(e.pointerId); return; } // v9.8.0: Teil verschieben
      drag = { x: e.clientX, y: e.clientY, yaw, pitch, blick: innen?.blick, neigung: innen?.neigung }; el.setPointerCapture(e.pointerId);
    });
    el.addEventListener("pointermove", (e) => {
      if (window.FridayWerkzeuge?.ziehen?.(e)) return;
      if (!drag) return;
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) >= 6) { autoSpin = false; if (fahrt || bauKamera) { fahrt = null; bauKamera = false; roentgenBlick(false); blickSchild(""); } }
      // Rundgang: Ziehen = sich im Raum umschauen (Kopf drehen), nicht um das Haus kreisen.
      if (innen && drag.blick !== undefined) {
        innen.blick = drag.blick + (e.clientX - drag.x) * 0.005;
        innen.neigung = Math.max(-0.7, Math.min(0.6, drag.neigung - (e.clientY - drag.y) * 0.004));
        return;
      }
      yaw = drag.yaw - (e.clientX - drag.x) * 0.006;
      pitch = Math.max(0.05, Math.min(1.45, drag.pitch + (e.clientY - drag.y) * 0.005));
    });
    el.addEventListener("pointerup", (e) => {
      if (window.FridayWerkzeuge?.ziehenEnde?.(e)) { drag = null; return; }
      // Kurz tippen ohne Ziehen = Bauteil-Details zeigen; Ziehen dreht die Ansicht.
      if (drag && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) antippen(e);
      drag = null;
    });
    el.addEventListener("wheel", (e) => { e.preventDefault(); if (innen) return; if (fahrt) { dist = fahrt.nach.dist; fahrt = null; } bauKamera = false; dist = Math.max(0.25, Math.min(zoomMax, dist * (e.deltaY > 0 ? 1.1 : 0.9))); }, { passive: false });
  }

  function loop(t) {
    raf = requestAnimationFrame(loop);
    if (box.classList.contains("zl-an")) return; // Zerlege-Labor liegt darüber – hier nichts rechnen
    if (autoSpin) yaw += zerleger ? 0.0012 : 0.0025;
    if (fahrt && !innen) kameraSchritt(t);
    // Nebel mit dem Abstand mitziehen, sonst verschwinden große Modelle (Häuser) im Dunst.
    if (innen) {
      // v2.6.2 Rundgang: Kamera in Augenhöhe im Raum, sanft zum Ziel gleiten.
      innen.pos.lerp(innen.ziel, 0.08);
      scene.fog.near = 12; scene.fog.far = 60;
      camera.position.copy(innen.pos);
      blickPunkt.set(innen.pos.x + Math.cos(innen.neigung) * Math.cos(innen.blick), innen.pos.y + Math.sin(innen.neigung), innen.pos.z + Math.cos(innen.neigung) * Math.sin(innen.blick));
      camera.lookAt(blickPunkt);
    } else {
      scene.fog.near = Math.max(14, dist * (bauwerk ? 1.6 : 0.9)); scene.fog.far = Math.max(46, dist * (bauwerk ? 5 : 3));
      camera.position.set(target.x + dist * Math.cos(pitch) * Math.cos(yaw), target.y + dist * Math.sin(pitch), target.z + dist * Math.cos(pitch) * Math.sin(yaw));
      camera.lookAt(target);
    }
    // v6.0.0: beim Zerlegen bewegt der Zerleger die Teile – hier nichts überschreiben
    if (zerleger) { const dt = zgZeit ? Math.min(0.1, (t - zgZeit) / 1000) : 0.016; zgZeit = t; zerleger.update(dt); renderer.render(scene, camera); return; }
    // Teile fahren beim Erscheinen von unten ein und leuchten kurz auf.
    for (const b of built) {
      const k = Math.max(0, Math.min(1, (t - b.born) / 700)); // noch nicht "geborene" Teile bleiben winzig (sonst riesig/negativ skaliert)
      const e = 1 - Math.pow(1 - k, 3);
      b.obj.scale.copy(b.base).multiplyScalar(0.001 + e * 0.999);
      b.obj.position.y = b.y + (1 - e) * 0.6;
      if (b.edge) b.edge.material.opacity = b.edgeBase + (1 - k) * (1 - b.edgeBase);
    }
    renderer.render(scene, camera);
  }

  // ---------- Teile ----------
  function labelSprite(text, color) {
    const c = document.createElement("canvas");
    const g = c.getContext("2d");
    const font = "600 44px ui-monospace, Menlo, monospace";
    g.font = font;
    const w = Math.ceil(g.measureText(text).width) + 40;
    c.width = w; c.height = 70;
    g.font = font;
    g.fillStyle = "rgba(2,10,20,.72)"; g.fillRect(0, 0, w, 70);
    g.strokeStyle = color; g.lineWidth = 3; g.strokeRect(1.5, 1.5, w - 3, 67);
    g.fillStyle = color; g.textBaseline = "middle"; g.fillText(text, 20, 37);
    const tex = new THREE.CanvasTexture(c);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    s.scale.set((w / 70) * 0.28, 0.28, 1);
    s.renderOrder = 10;
    return s;
  }

  function makePart(p) {
    const hex = COLORS[p.farbe] ?? COLORS.cyan;
    const css = `#${hex.toString(16).padStart(6, "0")}`;
    if (p.form === "text") {
      const s = labelSprite(String(p.text || ""), css);
      s.position.fromArray(p.pos || [0, 1, 0]);
      if (p.ebene && haus) { // Haus: Schilder mit der Hausgröße wachsen lassen
        const k = Math.max(1, Math.min(2.4, Math.max(haus.masse.breite, haus.masse.tiefe) / 11));
        s.scale.multiplyScalar(p.nurEtage ? Math.max(0.7, k * 0.7) : k);
      }
      return { obj: s };
    }
    let geo;
    const v = (a, i, d) => (Array.isArray(a) && Number.isFinite(a[i]) ? Math.max(0.005, a[i]) : d);
    let usePos = true;
    if (p.form === "profil") {
      geo = profilGeo(p);
      if (!geo) return null;
      usePos = false;
    } else if (p.form === "flaeche") {
      geo = flaecheGeo(p);
      if (!geo) return null;
    } else if (p.form === "box") geo = boxGeo(v(p.groesse, 0, 1), v(p.groesse, 1, 1), v(p.groesse, 2, 1));
    else if (p.form === "kugel") geo = new THREE.SphereGeometry(p.radius || 0.5, 20, 14);
    else if (p.form === "zylinder") {
      const r1 = Math.max(0.002, Number(p.radius) || 0.3), r2 = Number.isFinite(p.radius2) ? Math.max(0, p.radius2) : r1;
      geo = new THREE.CylinderGeometry(r2, r1, p.hoehe || 1, 36);
      if (p.achse === "x") geo.rotateZ(Math.PI / 2);
      if (p.achse === "z") geo.rotateX(Math.PI / 2);
    } else if (p.form === "rohr" && Array.isArray(p.punkte) && p.punkte.length >= 2) {
      const path = new THREE.CurvePath();
      for (let i = 1; i < p.punkte.length; i++) path.add(new THREE.LineCurve3(new THREE.Vector3(...p.punkte[i - 1]), new THREE.Vector3(...p.punkte[i])));
      geo = new THREE.TubeGeometry(path, Math.max(8, p.punkte.length * 6), (p.dicke || 0.05) / 2, 8, false);
    } else return null;

    const group = new THREE.Group();
    const glass = p.farbe === "glas";
    const innenMat = p.mat && solid ? innenMaterial(p.mat) : null;
    if (innenMat?.map && p.form === "box") uvInMetern(geo, p.groesse.map((g) => Math.max(0.005, g)));
    const fill = new THREE.Mesh(geo, innenMat ? innenMat : solid
      ? echtesMaterial(p.farbe, hex)
      : new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: p.form === "rohr" || p.form === "kugel" ? 0.85 : glass ? 0.08 : (ALPHA[p.ebene] ?? 0.14), depthWrite: false, blending: THREE.AdditiveBlending }));
    group.add(fill);
    if (solid) { fill.castShadow = p.farbe !== "glas" && !innenMat?.transparent && p.mat !== "licht" && p.mat !== "decke"; fill.receiveShadow = true; }
    let edge = null;
    if (p.form !== "rohr" && p.form !== "kugel" && !(solid && !haus) && !innenMat) { // Massiv: keine Drahtkanten, sieht echter aus
      // Schwarze Teile im Hologramm sonst unsichtbar: Kanten in hellem Graphit.
      const kante = !solid && p.farbe === "schwarz" ? 0x8c97a8 : hex;
      edge = new THREE.LineSegments(new THREE.EdgesGeometry(geo, p.form === "profil" || p.form === "flaeche" ? 32 : 25), new THREE.LineBasicMaterial({ color: kante, transparent: true, opacity: 1 }));
      edge.userData.base = EDGE[p.ebene] ?? 0.35;
      group.add(edge);
    }
    const pos = p.form === "rohr" ? [0, 0, 0] : !usePos ? [0, 0, Array.isArray(p.pos) && Number.isFinite(p.pos[2]) ? p.pos[2] : 0] : (p.pos || [0, 0.5, 0]);
    group.position.fromArray(pos);
    if (Array.isArray(p.drehung)) group.rotation.set(...p.drehung.map((d) => (Number(d) || 0) * Math.PI / 180));
    if (Array.isArray(p.skala) && p.skala.length === 3 && p.skala.every((k) => Number.isFinite(k) && k > 0)) group.scale.set(...p.skala.map((k) => Math.min(20, k)));
    // v9.8.0 Werkzeuge: Kevins Änderungen (verschoben, gedreht, Größe) stehen am Teil und überleben Massiv/Hologramm.
    const ed = p._edit;
    if (ed?.pos) group.position.fromArray(ed.pos);
    if (ed?.rot) group.rotation.set(...ed.rot);
    if (ed?.skala) group.scale.multiplyScalar(ed.skala);
    if (ed?.aus) group.visible = false;
    return { obj: group, edge, edgeBase: edge ? edge.userData.base : 0.35 };
  }

  // v1.207.0: In "Massiv" bekommen Quader leicht gefaste Kanten – Licht bricht an den Kanten wie bei
  // echten Bauteilen. Nicht bei Häusern, sehr vielen Teilen, hauchdünnen Lagen oder im Flüssig-Modus.
  function boxGeo(sx, sy, sz) {
    const min = Math.min(sx, sy, sz);
    const fluessig = document.documentElement.classList.contains("perf-fluessig");
    if (!solid || haus || fluessig || built.length > 1500 || min < 0.004) return new THREE.BoxGeometry(sx, sy, sz);
    const b = Math.min(min * 0.18, 0.03);
    const shape = new THREE.Shape();
    shape.moveTo(-sx / 2 + b, -sy / 2 + b); shape.lineTo(sx / 2 - b, -sy / 2 + b); shape.lineTo(sx / 2 - b, sy / 2 - b); shape.lineTo(-sx / 2 + b, sy / 2 - b); shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.0005, sz - 2 * b), bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 1 });
    geo.translate(0, 0, -Math.max(0.0005, sz - 2 * b) / 2);
    return geo;
  }

  // Seitenansicht als Umriss, in der Breite (z) ausgezogen, mit leicht gerundeten Kanten.
  // Ecken eines Umrisses weich runden (Chaikin), damit Karosserien nicht wie Klötze aussehen.
  function glaetten(pts, runden = 2) {
    let a = pts;
    for (let r = 0; r < runden; r++) {
      const b = [];
      for (let i = 0; i < a.length; i++) {
        const [x0, y0] = a[i], [x1, y1] = a[(i + 1) % a.length];
        b.push([x0 * 0.75 + x1 * 0.25, y0 * 0.75 + y1 * 0.25], [x0 * 0.25 + x1 * 0.75, y0 * 0.25 + y1 * 0.75]);
      }
      a = b;
    }
    return a;
  }
  function profilGeo(p) {
    let pts = (p.punkte2d || []).filter((q) => Array.isArray(q) && Number.isFinite(q[0]) && Number.isFinite(q[1]));
    if (pts.length < 3) return null;
    if (p.glatt !== false && pts.length >= 5 && !p.ebene) pts = glaetten(pts, pts.length > 40 ? 1 : 2);
    const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
    const breite = Math.max(0.02, Number(p.breite) || 1);
    const r = Math.max(0, Math.min(0.12, Number(p.rundung) || 0, breite / 4));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.01, breite - 2 * r), bevelEnabled: r > 0, bevelThickness: r, bevelSize: r * 0.8, bevelSegments: solid ? 6 : 3, curveSegments: 6 });
    geo.computeVertexNormals();
    geo.translate(0, 0, -(breite - 2 * r) / 2);
    return geo;
  }

  // Draufsicht als Umriss (Flügel, Schiffsrumpf, Deck): Punkte [x, z], nach oben (y) um "dicke" ausgezogen.
  function flaecheGeo(p) {
    const pts = (p.punkte2d || []).filter((q) => Array.isArray(q) && Number.isFinite(q[0]) && Number.isFinite(q[1]));
    if (pts.length < 3) return null;
    const shape = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
    const d = Math.max(0.01, Number(p.dicke) || 0.1);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false, curveSegments: 4 });
    geo.translate(0, 0, -d / 2);
    geo.rotateX(-Math.PI / 2); // Umriss liegt flach, Dicke zeigt nach oben
    return geo;
  }

  // v6.0.0: In großen Häusern (viele Wohnungen) kommen Möbel, Türen und Lampen erst dazu, wenn man eine
  // Etage wählt oder hineingeht – sonst wären es Tausende Teile und das iPhone ruckelt.
  const grossesHaus = () => haus && haus.etagen.reduce((s, e) => s + Math.max(1, e.wohnungen?.length || 0), 0) > 4;
  function addParts(teile, t0, status = "") {
    teile = teile.filter((p) => !p?._edit?.weg); // v9.8.0: gelöschte Teile bleiben weg
    if (grossesHaus()) {
      const sofort = [];
      for (const p of teile) (p.detail ? wartend.push({ p, status }) : sofort.push(p));
      teile = sofort;
    }
    const gap = Math.min(18, 1500 / Math.max(1, teile.length)); // große Bauabschnitte schneller einblenden
    teile.forEach((p, i) => {
      const part = makePart(p);
      if (!part) return;
      root.add(part.obj);
      built.push({ edgeBase: 0.35, ...part, y: part.obj.position.y, base: part.obj.scale.clone(), born: t0 + i * gap, src: p, status });
    });
    applyHaus();
  }

  // v7.3.0: Brücken stehen unter freiem Himmel (Verlauf blau → Dunst am Horizont) statt im schwarzen Raum.
  let himmelTex = null;
  function bauwerkHimmel(an) {
    if (!scene) return;
    if (an) {
      if (!himmelTex) {
        const c = document.createElement("canvas"); c.width = 4; c.height = 256;
        const g = c.getContext("2d"), v = g.createLinearGradient(0, 0, 0, 256);
        v.addColorStop(0, "#4f83bd"); v.addColorStop(0.55, "#9fc2df"); v.addColorStop(1, "#dfe8ee");
        g.fillStyle = v; g.fillRect(0, 0, 4, 256);
        himmelTex = new THREE.CanvasTexture(c); himmelTex.encoding = THREE.sRGBEncoding;
      }
      scene.background = himmelTex; scene.fog.color.set(0xd5e2ea);
    } else if (scene.background === himmelTex) { scene.background = new THREE.Color(0x02060b); scene.fog.color.set(0x02060b); }
  }

  // ---------- v16.9.0 Bau-Kamera: Sichtweisen beim Hausbau ----------
  const VORN = -Math.PI / 2; // Kamera auf der Straßenseite (z negativ)
  const SICHT = {
    grundriss: { name: "von oben auf den Grundriss", yaw: VORN + 0.3, pitch: 1.12, f: 1.35 },
    keller: { name: "schräg in die Baugrube", yaw: VORN + 0.75, pitch: 0.62, f: 1.7 },
    waende: { name: "von vorn auf Wände und Fenster", yaw: VORN + 0.55, pitch: 0.3, f: 1.55 },
    etage: { name: "von vorn auf die neue Etage", yaw: VORN + 0.6, pitch: 0.38, f: 1.6 },
    raeume: { name: "von oben in die Räume", yaw: VORN + 0.35, pitch: 1.02, f: 1.3 },
    umfeld: { name: "aus der Ferne aufs ganze Haus", yaw: VORN - 0.8, pitch: 0.55, f: 2.1 },
    dach: { name: "von hinten aufs Dach", yaw: Math.PI / 2 - 0.6, pitch: 0.62, f: 1.45 },
    wasser: { name: "von der Seite auf die Wasserleitungen", yaw: Math.PI + 0.35, pitch: 0.42, f: 1.35 },
    abwasser: { name: "von unten auf Abwasser und Kanal", yaw: Math.PI - 0.5, pitch: 0.16, f: 1.45 },
    heizung: { name: "schräg von oben auf die Heizschleifen", yaw: 0.45, pitch: 0.85, f: 1.35 },
    strom: { name: "von der anderen Seite auf die Stromleitungen", yaw: -0.35, pitch: 0.45, f: 1.4 },
    ende: { name: "Gesamtansicht", yaw: VORN + 0.7, pitch: 0.45, f: 1.0 },
  };
  function sichtFuer(status) {
    const s = String(status || "").toLowerCase();
    if (s.startsWith("grundriss")) return SICHT.grundriss;
    if (s.startsWith("keller")) return SICHT.keller;
    if (s.startsWith("wände")) return SICHT.waende;
    if (s.startsWith("räume")) return SICHT.raeume;
    if (s.startsWith("dach")) return SICHT.dach;
    if (s.startsWith("wasser")) return SICHT.wasser;
    if (s.startsWith("abwasser")) return SICHT.abwasser;
    if (s.includes("heizung")) return SICHT.heizung;
    if (s.startsWith("strom")) return SICHT.strom;
    if (s.includes("drumherum") || s.startsWith("treppenhaus")) return SICHT.umfeld;
    return SICHT.etage; // Erdgeschoss, 1. Obergeschoss, Wohnung …
  }
  // Größe der Teile, die gerade dazugekommen sind (sie sind beim Einblenden noch winzig → mit Endgröße messen)
  function teileBox(liste) {
    const bb = new THREE.Box3();
    for (const b of liste) {
      if (b.src.form === "text") continue;
      const sc = b.obj.scale.clone(), py = b.obj.position.y;
      b.obj.scale.copy(b.base); b.obj.position.y = b.y; b.obj.updateMatrixWorld(true);
      bb.expandByObject(b.obj);
      b.obj.scale.copy(sc); b.obj.position.y = py; b.obj.updateMatrixWorld(true);
    }
    return bb;
  }
  function kameraFahrt(nach, dauer = 1700) {
    // kürzester Weg um das Haus herum
    let dy = ((nach.yaw - yaw) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
    fahrt = { t0: performance.now(), dauer, von: { yaw, pitch, dist, target: target.clone() }, nach: { ...nach, yaw: yaw + dy } };
    autoSpin = false;
  }
  function kameraSchritt(t) {
    const k = Math.min(1, Math.max(0, (t - fahrt.t0) / fahrt.dauer)), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    const a = fahrt.von, b = fahrt.nach;
    yaw = a.yaw + (b.yaw - a.yaw) * e;
    pitch = a.pitch + (b.pitch - a.pitch) * e;
    // Abstand erst etwas zurück, dann ran – wirkt wie ein Kameraflug
    dist = a.dist + (b.dist - a.dist) * e + Math.sin(Math.PI * e) * Math.min(a.dist, b.dist) * 0.18;
    target.copy(a.target).lerp(b.target, e);
    if (k >= 1) { fahrt = null; if (b.weiter) autoSpin = true; }
  }
  function bauBlick(neu, status, nr, gesamt) {
    if (!bauKamera || innen) return;
    const sicht = sichtFuer(status);
    const ganz = teileBox(built), bb = neu.length ? teileBox(neu) : ganz;
    if (bb.isEmpty() || ganz.isEmpty()) return;
    const leitung = /wasser|heizung|strom/i.test(status);
    roentgenBlick(leitung);
    const ziel = (leitung || sicht === SICHT.umfeld || sicht === SICHT.dach ? ganz : bb);
    const size = ziel.getSize(new THREE.Vector3()), mitte = ziel.getCenter(new THREE.Vector3());
    let d = Math.max(4, Math.max(size.x, size.z, size.y * 1.4) * sicht.f);
    if (camera.aspect < 1) d *= Math.min(2, 1.15 / camera.aspect);
    zoomMax = Math.max(zoomMax, d * 3);
    kameraFahrt({ yaw: sicht.yaw, pitch: sicht.pitch, dist: d, target: mitte });
    blickSchild(`📷 Blick ${nr}${gesamt ? ` / ${gesamt}` : ""} · ${sicht.name}${roentgen ? " · Röntgenblick" : ""}`);
  }
  function roentgenBlick(an) {
    // Massiv: Wände und Decken werden kurz durchsichtig (Röntgenblick), Leitungen bleiben kräftig. Danach alles wie vorher.
    if (an && solid && !roentgen) {
      roentgen = new Map();
      for (const b of built) {
        if (b.src.ebene !== "struktur" && b.src.ebene !== "raeume") continue;
        b.obj.traverse((o) => {
          for (const m of [].concat(o.material || [])) {
            if (!m || roentgen.has(m) || o.isSprite) continue;
            roentgen.set(m, { transparent: m.transparent, opacity: m.opacity, depthWrite: m.depthWrite });
            m.transparent = true; m.opacity = Math.min(m.opacity, 0.16); m.depthWrite = false; m.needsUpdate = true;
          }
        });
      }
    } else if (!an && roentgen) {
      for (const [m, alt] of roentgen) { Object.assign(m, alt); m.needsUpdate = true; }
      roentgen = false;
    }
  }
  function blickSchild(text) {
    let el = $("werkstatt-blick");
    if (!el) {
      const cv = $("werkstatt-canvas");
      if (!cv?.parentElement) return;
      el = document.createElement("div"); el.id = "werkstatt-blick"; el.className = "werkstatt-blick";
      cv.parentElement.appendChild(el);
    }
    el.textContent = text || "";
    el.classList.toggle("an", Boolean(text));
  }

  // Kamera an die Größe des Modells anpassen.
  function frameModel() {
    const bb = new THREE.Box3();
    for (const b of built) if (b.obj.visible && b.src.form !== "text") bb.expandByObject(b.obj);
    if (bb.isEmpty()) return;
    const size = bb.getSize(new THREE.Vector3()), center = bb.getCenter(new THREE.Vector3());
    target.copy(center);
    // v1.207.0: kleine Objekte (Akkuschrauber, 30 cm) nicht mehr aus 4 m Entfernung zeigen
    dist = Math.max(0.45, Math.max(size.x, size.y, size.z) * (bauwerk ? 0.95 : 1.9)); // Brücken: flach und lang, näher ran
    if (camera.aspect < 1) dist *= Math.min(2, 1.15 / camera.aspect); // Hochformat (Handy): weiter weg, damit alles reinpasst
    // Große Modelle (Schiffe mit 300 m): Sichtweite der Kamera mitziehen, sonst bleibt das Bild leer.
    zoomMax = Math.max(80, dist * 3);
    // Schattenkamera passend zum Modell
    const r = Math.max(size.x, size.y, size.z) * 0.8 + 0.5;
    sun.position.set(center.x + r * 0.8, center.y + r * 1.6, center.z + r * 0.6);
    sun.target.position.copy(center);
    Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 0.1, far: r * 5 });
    sun.shadow.camera.updateProjectionMatrix();
    grid.scale.setScalar(Math.max(1, Math.max(size.x, size.z) / 40)); // Raster wächst mit großen Modellen (Schiffe)
    const weit = Math.max(200, dist * 4 + Math.max(size.x, size.y, size.z));
    if (camera.far !== weit) { camera.far = weit; camera.near = Math.max(0.005, dist / 400); camera.updateProjectionMatrix(); }
  }

  // Gesamtmaße als Maßlinien mit Beschriftung.
  function addDimensions() {
    const bb = new THREE.Box3();
    // Beim Haus zählen nur Rohbau-Teile (nicht Wärmepumpe im Garten oder Kanal-Anschluss).
    for (const b of built) if (b.src.form !== "text" && (!b.src.ebene || b.src.ebene === "struktur")) bb.expandByObject(b.obj);
    if (bb.isEmpty()) return;
    const fmt = (m) => `${m.toLocaleString("de-DE", { maximumFractionDigits: 2 })} m`;
    const mat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 });
    const dims = new THREE.Group();
    const line = (a, b, text, at) => {
      dims.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), mat));
      const s = labelSprite(text, "#ffffff"); s.scale.multiplyScalar(0.7); s.position.copy(at); dims.add(s);
    };
    const { min, max } = bb, off = 0.4;
    line(new THREE.Vector3(min.x, 0.02, max.z + off), new THREE.Vector3(max.x, 0.02, max.z + off), fmt(max.x - min.x), new THREE.Vector3((min.x + max.x) / 2, 0.25, max.z + off));
    line(new THREE.Vector3(max.x + off, 0.02, min.z), new THREE.Vector3(max.x + off, 0.02, max.z), fmt(max.z - min.z), new THREE.Vector3(max.x + off, 0.25, (min.z + max.z) / 2));
    line(new THREE.Vector3(max.x + off, 0, min.z - off), new THREE.Vector3(max.x + off, max.y, min.z - off), fmt(max.y), new THREE.Vector3(max.x + off, max.y / 2, min.z - off - 0.3));
    dims.name = "masse";
    root.add(dims);
    if (haus) addEtagenMasse();
  }

  // v16.9.0 – Kevin: „geht auch in 3D“. Wählt man eine Etage, liegen die Maßketten wie im Grundriss
  // auf dem Boden vor dem Haus (Raumachsen + Gesamtmaß, vorne und links), dazu die Raumhöhe als Maßlinie.
  function addEtagenMasse() {
    root.children.filter((c) => c.name === "etagenmasse").forEach((c) => c.removeFromParent());
    const B = haus.masse.breite, T = haus.masse.tiefe;
    const k = Math.max(1, Math.min(2.4, Math.max(B, T) / 11));
    const zahl = (m) => m.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const mat = new THREE.LineBasicMaterial({ color: 0xffd9a8, transparent: true, opacity: 0.9, depthTest: false });
    const matF = new THREE.LineBasicMaterial({ color: 0xffd9a8, transparent: true, opacity: 0.35, depthTest: false });
    for (const e of haus.etagen) {
      const g = new THREE.Group();
      g.name = "etagenmasse";
      g.userData.etage = e.nr;
      const y = e.y + 0.04;
      const L = (a, b, m = mat) => { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), m); l.renderOrder = 9; g.add(l); };
      const schild = (t, at, f = 0.55) => { const sp = labelSprite(t, "#ffd9a8"); sp.scale.multiplyScalar(f * k); sp.position.copy(at); g.add(sp); };
      const kanten = (wert, rand) => [...new Set([rand[0], rand[1], ...e.raeume.flatMap(wert)].map((v) => Math.round(v * 100) / 100))].filter((v) => v >= rand[0] - 0.01 && v <= rand[1] + 0.01).sort((a, b) => a - b);
      const vorne = kanten((r) => (Math.abs(r.rect[1] + T / 2) < 0.06 ? [r.rect[0], r.rect[2]] : []), [-B / 2, B / 2]);
      const links = kanten((r) => (Math.abs(r.rect[0] + B / 2) < 0.06 ? [r.rect[1], r.rect[3]] : []), [-T / 2, T / 2]);
      const kette = (werte, abstand, entlangX, gesamt) => {
        const c = entlangX ? -T / 2 - abstand : -B / 2 - abstand;
        const P = (v) => (entlangX ? new THREE.Vector3(v, y, c) : new THREE.Vector3(c, y, v));
        L(P(werte[0]), P(werte[werte.length - 1]));
        werte.forEach((v, i) => {
          const a = P(v), w = entlangX ? new THREE.Vector3(v, y, -T / 2) : new THREE.Vector3(-B / 2, y, v);
          L(w, a, matF); // Hilfslinie von der Wand
          const t = 0.18 * k; L(entlangX ? new THREE.Vector3(v - t, y, c + t) : new THREE.Vector3(c - t, y, v - t), entlangX ? new THREE.Vector3(v + t, y, c - t) : new THREE.Vector3(c + t, y, v + t)); // Schrägstrich
          if (i) { const m = (v + werte[i - 1]) / 2, d = v - werte[i - 1]; if (d > 0.9 * k || gesamt) schild(zahl(d), entlangX ? new THREE.Vector3(m, y + 0.3 * k, c) : new THREE.Vector3(c, y + 0.3 * k, m), gesamt ? 1.4 : 1.1); }
        });
      };
      if (vorne.length > 2) kette(vorne, 0.8 * k, true);
      kette([-B / 2, B / 2], 1.7 * k, true, true);
      if (links.length > 2) kette(links, 0.8 * k, false);
      kette([-T / 2, T / 2], 1.7 * k, false, true);
      // Raumhöhe an der vorderen linken Ecke
      const ex = -B / 2 - 0.35 * k, ez = -T / 2 - 0.35 * k;
      L(new THREE.Vector3(ex, e.y, ez), new THREE.Vector3(ex, e.y + 2.75, ez));
      L(new THREE.Vector3(ex - 0.15, e.y, ez), new THREE.Vector3(ex + 0.15, e.y, ez));
      L(new THREE.Vector3(ex - 0.15, e.y + 2.75, ez), new THREE.Vector3(ex + 0.15, e.y + 2.75, ez));
      schild("Raumhöhe 2,75 m", new THREE.Vector3(ex - 0.2, e.y + 1.5, ez), 1.0);
      g.visible = false;
      root.add(g);
    }
  }

  // ---------- v1.125.0: echte 3D-Modelle (GLB aus Fridays Modell-Bibliothek) ----------
  const modellCache = new Map();
  async function ladeModell(m) {
    if (modellCache.has(m.id)) return modellCache.get(m.id).clone(true);
    if (!THREE.GLTFLoader) throw new Error("GLTF-Lader fehlt");
    const res = await api(`/api/modelle/datei/${encodeURIComponent(m.id)}`);
    if (!res.ok) throw new Error("Modell-Datei fehlt");
    const buf = await res.arrayBuffer();
    const gltf = await new Promise((ok, fail) => new THREE.GLTFLoader().parse(buf, "", ok, fail));
    const obj = gltf.scene || gltf.scenes?.[0];
    if (!obj) throw new Error("Leeres Modell");
    // Größe: auf die echte Länge bringen (falls bekannt), auf den Boden stellen, mittig ausrichten.
    obj.updateMatrixWorld(true);
    let bb = new THREE.Box3().setFromObject(obj);
    const size = bb.getSize(new THREE.Vector3());
    const lang = Math.max(size.x, size.z), hoch = size.y;
    let ziel = Number(m.laenge) || 0;
    let k = 1;
    if (Number(m.masstab) > 0) k = Number(m.masstab); // v2.5.0: Modell ist schon in Metern (Poly Haven)
    else if (ziel > 0) k = ziel / Math.max(lang, hoch > lang * 2 ? hoch : 0, 1e-6);
    else if (lang < 0.3 || lang > 500) k = 5 / Math.max(lang, 1e-6); // unbekannte Einheit: ca. 5 m
    const wrap = new THREE.Group();
    obj.scale.multiplyScalar(k);
    wrap.add(obj);
    wrap.updateMatrixWorld(true);
    bb = new THREE.Box3().setFromObject(wrap);
    const c = bb.getCenter(new THREE.Vector3());
    obj.position.x -= c.x; obj.position.z -= c.z; obj.position.y -= bb.min.y;
    // v1.175.0: genau auf den Boden stellen (grobe Boxen lassen Autos schweben) und Materialien wie im Fotostudio
    const tief = window.FridayFoto?.tiefsterPunkt(wrap);
    if (tief != null && Math.abs(tief) < Math.max(0.5, hoch * k * 0.2)) { obj.position.y -= tief; wrap.updateMatrixWorld(true); }
    window.FridayFoto?.modellAufbereiten(obj);
    let dreiecke = 0;
    obj.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true;
      // Glas: three.js r128 kann echte Transmission nicht sauber (Scheiben werden weiß) → getöntes, durchsichtiges Glas.
      for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
        if (mat && mat.transmission > 0) {
          mat.transmission = 0; mat.transparent = true; mat.opacity = Math.min(mat.opacity ?? 1, 0.32);
          mat.color?.setRGB(0.05, 0.07, 0.09); mat.roughness = 0.03; mat.metalness = 0.2; mat.depthWrite = false; mat.needsUpdate = true;
          o.castShadow = false;
        }
      }
      const g = o.geometry;
      dreiecke += g.index ? g.index.count / 3 : (g.attributes.position?.count || 0) / 3;
    });
    wrap.userData.dreiecke = dreiecke;
    modellCache.set(m.id, wrap);
    return wrap.clone(true);
  }
  // Hologramm oder echte Materialien auf das geladene Modell legen.
  const holoMat = new THREE.MeshBasicMaterial({ color: COLORS.cyan, transparent: true, opacity: 0.07, depthWrite: false, blending: THREE.AdditiveBlending });
  const holoKante = new THREE.LineBasicMaterial({ color: COLORS.cyan, transparent: true, opacity: 0.35 });
  function modellStil(wrap) {
    const kanten = (wrap.userData.dreiecke || 0) < 250000;
    // Achtung: nichts in userData legen – clone() kopiert userData per JSON und macht Materialien kaputt.
    const meshes = [];
    wrap.traverse((o) => { if (o.isMesh && !o.isLineSegments) meshes.push(o); });
    for (const o of meshes) {
      if (!o._orig) Object.defineProperty(o, "_orig", { value: o.material, writable: true });
      o.material = solid ? o._orig : holoMat;
      if (!solid && kanten && !o._kante) {
        Object.defineProperty(o, "_kante", { value: new THREE.LineSegments(new THREE.EdgesGeometry(o.geometry, 35), holoKante), writable: true });
        o.add(o._kante);
      }
      if (o._kante) o._kante.visible = !solid;
    }
  }
  // v12.3.0: schwere Bibliotheks-Modelle (nurMac) nur am Mac – auf dem Handy gar nicht erst laden.
  const istHandy = () => /iPhone|iPod|Android.*Mobile/i.test(navigator.userAgent) || (window.matchMedia?.("(max-width: 700px)").matches && "ontouchstart" in window);
  async function zeigeModell(m, t0) {
    if (m?.nurMac && istHandy()) {
      setState("NUR AM MAC", "error");
      setCaption(`„${m.name}“ gibt es nur am Mac – zu schwer fürs iPhone.`);
      return false;
    }
    try {
      setCaption("Lade echtes 3D-Modell …");
      const wrap = await ladeModell(m);
      modellStil(wrap);
      modellObj = wrap; modellId = m.id;
      root.add(wrap);
      built.push({ obj: wrap, edge: null, edgeBase: 0, y: 0, base: wrap.scale.clone(), born: performance.now(), src: { form: "modell", name: m.name }, status: "Echtes 3D-Modell" });
      frameModel();
      return true;
    } catch (err) {
      console.warn("Werkstatt-Modell:", err);
      setCaption("Das echte Modell ließ sich nicht laden.");
      return false;
    }
  }

  // ---------- Ablauf ----------
  function setCaption(text) { $("werkstatt-caption").textContent = text || ""; }
  function setState(text, cls = "") { const s = $("werkstatt-state"); s.textContent = text; s.className = `werkstatt-state ${cls}`; }

  // Infokarte: Steckbrief (Typ, Baujahr, Preis) + Eckdaten. Keine Schilder mehr im Modell.
  function showFacts(p) {
    $("werkstatt-title").textContent = (p.titel || "Werkstatt").toUpperCase();
    const sb = p.steckbrief;
    let html = "";
    if (sb && (sb.typ || sb.baujahr || sb.preis)) {
      html += `<li class="ws-steck">${sb.typ ? `<small>${escapeHtml(sb.typ)}</small>` : ""}${sb.kurz ? `<p>${escapeHtml(sb.kurz)}</p>` : ""}`
        + (/[^–\s-]/.test(`${sb.baujahr || ""}${sb.preis || ""}`) ? `<div class="ws-steck-row"><span><small>Baujahr</small><b>${escapeHtml(sb.baujahr || "–")}</b></span><span><small>Preis</small><b>${escapeHtml(sb.preis || "–")}</b></span></div>` : "") + `</li>`;
    }
    html += (p.kennzahlen || []).map((k) => `<li><small>${escapeHtml(k.label)}</small><b>${escapeHtml(k.wert)}</b></li>`).join("");
    const m = p.modell;
    if (m) html += `<li class="ws-quelle"><small>3D-Modell</small><b>${escapeHtml(m.name || "")}</b>${m.autor ? `<span>von ${escapeHtml(m.autor)}</span>` : ""}${m.lizenz ? `<span>${escapeHtml(m.lizenz)}${m.quelle ? ` · ${escapeHtml(m.quelle)}` : ""}</span>` : ""}${/^https:\/\//.test(m.link || "") ? `<a href="${escapeHtml(m.link)}" target="_blank" rel="noopener">Quelle ansehen</a>` : ""}</li>`;
    $("werkstatt-facts").innerHTML = html;
  }

  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  // v1.122.0: Friday erzählt wieder, was sie baut ("Das ist der Motor …"). Die Sätze stehen in einer
  // Warteschlange und werden nacheinander vorgelesen; seit v9.3.0 wartet ein fertiger Plan Schritt für Schritt auf sie.
  // "Friday, stopp" (oder ein neuer Befehl) leert die Schlange.
  let sprichtGerade = false, schlange = [], leise = false; // leise: Haus für den Rundgang still nachladen
  // v9.3.0 Hand in Hand: ansage() gibt ein Versprechen zurück, das erfüllt ist, sobald der Satz gesprochen ist.
  // So kann der Bau Schritt für Schritt warten: Friday sagt „zuerst der Grundriss“, der Grundriss entsteht, dann weiter.
  function ansage(text) {
    text = String(text || "").trim();
    if (!text || leise || !$("voice-toggle")?.checked) return Promise.resolve(false);
    return new Promise((fertig) => {
      schlange.push({ text, fertig });
      if (!sprichtGerade) naechste();
    });
  }
  function schlangeLeeren() { for (const e of schlange) e.fertig(false); schlange = []; }
  function naechste() {
    const e = schlange.shift();
    if (!e || box.classList.contains("hidden")) { if (e) e.fertig(false); schlangeLeeren(); sprichtGerade = false; return; }
    sprichtGerade = true;
    Promise.resolve(say(e.text)).catch(() => {}).finally(() => {
      sprichtGerade = false;
      e.fertig(true);
      if (window.Friday?.unterbrochen?.()) { schlangeLeeren(); return; }
      naechste();
    });
  }
  window.addEventListener("friday-stopp", () => { schlangeLeeren(); });
  // Auf den Satz warten, aber nie länger als nötig: mindestens so lange, bis die Teile eingeblendet sind,
  // höchstens 30 s (falls die Stimme hängt). Bei „Friday, stopp“ oder neuem Bau sofort weiter.
  async function imTakt(gesagt, run, mindestens) {
    await Promise.race([Promise.all([gesagt, pause(mindestens)]), pause(30000)]);
    return run === running;
  }

  async function play(entry) {
    const run = ++running;
    let job = entry;
    const neu = !entry.erweiterung || !plan;
    if (neu) {
      zerlegenEnde();
      root.clear(); built = []; wartend = []; autoSpin = true;
      if (innen) rundgangAus({ still: true });
      plan = { titel: "", kennzahlen: [], schritte: [] };
      setupHaus(entry.plan?.haus || null);
      roentgenBlick(false);
      fahrt = null; bauKamera = Boolean(haus) && !leise; blickSchild("");
      // v7.3.0: Brücken & Metallpresse immer in echten Materialien, ohne Gitter (liegt sonst auf dem Fluss).
      bauwerk = Boolean(entry.plan?.bauwerk);
      blenderZeige(null); blenderZu();
      if (entry.plan?.massiv && !solid) { solid = true; const c = $("werkstatt-solid"); if (c) c.checked = true; stil(); }
      if (!haus) grid.visible = !bauwerk;
      bauwerkHimmel(bauwerk && solid);
      if (bauwerk) { pitch = 0.3; yaw = 0.85; }
    } else {
      root.getObjectByName("masse")?.removeFromParent();
      root.children.filter((c) => c.name === "etagenmasse").forEach((c) => c.removeFromParent());
    }
    infoAus();
    schlangeLeeren();
    // v1.136.0: Autos aus Fridays Datenbank → helles Auto-Studio (Seitenansicht, Spiegelboden, Daten).
    if (entry.plan?.studio && window.FridayStudio) {
      plan = { titel: entry.plan.titel, kennzahlen: entry.plan.kennzahlen || [], steckbrief: entry.plan.steckbrief, schritte: [] };
      showFacts(plan);
      setState("STUDIO", "done");
      $("werkstatt-step").textContent = "AUTO-STUDIO";
      setCaption("Auto-Studio: Farbe, Ansicht und Modellreihe unten wählen.");
      if (window.FridayStudio.zeige({ ...entry.plan.studio, jobId: entry.id })) {
        ansage(entry.plan.einleitung);
        ansage(entry.plan.fazit);
        // Echtes 3D-Modell: sofort (Bibliothek) oder sobald Sketchfab fertig ist (höchstens 90 s warten).
        let st = entry.plan.studio;
        const t0 = Date.now();
        while (st.wartet && run === running && Date.now() - t0 < 90000) {
          await pause(1500);
          try { st = (await (await api(`/api/werkstatt/job/${entry.id}`)).json()).plan?.studio || {}; } catch { /* weiter warten */ }
        }
        // v16.10.0: Kevin will Fridays eigenes Auto sehen – ein fremdes Modell nur merken (Knopf „zum Vergleich“)
        if (run === running && st.datei) (window.FridayStudio.fremdMerken || window.FridayStudio.echt)(st.datei);
        if (run === running) blenderWarten(entry.id, run); // v8.4.0: Blender baut das Studio-Auto mit Blaupause nach
        return;
      }
    }
    if (neu && !entry.plan?.studio) window.FridayStudio?.schliessen?.(); // v6.0.0: Auto-Studio lag sonst über dem neuen Bau
    let gezeigt = 0, angesagt = false, fehlversuche = 0, planNr = entry.planNr || 1, geladenId = "";
    if (neu) { modellObj = null; modellId = ""; plan.modell = null; }
    const t0 = Date.now();
    setState("PLANT …", "busy");
    setCaption(entry.erweiterung ? "Ergänze das Modell …" : "Entwurf läuft …");
    while (run === running) {
      // Plan wurde auf dem Server neu gesetzt (z. B. Vorlage statt leerem Entwurf): von vorn aufbauen.
      if ((job.planNr || 1) !== planNr) {
        planNr = job.planNr || 1;
        if (neu) { root.clear(); built = []; wartend = []; plan.schritte = []; if (modellObj && job.plan?.modell?.id === modellId) { root.add(modellObj); built.push({ obj: modellObj, edge: null, edgeBase: 0, y: 0, base: modellObj.scale.clone(), born: 0, src: { form: "modell", name: job.plan.modell.name }, status: "Echtes 3D-Modell" }); } else { modellObj = null; geladenId = ""; } }
        gezeigt = 0;
      }
      const p = job.plan || {};
      if (p.titel && neu) plan.titel = p.titel;
      if (p.steckbrief) plan.steckbrief = p.steckbrief;
      if (p.kennzahlen?.length) plan.kennzahlen = p.kennzahlen;
      if (p.modell) plan.modell = p.modell; // v2.5.0: vor showFacts, damit Urheber + Lizenz sofort in der Infokarte stehen
      if (p.titel || p.kennzahlen?.length) showFacts(plan);
      if (p.einleitung) plan.einleitung = p.einleitung;
      if (p.modell) plan.modell = p.modell;
      if (p.modell && p.modell.id !== geladenId && neu) {
        geladenId = p.modell.id;
        if (p.modell.laenge || job.status === "fertig") {
          // mit echter Länge laden (kommt mit dem Steckbrief) – bis dahin kurz warten
          setState("LÄDT MODELL", "busy");
          await zeigeModell(p.modell, t0);
          if (run !== running) return;
        } else geladenId = "";
      }
      if (job.phase && !gezeigt && !geladenId) setCaption(job.phase);
      if (p.fazit) plan.fazit = p.fazit;
      // Erst die Einleitung ("Sehr gern, Chef. Ein Audi A4 …"), sonst wenigstens der Titel.
      if (!angesagt && (plan.einleitung || (plan.titel && (job.status !== "plant" || job.ohneClaude)))) {
        angesagt = true;
        const einl = ansage(plan.einleitung || `${entry.erweiterung ? "Ich ergänze" : "Ich baue"} ${plan.titel}.`);
        if (job.status === "fertig" && !leise && !(await imTakt(einl, run, 600))) return;
      }
      const schritte = p.schritte || [];
      while (gezeigt < schritte.length && run === running) {
        const s = schritte[gezeigt++];
        if (!s?.teile?.length) continue;
        plan.schritte.push(s);
        setState("BAUT", "busy");
        $("werkstatt-step").textContent = `ABSCHNITT ${gezeigt}${job.status === "fertig" ? ` / ${schritte.length}` : ""}`;
        setCaption(s.status || `Abschnitt ${gezeigt}`);
        const vorher = built.length, cam = { yaw, pitch, dist, target: target.clone() };
        addParts(s.teile, performance.now(), s.status);
        frameModel(); // stellt auch Sichtweite und Schatten passend ein
        if (bauKamera && haus && job.status === "fertig") {
          // Kamera nicht springen lassen: von der aktuellen Stelle aus zur Sichtweise des Schritts fliegen
          ({ yaw, pitch, dist } = cam); target.copy(cam.target);
          bauBlick(built.slice(vorher), s.status, gezeigt, schritte.length);
        }
        const gesagt = ansage(s.sagen || s.status);
        // Fertige Pläne (Wohnung, Haus, Brücke …) laufen im Takt der Stimme: erst wenn Friday den Schritt
        // erklärt hat und die Teile stehen, kommt der nächste. Ohne Stimme reichen 2,2 s pro Schritt.
        if (leise) continue;
        if (job.status === "fertig") { if (!(await imTakt(gesagt, run, $("voice-toggle")?.checked ? 1600 : 2200))) return; }
        else await pause(200);
      }
      if (run !== running) return;
      if (job.status === "fertig" || job.ohneClaude) break;
      if (job.status === "fehler") { setState("FEHLER", "error"); setCaption(job.error || "Das hat nicht geklappt."); return; }
      if (Date.now() - t0 > 240000) { setState("FEHLER", "error"); setCaption("Der Bau dauert zu lange. Versuch es noch einmal."); return; }
      if (!gezeigt && !geladenId) setCaption(`${job.phase || (entry.erweiterung ? "Ergänze …" : "Entwurf läuft …")} ${Math.round((Date.now() - t0) / 1000)} s`);
      await pause(500);
      if (run !== running) return;
      try {
        const res = await api(`/api/werkstatt/job/${entry.id}`);
        if (res.status === 404) { setState("FEHLER", "error"); setCaption("Friday wurde neu gestartet. Bitte noch einmal bauen."); return; }
        job = await res.json();
        fehlversuche = 0;
      } catch {
        if (++fehlversuche > 12) { setState("FEHLER", "error"); setCaption("Friday ist gerade nicht erreichbar."); return; }
      }
    }
    if (run !== running) return;
    if (haus) addDimensions(); // Fahrzeuge & Co.: echte Maße stehen in der Infokarte, keine Extra-Schilder
    if (bauKamera && haus) {
      // Zum Schluss: Gesamtansicht anfliegen, dann langsam weiterdrehen
      const vor = { yaw, pitch, dist, target: target.clone() };
      frameModel();
      const nach = { yaw: SICHT.ende.yaw, pitch: SICHT.ende.pitch, dist, target: target.clone(), weiter: true };
      yaw = vor.yaw; pitch = vor.pitch; dist = vor.dist; target.copy(vor.target);
      kameraFahrt(nach, 2200);
      roentgenBlick(false);
      blickSchild(`📷 ${SICHT.ende.name}`);
      setTimeout(() => { if (run === running) blickSchild(""); }, 4500);
      bauKamera = false;
    } else {
      frameModel();
      setTimeout(() => { if (run === running) frameModel(); }, 900); // nach dem Einblenden der letzten Teile nachjustieren
    }
    $("werkstatt-step").textContent = modellObj ? `ECHTES 3D-MODELL · ${Math.max(1, Math.round((Date.now() - t0) / 1000))} S` : `${built.filter((b) => b.src.form !== "text").length} TEILE · ${Math.max(1, Math.round((Date.now() - t0) / 1000))} S`;
    setState("FERTIG", "done");
    setCaption(haus ? "Fertig. Etagen und Leitungen rechts umschalten." : job.hinweis ? `${job.hinweis} Teil antippen für Details.` : "Fertig. Teil antippen für Details.");
    ansage(plan.fazit || "So, Chef. Fertig.");
    blenderWarten(entry.id, run);
  }

  // v7.3.0 Friday baut mit Blender: der Mac baut dasselbe Modell in Blender nach (Bild, GLB, .blend).
  // v8.4.0 Blender-Bauraum: Blaupause → jeder Bauschritt → Endbild → Bauvideo, live, sobald Blender ein Bild fertig hat.
  // Öffnet sich von selbst mit der Blaupause; unten eine Leiste mit allen Bildern zum Antippen. Knopf „Blender“ = wieder öffnen.
  const blenderKnopf = document.createElement("button");
  blenderKnopf.type = "button"; blenderKnopf.className = "ws-blender hidden"; blenderKnopf.id = "werkstatt-blender";
  box.appendChild(blenderKnopf);
  const blenderBlatt = document.createElement("div");
  blenderBlatt.className = "ws-blender-bild hidden"; blenderBlatt.id = "werkstatt-blender-bild";
  blenderBlatt.innerHTML = '<div class="ws-bl-kopf"><span class="ws-bl-titel"></span><span class="ws-bl-lauf"></span></div><figure><img alt="Blender-Bild"><video class="hidden" controls playsinline muted loop></video><figcaption></figcaption></figure><div class="ws-bl-leiste" role="list"></div><button type="button" class="ws-blender-zu" aria-label="Schließen">✕</button>';
  box.appendChild(blenderBlatt);
  // v8.4.0 Bauvideo: Blender zeigt, wie Friday baut – Teil für Teil, mit Kran, Schweißgerät & Co.
  const videoKnopf = document.createElement("button");
  videoKnopf.type = "button"; videoKnopf.className = "ws-blender ws-bauvideo hidden"; videoKnopf.id = "werkstatt-bauvideo";
  box.appendChild(videoKnopf);
  let blenderStand = null;
  let videoUrl = null;
  let bilderUrl = new Map();   // Nummer → Bild (Object-URL)
  let blZeigt = null;          // Nummer des großen Bildes, "video" oder null
  let blFolgen = true;         // neuestes Bild automatisch groß zeigen, bis Kevin selbst eins antippt
  let blAutoAuf = false;       // pro Bau nur einmal von selbst öffnen
  const blenderVideo = blenderBlatt.querySelector("video");
  const blImg = blenderBlatt.querySelector("img");
  const blLeiste = blenderBlatt.querySelector(".ws-bl-leiste");
  const blCaption = blenderBlatt.querySelector("figcaption");
  const blenderZu = () => { blenderBlatt.classList.add("hidden"); blenderVideo.pause(); };
  const blenderAuf = () => { blenderBlatt.classList.remove("hidden"); blenderMalen(); };
  blenderBlatt.querySelector(".ws-blender-zu").addEventListener("click", blenderZu);
  blenderBlatt.addEventListener("click", (e) => { if (e.target === blenderBlatt) blenderZu(); });
  const ordnerText = () => (blenderStand?.ordner || "").replace(/^\/Users\/[^/]+/, "~");
  const ART_ICON = { blaupause: "📐", schritt: "🔧", fertig: "✅" };
  function blenderMalen() {
    const st = blenderStand;
    const bilder = st?.bilder || [];
    blenderBlatt.querySelector(".ws-bl-titel").textContent = `BLENDER-BAURAUM${plan?.titel ? ` · ${plan.titel}` : ""}`;
    const schritte = bilder.filter((b) => b.art === "schritt").length;
    const v = st?.video;
    blenderBlatt.querySelector(".ws-bl-lauf").textContent =
      st?.status === "baut" ? (bilder.length ? `Blender arbeitet … ${schritte ? `${schritte} Schritte fertig` : "Blaupause fertig"}` : "Blender zeichnet die Blaupause …")
        : st?.status === "wartet" ? "Blender wartet …"
          : v?.status === "baut" ? "Blender filmt das Bauvideo …"
            : st?.status === "fertig" ? `Fertig · ${st.engine || "Blender"} · ${st.dauer_s ?? "?"} s` : "";
    // Leiste: ein Kästchen pro Bild, dazu das Bauvideo
    // v9.3.0: FreeCAD-Maßzeichnung und Godot-Welt als eigene Kacheln
    const fc = st?.freecad;
    const fcDa = fc?.status === "fertig" && fc.zeichnung; // v9.3.0: Godot-Welt liegt still im Archiv, kein Extra-Fenster
    const soll = bilder.length + (v?.status === "fertig" && v.da ? 1 : 0) + (fcDa ? 1 : 0);
    if (blLeiste.children.length !== soll) {
      blLeiste.textContent = "";
      bilder.forEach((b) => {
        const k = document.createElement("button");
        k.type = "button"; k.className = `ws-bl-kachel ${b.art}`; k.dataset.nr = String(b.nr); k.setAttribute("role", "listitem");
        k.title = b.titel || "";
        const i = document.createElement("img"); i.alt = ""; if (bilderUrl.get(b.nr)) i.src = bilderUrl.get(b.nr);
        const t = document.createElement("span");
        t.textContent = b.art === "blaupause" ? "📐 Blaupause" : b.art === "fertig" ? "✅ Fertig" : b.art === "foto" ? "📸 Foto" : `🔧 ${b.nr}`;
        k.append(i, t);
        k.addEventListener("click", () => { blFolgen = b.art === "fertig"; zeigeGross(b.nr); });
        blLeiste.appendChild(k);
      });
      if (v?.status === "fertig" && v.da) {
        const k = document.createElement("button");
        k.type = "button"; k.className = "ws-bl-kachel video"; k.dataset.nr = "video"; k.textContent = "🎥 Bauvideo";
        k.addEventListener("click", () => { blFolgen = false; zeigeVideo(); });
        blLeiste.appendChild(k);
      }
      if (fcDa) {
        const k = document.createElement("button");
        k.type = "button"; k.className = "ws-bl-kachel freecad"; k.dataset.nr = "freecad"; k.textContent = "📐 FreeCAD";
        k.title = "Maßzeichnung aus FreeCAD (dazu FCStd und STEP im Archiv)";
        k.addEventListener("click", () => { blFolgen = false; zeigeFreecad(); });
        blLeiste.appendChild(k);
      }
    } else {
      blLeiste.querySelectorAll(".ws-bl-kachel img").forEach((i) => { const nr = Number(i.parentElement.dataset.nr); if (!i.src && bilderUrl.get(nr)) i.src = bilderUrl.get(nr); });
    }
    blLeiste.querySelectorAll(".ws-bl-kachel").forEach((k) => k.classList.toggle("an", k.dataset.nr === String(blZeigt)));
    if (blZeigt === null && bilder.length) zeigeGross(bilder[bilder.length - 1].nr);
    if (!bilder.length && blZeigt !== "video") { blImg.classList.add("hidden"); blCaption.textContent = "Gleich kommt die Blaupause, Chef."; }
  }
  function zeigeGross(nr) {
    const b = (blenderStand?.bilder || []).find((x) => x.nr === nr);
    if (!b) return;
    blZeigt = nr;
    blenderVideo.pause(); blenderVideo.classList.add("hidden");
    const url = bilderUrl.get(nr);
    blImg.classList.toggle("hidden", !url);
    if (url) blImg.src = url;
    const extra = b.art === "schritt" && b.teile ? ` · ${b.teile} neue Teile (orange umrandet)` : b.art === "fertig" && blenderStand?.ordner ? ` · gespeichert in ${ordnerText()}` : b.art === "blaupause" ? " · Maße, Stückliste, technische Daten" : "";
    blCaption.textContent = `${b.titel || ""}${extra}`;
    blLeiste.querySelectorAll(".ws-bl-kachel").forEach((k) => k.classList.toggle("an", k.dataset.nr === String(nr)));
    blLeiste.querySelector(`.ws-bl-kachel[data-nr="${nr}"]`)?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }
  async function zeigeVideo() {
    const v = blenderStand?.video;
    if (v?.status !== "fertig" || !v.da || !blenderStand.jobId) return;
    if (!videoUrl) {
      blCaption.textContent = "Bauvideo lädt …";
      try { videoUrl = URL.createObjectURL(await (await api(`/api/werkstatt/job/${blenderStand.jobId}/blender/video`)).blob()); }
      catch { setCaption("Das Bauvideo ließ sich nicht laden, Chef."); return; }
    }
    blZeigt = "video";
    blImg.classList.add("hidden");
    blenderVideo.classList.remove("hidden"); blenderVideo.src = videoUrl;
    blCaption.textContent = `So hat Friday gebaut · ${v.sekunden ?? "?"} s Video · gespeichert in ${ordnerText()} (${v.datei || "MP4"})`;
    blLeiste.querySelectorAll(".ws-bl-kachel").forEach((k) => k.classList.toggle("an", k.dataset.nr === "video"));
    blenderVideo.play().catch(() => {});
  }
  let freecadUrl = null;
  async function zeigeFreecad() {
    const fc = blenderStand?.freecad;
    if (fc?.status !== "fertig" || !blenderStand.jobId) return;
    if (!freecadUrl) {
      blCaption.textContent = "Maßzeichnung lädt …";
      try { freecadUrl = URL.createObjectURL(await (await api(`/api/werkstatt/job/${blenderStand.jobId}/freecad/zeichnung`)).blob()); }
      catch { setCaption("Die FreeCAD-Zeichnung ließ sich nicht laden, Chef."); return; }
    }
    blZeigt = "freecad";
    blenderVideo.pause(); blenderVideo.classList.add("hidden");
    blImg.classList.remove("hidden"); blImg.src = freecadUrl;
    const m = (fc.abmessungen_m || []).map((x) => `${x} m`).join(" × ");
    blCaption.textContent = `${fc.programm || "FreeCAD"} · ${fc.teile ?? "?"} Volumenkörper${m ? ` · ${m}` : ""} · FCStd + STEP in ${ordnerText()}/freecad`;
    blLeiste.querySelectorAll(".ws-bl-kachel").forEach((k) => k.classList.toggle("an", k.dataset.nr === "freecad"));
  }
  videoKnopf.addEventListener("click", () => { blenderAuf(); blFolgen = false; zeigeVideo(); });
  // v13.4.0: „Friday, zeig mir das Bauvideo“ → Aktion werkstatt_bauvideo:<job-id> (auch nach einem Neuladen des Dashboards)
  addEventListener("friday-aktionen", (e) => {
    const a = (e.detail?.actions || []).find((x) => typeof x === "string" && x.startsWith("werkstatt_bauvideo:"));
    if (!a) return;
    const id = a.split(":")[1];
    setTimeout(async () => {
      if (String(blenderStand?.jobId) !== String(id)) {
        try { const st = await (await api(`/api/werkstatt/job/${id}/blender`)).json(); if (st && !st.error) { blenderNeu(); blenderZeige({ ...st, jobId: st.jobId ?? id }); } } catch { /* Mac kurz weg */ }
      }
      blenderAuf(); blFolgen = false; zeigeVideo();
    }, 400);
  });
  blenderKnopf.addEventListener("click", () => { if (!blenderKnopf.disabled) blenderAuf(); });
  function blenderZeige(st) {
    blenderStand = st;
    const an = st && ["wartet", "baut", "fertig"].includes(st.status);
    const zahl = st?.bilder?.length || 0;
    blenderKnopf.classList.toggle("hidden", !an);
    blenderKnopf.classList.toggle("bereit", Boolean(zahl || st?.bild));
    blenderKnopf.disabled = !(zahl || st?.bild);
    blenderKnopf.textContent = st?.status === "fertig" ? `🎬 Blender · ${zahl || 1} Bilder` : zahl ? `🎬 Blender baut … ${zahl}` : st?.status === "baut" ? "🎬 Blender zeichnet …" : "🎬 Blender wartet …";
    blenderKnopf.title = zahl ? "Blaupause, jeden Bauschritt und das fertige Bild aus Blender ansehen" : "Blender baut das Modell gerade am Mac nach";
    const v = st?.video;
    const vAn = Boolean(v) && (v.status === "baut" || (v.status === "fertig" && v.da));
    videoKnopf.classList.toggle("hidden", !vAn);
    videoKnopf.classList.toggle("bereit", v?.status === "fertig" && Boolean(v?.da));
    videoKnopf.disabled = !(v?.status === "fertig" && v?.da);
    videoKnopf.textContent = v?.status === "fertig" ? "🎥 Bauvideo" : "🎥 Video entsteht …";
    videoKnopf.title = v?.status === "fertig" ? "Ansehen, wie Friday gebaut hat (Blaupause, Kran und Werkzeuge)" : "Blender filmt gerade, wie Friday baut";
    if (!blenderBlatt.classList.contains("hidden")) blenderMalen();
  }
  function blenderNeu() {
    for (const u of bilderUrl.values()) URL.revokeObjectURL(u);
    bilderUrl = new Map(); blZeigt = null; blFolgen = true; blAutoAuf = false; blLeiste.textContent = "";
    if (videoUrl) { URL.revokeObjectURL(videoUrl); videoUrl = null; }
    if (freecadUrl) { URL.revokeObjectURL(freecadUrl); freecadUrl = null; }
  }
  async function blenderWarten(id, run) {
    blenderZeige(null); blenderZu(); blenderNeu();
    const t0 = Date.now();
    let bildGemeldet = false, blaupauseGemeldet = false;
    // Blaupause nach Sekunden, Schritte nacheinander, Bauvideo nach einigen Minuten (große Bauwerke bis ~15 min)
    while (run === running && Date.now() - t0 < 2400000) {
      let st = null;
      try { st = await (await api(`/api/werkstatt/job/${id}/blender`)).json(); } catch { /* Mac oder Friday kurz weg */ }
      if (run !== running) return;
      if (!st || st.status === "aus" || st.error) { blenderZeige(null); return; }
      st.jobId = id;
      // neue Bilder holen (Blaupause, Schritte, Endbild)
      for (const b of st.bilder || []) {
        if (bilderUrl.has(b.nr)) continue;
        try { bilderUrl.set(b.nr, URL.createObjectURL(await (await api(`/api/werkstatt/job/${id}/blender/bild/${b.nr}`)).blob())); } catch { break; }
        if (run !== running) return;
        if (blFolgen) blZeigt = null; // neuestes Bild groß
        if (b.art === "blaupause" && !blaupauseGemeldet) { blaupauseGemeldet = true; setCaption("Die Blaupause steht, Chef. Jetzt baut Blender Schritt für Schritt."); }
      }
      blenderZeige(st);
      // v9.3.0: nichts klappt von selbst auf – der Knopf „Blender“ zeigt, dass Bilder da sind
      if (st.status === "fehler") {
        setCaption(`Blender: ${st.grund || "hat nicht geklappt"}`);
        if (!(st.bilder || []).length) blenderZeige(null);
        return;
      }
      if (st.status === "fertig") {
        // v10.3.1: Fotos aus dem Blender-Fotostudio (erfundenes Auto) gleich im Auto-Studio zeigen
        const fotos = (st.bilder || []).filter((b) => (b.art === "foto" || b.art === "fertig") && bilderUrl.has(b.nr)).map((b) => ({ url: bilderUrl.get(b.nr), titel: b.art === "fertig" ? "Foto: Heldenbild" : b.titel }));
        if (!bildGemeldet && fotos.length > 1 && window.FridayStudio?.blenderFotos) {
          bildGemeldet = true;
          window.FridayStudio.blenderFotos(fotos.reverse());
          setCaption(`Blender hat ${fotos.length} Fotos von deinem Auto gemacht, Chef.`);
          ansage(`Blender hat ${fotos.length} Fotos von deinem Auto gemacht, Chef. Du findest sie in der Datenkarte.`);
        }
        if (!bildGemeldet) { bildGemeldet = true; setCaption(st.bilder?.length ? `Blender ist fertig, Chef: Blaupause, ${st.bilder.filter((b) => b.art === "schritt").length} Bauschritte und das fertige Bild. Das Bauvideo kommt gleich.` : "Blender ist fertig, Chef. Unten rechts siehst du das Bild. Das Bauvideo kommt gleich."); }
        // Älterer Mac-Agent ohne Schritt-Bilder: nur das Endbild
        if (st.bild && !(st.bilder || []).length && !bilderUrl.has(0)) { bilderUrl.set(0, st.bild); st.bilder = [{ nr: 0, art: "fertig", titel: `Fertig: ${plan?.titel || ""}` }]; blenderZeige(st); }
        const v = st.video;
        if (!st.nachlauf && (!v || v.status === "fertig" || v.status === "fehler")) {
          if (v?.status === "fertig" && v.da) setCaption("Das Bauvideo ist fertig, Chef. Tipp auf „Bauvideo“, dann siehst du, wie ich gebaut habe.");
          return;
        }
      }
      await pause(st.status === "fertig" ? 8000 : 2500);
    }
  }

  function rebuildMaterials() {
    if (!plan) return;
    zerlegenEnde();
    root.clear(); built = []; wartend = [];
    if (modellObj) { modellStil(modellObj); root.add(modellObj); built.push({ obj: modellObj, edge: null, edgeBase: 0, y: 0, base: modellObj.scale.clone(), born: 0, src: { form: "modell", name: plan.modell?.name || "3D-Modell" }, status: "Echtes 3D-Modell" }); }
    plan.schritte.forEach((s) => addParts(s.teile, performance.now() - 2000, s.status));
    if (haus) addDimensions();
    applyHaus();
    infoAus();
  }

  async function request(wunsch, { neu = false } = {}) {
    wunsch = String(wunsch || "").trim();
    if (!wunsch) return;
    // v1.143.0: "zerleg den Motor", "Explosionsansicht" → Zerlege-Labor (nur wenn freigegeben bzw. in Eve)
    // v6.0.0: steht schon ein Modell da (z. B. der Bugatti), wird DAS zerlegt – das Labor nur für seine eigenen Modelle
    if (zerleger && zerleger.befehl(wunsch)) return;
    if (/zerleg|auseinander|explosion/i.test(wunsch) && !window.FridayZerlege?.eigenesModell?.(wunsch) && zerlegen(wunsch)) return;
    if (window.FridayZerlege?.passt(wunsch)) { window.FridayZerlege.befehl(wunsch); return; }
    const erweitern = !neu && $("werkstatt-extend").checked && plan;
    running++;
    setState("PLANT …", "busy");
    setCaption(erweitern ? "Ergänze das Modell …" : "Entwurf läuft …");
    try {
      const res = await api("/api/werkstatt", { method: "POST", body: JSON.stringify({ wunsch, basis: erweitern ? { titel: plan.titel, kennzahlen: plan.kennzahlen, schritte: plan.schritte.map((s) => ({ status: s.status || s.sagen || "" })) } : null }) });
      const r = await res.json();
      if (!r.ok) { setState("FEHLER", "error"); setCaption(r.error || "Das hat nicht geklappt."); return; }
      lastId = r.id;
      play(r);
    } catch { setState("FEHLER", "error"); setCaption("Friday ist gerade nicht erreichbar."); }
  }

  // ---------- Antippen: Details zu einem Teil ----------
  const ray = new THREE.Raycaster();
  let auswahl = null;
  function infoAus() {
    if (auswahl?.edge) { auswahl.edge.material.color.setHex(auswahl.farbe); }
    auswahl = null;
    $("werkstatt-info")?.classList.add("hidden");
  }
  function antippen(e) {
    if (zerleger) { zerleger.tippen(e); return; }
    if (!renderer || !built.length) return;
    const r = renderer.domElement.getBoundingClientRect();
    const m = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(m, camera);
    const ziele = built.filter((b) => b.obj.visible && b.src.form !== "text");
    const hits = ray.intersectObjects(ziele.map((b) => b.obj), true);
    if (window.FridayWerkzeuge?.tippen?.(hits[0] || null)) return; // v9.8.0: z. B. Messen
    infoAus();
    window.FridayWerkzeuge?.gewaehlt?.(null);
    if (!hits.length) return;
    let o = hits[0].object;
    const b = ziele.find((x) => { let k = o; while (k) { if (k === x.obj) return true; k = k.parent; } return false; });
    if (!b) return;
    if (b.edge) { auswahl = { edge: b.edge, farbe: b.edge.material.color.getHex() }; b.edge.material.color.setHex(0xffffff); b.edge.material.opacity = 1; }
    else auswahl = null;
    window.FridayWerkzeuge?.gewaehlt?.(b);
    const el = $("werkstatt-info");
    if (!el) return;
    el.innerHTML = `<small>${escapeHtml(b.status || "Bauteil")}</small><b>${escapeHtml(b.src.name || formName(b.src))}</b>${masse(b.src)}`;
    el.classList.remove("hidden");
  }
  const formName = (p) => ({ box: "Bauteil", zylinder: "Rundteil", kugel: "Kugel", rohr: "Leitung", profil: "Hülle", flaeche: "Fläche" }[p.form] || "Bauteil");
  function masse(p) {
    const f = (n) => Number(n).toLocaleString("de-DE", { maximumFractionDigits: 2 });
    if (p.form === "box" && Array.isArray(p.groesse)) return `<span>${p.groesse.map(f).join(" × ")} m</span>`;
    if (p.form === "zylinder" && p.radius) return `<span>Ø ${f(p.radius * 2)} m</span>`;
    if (p.form === "flaeche" && Array.isArray(p.punkte2d)) { const xs = p.punkte2d.map((q) => q[0]), zs = p.punkte2d.map((q) => q[1]); return `<span>${f(Math.max(...xs) - Math.min(...xs))} × ${f(Math.max(...zs) - Math.min(...zs))} m</span>`; }
    if (p.form === "profil" && Array.isArray(p.punkte2d)) { const xs = p.punkte2d.map((q) => q[0]), ys = p.punkte2d.map((q) => q[1]); return `<span>${f(Math.max(...xs) - Math.min(...xs))} × ${f(p.breite || 0)} × ${f(Math.max(...ys) - Math.min(...ys))} m</span>`; }
    return "";
  }

  // ---------- Öffnen / Schließen ----------
  let lastId = 0;
  function open() {
    box.classList.remove("hidden");
    const sw = $("werkstatt-solid"); if (sw) sw.checked = solid;
    init();
    stil();
    resize();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(loop);
  }
  function close() {
    zerlegenEnde();
    window.FridayWerkzeuge?.aus?.();
    box.classList.add("hidden");
    infoAus();
    cancelAnimationFrame(raf);
    running++; // laufende Ansage beenden
    try { speechSynthesis?.cancel(); } catch { /* egal */ }
  }

  $("werkstatt-open")?.addEventListener("click", open);
  $("werkstatt-x")?.addEventListener("click", close);
  $("werkstatt-form")?.addEventListener("submit", (e) => { e.preventDefault(); const t = $("werkstatt-input"); request(t.value); t.value = ""; });
  $("werkstatt-solid")?.addEventListener("change", (e) => { solid = e.target.checked; roentgenBlick(false); try { localStorage.setItem("friday_werkstatt_massiv", solid ? "1" : "0"); } catch { /* egal */ } stil(); bauwerkHimmel(bauwerk && solid); rebuildMaterials(); });
  // v1.124.0: Vorlagen-Knopf – Haus, Autos, Flugzeuge, Schiffe … sofort und ohne Claude-Guthaben.
  const VORLAGEN = [
    ["🏠", "Haus", "Mehrfamilienhaus mit 4 Etagen und 8 Wohnungen"], ["🏡", "Einfamilienhaus", "bau mir ein Einfamilienhaus"],
    ["🏎️", "Sportwagen", "bau mir einen Sportwagen"], ["🚗", "Auto", "bau mir ein Auto"], ["🚙", "SUV", "bau mir einen SUV"], ["🔋", "E-Auto", "bau mir ein Elektroauto"],
    ["🚛", "LKW", "bau mir einen LKW"], ["🚌", "Bus", "bau mir einen Bus"], ["🏍️", "Motorrad", "bau mir ein Motorrad"], ["🚄", "Zug", "bau mir einen Zug"],
    ["✈️", "Flugzeug", "bau mir ein Flugzeug"], ["🛩️", "Kampfjet", "bau mir einen Kampfjet"], ["🚁", "Helikopter", "bau mir einen Helikopter"], ["🚀", "Rakete", "bau mir eine Rakete"],
    ["🚢", "Containerschiff", "bau mir ein Containerschiff"], ["🛳️", "Kreuzfahrtschiff", "bau mir ein Kreuzfahrtschiff"], ["🛥️", "Motorboot", "bau mir ein Motorboot"], ["⛵", "Segelboot", "bau mir ein Segelboot"], ["🌊", "U-Boot", "bau mir ein U-Boot"],
    // v7.3.0: Bauwerke mit Gelände in echten Materialien
    ["🌉", "Hängebrücke", "baue eine Hängebrücke"], ["🌁", "Schrägseilbrücke", "baue eine Schrägseilbrücke"], ["🌈", "Bogenbrücke", "baue eine Bogenbrücke"],
    ["🚆", "Fachwerkbrücke", "baue eine Fachwerkbrücke"], ["🛣️", "Talbrücke", "baue eine Talbrücke"], ["🏭", "Metallpresse", "baue eine Metallpresse"],
  ];
  // v1.136.0: Auto-Studio – Modellreihen wie auf den TikTok-Bildern (Daten in server/src/autostudio.js).
  VORLAGEN.unshift(["🏁", "BMW M", "BMW M Modellreihe"], ["🏁", "Mercedes-AMG", "Mercedes-AMG Modellreihe"], ["🏁", "Audi RS", "Audi RS Modellreihe"], ["🏁", "VW R", "Volkswagen R Modellreihe"], ["🏁", "Porsche", "Porsche Modellreihe"]);
  const vorlagenBox = $("werkstatt-vorlagen");
  if (vorlagenBox) {
    vorlagenBox.innerHTML = VORLAGEN.map(([ico, name, wunsch], i) => `<button type="button" data-i="${i}" title="${escapeHtml(wunsch)}"${ico === "🏁" ? ' class="ws-studio"' : ""}>${ico} ${escapeHtml(name)}</button>`).join("");
    vorlagenBox.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-i]");
      if (!b) return;
      vorlagenBox.classList.add("hidden");
      request(VORLAGEN[Number(b.dataset.i)][2], { neu: true });
    });
  }
  // v1.125.0: Echte Modelle – Sketchfab-Schlüssel direkt im Vorlagen-Fenster eintragen.
  async function echtZeile() {
    if (!vorlagenBox) return;
    let st = {};
    try { st = await (await api("/api/modelle")).json(); } catch { /* egal */ }
    vorlagenBox.querySelector(".ws-echt")?.remove();
    const d = document.createElement("div");
    d.className = "ws-echt";
    const anzahl = (st.modelle || []).length;
    d.innerHTML = st.sketchfab
      ? `<span>✅ <b>Echte Modelle an</b> (Sketchfab${st.konto ? ` · ${escapeHtml(st.konto)}` : ""}) · ${anzahl} in deiner Bibliothek. Sag einfach, was du sehen willst, z. B. „Lamborghini Huracán“.</span><button type="button" class="ghost small" data-sf="aus">Trennen</button>`
      : `<span>🔑 <b>Echte 3D-Modelle:</b> kostenlosen Sketchfab-Schlüssel einfügen (<a href="https://sketchfab.com/settings/password" target="_blank" rel="noopener">sketchfab.com → Einstellungen → Password &amp; API</a>).${anzahl ? ` ${anzahl} Modell${anzahl > 1 ? "e" : ""} schon da.` : ""}</span><input type="password" autocomplete="off" placeholder="API-Schlüssel"><button type="button" class="werkstatt-go" data-sf="an">Verbinden</button>`;
    vorlagenBox.prepend(d);
    bibliothekZeile(st);
    d.addEventListener("click", async (e) => {
      const b = e.target.closest("button[data-sf]");
      if (!b) return;
      e.stopPropagation();
      b.disabled = true;
      try {
        const r = b.dataset.sf === "an"
          ? await (await api("/api/modelle/sketchfab", { method: "POST", body: JSON.stringify({ token: d.querySelector("input")?.value || "" }) })).json()
          : await (await api("/api/modelle/sketchfab", { method: "DELETE" })).json();
        if (r.ok === false) { setCaption(r.error || "Das hat nicht geklappt."); b.disabled = false; return; }
        setCaption(b.dataset.sf === "an" ? "Sketchfab verbunden. Ab jetzt baue ich mit echten Modellen, Chef." : "Sketchfab getrennt.");
        echtZeile();
      } catch { setCaption("Friday ist gerade nicht erreichbar."); b.disabled = false; }
    });
  }
  // v2.5.0: Feste Modell-Bibliothek (Funde des Werkstatt-Scouts): sofort, ohne Claude, mit Namensnennung.
  const BIB_ICON = { werkzeug: "🛠️", requisite: "🧰", maschine: "⚙️", sportwagen: "🏎️", auto: "🚗", fahrzeugpaket: "🚙", kampfjet: "✈️", raumfahrt: "🚀", roboter: "🤖", natur: "🪨", gebaeude: "🏠", suv: "🚙", motorrad: "🏍️", szene: "🌌", drohne: "🛸", waffe: "🎯", figur: "🗿" };
  function bibliothekZeile(st) {
    vorlagenBox.querySelector(".ws-bib")?.remove();
    const liste = (st.bibliothek || []).filter((m) => !(m.nurMac && istHandy()));
    if (!liste.length) return;
    const d = document.createElement("div");
    d.className = "ws-bib";
    d.innerHTML = `<div class="ws-bib-kopf"><b>🧊 Bibliothek</b><span>Echte Modelle · ohne Claude · Herkunft steht in der Infokarte</span></div>`
      + `<div class="ws-bib-reihe">${liste.map((m) => `<button type="button" data-bib="${escapeHtml(m.id)}"${m.da ? "" : " disabled"} title="${escapeHtml(`${m.name} – ${m.autor} · ${m.lizenz} · ${m.quelle}`)}">`
        + `<span class="ws-bib-ico">${BIB_ICON[m.art] || "🧊"}</span><span class="ws-bib-txt"><b>${escapeHtml(m.name)}</b><small>${m.nurMac ? "💻 nur Mac · " : ""}${escapeHtml(m.lizenz)} · ${escapeHtml(m.quelle)}${m.da ? "" : m.braucht === "sketchfab" ? " · braucht Sketchfab-Schlüssel" : " · lädt …"}</small></span></button>`).join("")}</div>`;
    const echt = vorlagenBox.querySelector(".ws-echt");
    if (echt) echt.after(d); else vorlagenBox.prepend(d);
    d.addEventListener("click", async (e) => {
      const b = e.target.closest("button[data-bib]");
      if (!b || b.disabled) return;
      e.stopPropagation();
      vorlagenBox.classList.add("hidden");
      running++;
      setState("LÄDT MODELL", "busy");
      setCaption("Hole das Modell aus der Bibliothek …");
      try {
        const r = await (await api("/api/werkstatt/modell", { method: "POST", body: JSON.stringify({ id: b.dataset.bib }) })).json();
        if (!r.ok) { setState("FEHLER", "error"); setCaption(r.error || "Das hat nicht geklappt."); return; }
        lastId = r.id;
        play(r);
      } catch { setState("FEHLER", "error"); setCaption("Friday ist gerade nicht erreichbar."); }
    });
    // Fehlt noch etwas (lädt im Hintergrund), nach ein paar Sekunden neu nachsehen.
    if (liste.some((m) => !m.da && !m.braucht)) setTimeout(() => { if (!vorlagenBox.classList.contains("hidden")) echtZeile(); }, 6000);
  }
  $("werkstatt-beispiel")?.addEventListener("click", () => {
    if (!vorlagenBox) return request("Mehrfamilienhaus mit 4 Etagen und 8 Wohnungen", { neu: true });
    vorlagenBox.classList.toggle("hidden");
    if (!vorlagenBox.classList.contains("hidden")) echtZeile();
  });

  // ---------- Hausmodus: Etagen, Ebenen, Schnitt, Grundriss ----------
  let haus = null, etageSel = "alle", ebeneOn = {}, schnittOn = false;
  const clip = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const COLOR_CSS = (name) => `#${(COLORS[name] ?? COLORS.cyan).toString(16).padStart(6, "0")}`;
  const etagenLabel = (nr) => (nr === "alle" ? "Alle" : nr === haus?.dach ? "Dach" : haus?.etagen.find((e) => e.nr === nr)?.kurz || String(nr));

  function setupHaus(h) {
    haus = h;
    const panel = $("werkstatt-haus");
    $("werkstatt-plan")?.classList.add("hidden");
    $("wh-plan")?.classList.remove("on");
    if (!h) { panel?.classList.add("hidden"); box.classList.remove("ist-haus"); schnittOn = false; return; }
    etageSel = "alle"; schnittOn = false;
    ebeneOn = Object.fromEntries(h.ebenen.map((e) => [e.id, true]));
    if (window.innerWidth < 700) panel.open = false;
    box.classList.add("ist-haus");
    $("wh-schnitt").checked = false; $("wh-schnitt-pos").disabled = true; $("wh-schnitt-pos").value = 50;
    $("wh-ebenen").innerHTML = h.ebenen.map((e) => `<label style="color:${COLOR_CSS(e.farbe)}"><input type="checkbox" data-ebene="${escapeHtml(e.id)}" checked><i></i><span style="color:#fff">${escapeHtml(e.name)}</span></label>`).join("");
    const nrs = ["alle", ...h.etagen.map((e) => e.nr), h.dach];
    $("wh-etagen").innerHTML = nrs.map((nr) => `<button type="button" data-etage="${nr}">${escapeHtml(etagenLabel(nr))}</button>`).join("");
    markEtage();
    zeigeKosten(h.kosten);
    panel.classList.remove("hidden");
  }
  // Grobe Kostenschätzung (kommt fertig vom Server).
  function zeigeKosten(k) {
    const el = $("wh-kosten");
    if (!el) return;
    if (!k) { el.classList.add("hidden"); return; }
    const euro = (v) => `${Number(v).toLocaleString("de-DE")} €`;
    const kurz = (v) => (v >= 1e6 ? `${(v / 1e6).toLocaleString("de-DE", { maximumFractionDigits: 2 })} Mio. €` : `${Math.round(v / 1000).toLocaleString("de-DE")} Tsd. €`);
    $("wh-kosten-summe").textContent = `ca. ${kurz(k.summe)}`;
    $("wh-kosten-liste").innerHTML = k.posten.map((p) => `<li><span>${escapeHtml(p.bereich)}</span><b>${euro(p.betrag)}</b></li>`).join("")
      + `<li class="summe"><span>Gesamt (ca. ${k.proM2.toLocaleString("de-DE")} €/m²)</span><b>${euro(k.summe)}</b></li>`
      + `<li><span>Spanne</span><b>${kurz(k.spanne[0])} – ${kurz(k.spanne[1])}</b></li>`;
    $("wh-kosten-hinweis").textContent = `⚠︎ ${k.hinweis}`;
    el.classList.remove("hidden");
  }
  function markEtage() {
    $("wh-etagen")?.querySelectorAll("button").forEach((b) => b.classList.toggle("on", String(etageSel) === b.dataset.etage));
  }

  // Sichtbarkeit je Teil: Ebene an/aus, gewählte Etage, Raum-Beschriftungen nur in der Einzel-Etage.
  function applyHaus() {
    if (!root) return;
    if (haus && wartend.length && etageSel !== "alle") {
      const jetzt = wartend.filter((w) => w.p.etage === etageSel);
      if (jetzt.length) {
        wartend = wartend.filter((w) => w.p.etage !== etageSel);
        const t0 = performance.now() - 2000;
        for (const { p, status } of jetzt) { const part = makePart(p); if (!part) continue; root.add(part.obj); built.push({ edgeBase: 0.35, ...part, y: part.obj.position.y, base: part.obj.scale.clone(), born: t0, src: p, status }); }
      }
    }
    const planes = schnittOn ? [clip] : null;
    for (const b of built) {
      const s = b.src;
      let vis = true;
      if (haus) {
        if (s.ebene && ebeneOn[s.ebene] === false) vis = false;
        if (etageSel === "alle") { if (s.nurEtage) vis = false; }
        else if (s.etage !== undefined && s.etage !== etageSel) vis = false;
        if (innen && s.form === "text") vis = false; // Rundgang: keine Schilder mitten im Blick
        if (innen && s.ebene && !["struktur", "raeume", "moebel"].includes(s.ebene)) vis = false; // Rundgang: Leitungen liegen im Estrich/in der Wand
        if (s.nurInnen && !innen) vis = false; // Decke: nur von innen, sonst sieht man von oben nicht hinein
      }
      b.obj.visible = vis;
      b.obj.traverse((o) => { if (o.material && o.material.clippingPlanes !== planes) { o.material.clippingPlanes = planes; o.material.needsUpdate = true; } });
    }
    const masse = root.getObjectByName("masse");
    if (masse) masse.visible = !haus || etageSel === "alle";
    for (const g of root.children) if (g.name === "etagenmasse") g.visible = !!haus && !innen && etageSel === g.userData.etage && ebeneOn.raeume !== false;
  }

  function updateClip() {
    if (!haus) return;
    const t = Number($("wh-schnitt-pos").value) / 100;
    const T = haus.masse.tiefe;
    // Alles vor der Schnittebene (Straßenseite) wird ausgeblendet.
    clip.constant = -(-T / 2 - 0.5 + t * (T + 1));
  }

  function focusEtage() {
    if (!haus) return;
    if (etageSel === "alle") { frameModel(); return; }
    const e = haus.etagen.find((x) => x.nr === etageSel);
    const y = e ? e.y : haus.dach * 3;
    target.set(0, y + 1, 0);
    dist = Math.max(8, Math.max(haus.masse.breite, haus.masse.tiefe) * 1.25);
  }

  const fl = (v) => Number(v).toLocaleString("de-DE", { maximumFractionDigits: 1 });
  // v16.9.0 – Kevin: „verfeinern und präziser“. Grundriss wie vom Architekten: echte Wandstärken mit
  // Lücken, Fenster (Rahmen + Glaslinie), Türen mit Aufschlag-Bogen, Möbel von oben, Maßketten außen,
  // lichte Raummaße, Nordpfeil und Maßstab. Daten kommen vom Server (etage.plan), alte Pläne gehen weiter.
  const m2 = (v) => Number(v).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  function zeigeGrundriss() {
    if (!haus) return;
    const nr = etageSel === "alle" || etageSel === haus.dach ? 0 : etageSel;
    const e = haus.etagen.find((x) => x.nr === nr) || haus.etagen[0];
    const B = haus.masse.breite, T = haus.masse.tiefe;
    const k = Math.max(B, T) / 40; // Grundgröße für Schrift und Linien
    const padL = k * 6.2, padR = k * 3.4, padO = k * 4.4, padU = k * 8.2; // Rand: links/unten Maßketten, oben Nordpfeil
    const FILL = { wohnen: "#123d52", essen: "#123d52", schlafen: "#2a2350", kind: "#203a2a", kueche: "#3b2a12", bad: "#0f3a4a", wc: "#0f3a4a", flur: "#1a2430", garderobe: "#1a2430", abstell: "#1d1d26", treppenhaus: "#262626", keller: "#1d1d26", technik: "#3b2412" };
    const Y = (z) => T / 2 - z; // Blick von oben, Straßenseite unten
    // v16.9.0: x spiegeln – von oben mit der Straße unten liegt +x links (vorher war der Plan spiegelverkehrt zur 3D-Ansicht)
    const X = (x) => -x;
    const plan = e.plan || null;
    const L = []; // SVG-Teile
    const rect = (r, attr) => L.push(`<rect x="${X(r[2])}" y="${Y(r[3])}" width="${Math.max(0.001, r[2] - r[0])}" height="${Math.max(0.001, r[3] - r[1])}" ${attr}/>`);
    const line = (x1, z1, x2, z2, attr) => L.push(`<line x1="${X(x1)}" y1="${Y(z1)}" x2="${X(x2)}" y2="${Y(z2)}" ${attr}/>`);
    const txt = (x, z, t, fs, attr = "") => L.push(`<text x="${X(x)}" y="${Y(z)}" font-size="${fs}" ${attr}>${escapeHtml(t)}</text>`);

    // Räume (Fläche)
    for (const r of e.raeume) rect(r.rect, `class="raum" fill="${FILL[r.typ] || "#16202a"}" stroke="none"`);
    // Möbel von oben
    for (const m of plan?.moebel || []) {
      if (m.r) rect(m.r, `fill="rgba(255,255,255,.04)" stroke="#a9c3d3" stroke-width="${k * 0.06}"`);
      else L.push(`<circle cx="${X(m.k[0])}" cy="${Y(m.k[1])}" r="${m.k[2]}" fill="none" stroke="#a9c3d3" stroke-width="${k * 0.06}"/>`);
    }
    // Treppe im Einfamilienhaus: Lauf mit Stufenlinien und Pfeil nach oben
    if (plan?.treppe) {
      const t = plan.treppe, x0 = Math.min(t.von[0], t.bis[0]), x1 = Math.max(t.von[0], t.bis[0]), z = t.von[1], h = t.breite / 2;
      rect([x0, z - h, x1, z + h], `fill="#20303c" stroke="#c9d6de" stroke-width="${k * 0.05}"`);
      for (let s2 = 1; s2 < t.stufen; s2++) { const x = x0 + ((x1 - x0) * s2) / t.stufen; line(x, z - h, x, z + h, `stroke="#c9d6de" stroke-width="${k * 0.03}"`); }
      line(t.von[0], z, t.bis[0], z, `stroke="#ffb366" stroke-width="${k * 0.06}" marker-end="url(#gr-pfeil)"`);
    }
    if (plan) {
      // Wände: echte Stücke mit Lücken für Türen und Fenster
      for (const w of plan.waende) rect(w.r, `fill="${w.art === "aussen" ? "#dfe8ee" : "#9fb3bf"}" stroke="none"`);
      // Fenster: zwei Rahmenlinien an den Wandflächen + Glaslinie in der Mitte
      for (const f of plan.fenster) {
        const d = f.dicke / 2;
        if (f.achse === "x") {
          rect([f.t0, f.c - d, f.t1, f.c + d], `fill="#08131c" stroke="#4fd8ff" stroke-width="${k * 0.04}"`);
          line(f.t0, f.c, f.t1, f.c, `stroke="#4fd8ff" stroke-width="${k * 0.05}"`);
        } else {
          rect([f.c - d, f.t0, f.c + d, f.t1], `fill="#08131c" stroke="#4fd8ff" stroke-width="${k * 0.04}"`);
          line(f.c, f.t0, f.c, f.t1, `stroke="#4fd8ff" stroke-width="${k * 0.05}"`);
        }
      }
      // Türen: Türblatt (offen, 90°) + gestrichelter Aufschlag-Bogen; Durchgänge bleiben offen
      for (const t of plan.tueren) {
        if (t.art === "durchgang") continue;
        const w = t.t1 - t.t0, d = t.dicke / 2, s2 = t.auf;
        const farbe = t.art === "tuer" ? "#ffb366" : "#ff8a1e";
        let ax, az, bx, bz, cx, cz; // Scharnier a, Blattende b, geschlossenes Ende c (Wandfläche)
        if (t.achse === "x") { ax = t.t0; az = t.c + s2 * d; bx = t.t0; bz = az + s2 * w; cx = t.t1; cz = az; }
        else { ax = t.c + s2 * d; az = t.t0; bx = ax + s2 * w; bz = t.t0; cx = ax; cz = t.t1; }
        line(ax, az, bx, bz, `stroke="${farbe}" stroke-width="${k * 0.08}"`);
        const sweep = (bx - ax) * (Y(cz) - Y(az)) - (Y(bz) - Y(az)) * (cx - ax) > 0 ? 0 : 1;
        L.push(`<path d="M${X(bx)} ${Y(bz)} A${w} ${w} 0 0 ${1 - sweep} ${X(cx)} ${Y(cz)}" fill="none" stroke="${farbe}" stroke-width="${k * 0.04}" stroke-dasharray="${k * 0.15} ${k * 0.1}"/>`);
      }
    } else {
      L.push(`<rect x="${-B / 2}" y="0" width="${B}" height="${T}" fill="none" stroke="#4fd8ff" stroke-width=".3"/>`);
      for (const r of e.raeume) rect(r.rect, `fill="none" stroke="#4fd8ff" stroke-width=".08"`);
    }
    // Wohnungsgrenzen (gestrichelt) und Installationsschächte
    for (const w of e.wohnungen) rect(w.rect, `fill="none" stroke="#ff8a1e" stroke-width="${k * 0.08}" stroke-dasharray="${k * 0.4} ${k * 0.25}"`);
    for (const [sx, sz] of e.schaechte || []) L.push(`<circle cx="${X(sx)}" cy="${Y(sz)}" r="${k * 0.32}" fill="#3d7dff" stroke="#fff" stroke-width="${k * 0.05}"><title>Installationsschacht</title></circle>`);
    // Beschriftung je Raum: Name, Fläche, lichte Maße
    for (const r of e.raeume) {
      const [x0, z0, x1, z1] = r.rect, w = x1 - x0, d = z1 - z0;
      const lang = Math.max(String(r.name).length, `${m2(r.masse?.[0] || 0)} × ${m2(r.masse?.[1] || 0)}`.length * 0.72, 6);
      const fs = Math.min(k * 0.9, (w * 0.86) / (lang * 0.62), d / 4.2); // Name passt in die Raumbreite
      if (fs < k * 0.22) continue;
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      txt(cx, cz + fs * 1.05, r.name, fs, `font-weight="700"`);
      txt(cx, cz, `${fl(r.flaeche)} m²`, fs * 0.9, `fill="#8fe3ff"`);
      if (r.masse) txt(cx, cz - fs * 1.0, `${m2(r.masse[0])} × ${m2(r.masse[1])}`, fs * 0.72, `fill="#9fb3bf"`);
    }
    // Maßketten außen: unten (Straßenseite) und links, je eine Kette mit Raumachsen + eine Gesamtmaß-Kette
    const fsM = k * 0.62, st = `stroke="#c9d6de" stroke-width="${k * 0.04}"`;
    const kanten = (wert, rand) => [...new Set([rand[0], rand[1], ...e.raeume.flatMap(wert)].map((v) => Math.round(v * 100) / 100))].filter((v) => v >= rand[0] - 0.01 && v <= rand[1] + 0.01).sort((p, q) => p - q);
    const vorne = kanten((r) => (Math.abs(r.rect[1] + T / 2) < 0.06 ? [r.rect[0], r.rect[2]] : []), [-B / 2, B / 2]).map(X).sort((p, q) => p - q); // schon in Bild-x
    const links = kanten((r) => (Math.abs(r.rect[2] - B / 2) < 0.06 ? [r.rect[1], r.rect[3]] : []), [-T / 2, T / 2]); // Räume an der linken Bildseite (+x)
    const tick = (x, y) => L.push(`<line x1="${x - k * 0.22}" y1="${y + k * 0.22}" x2="${x + k * 0.22}" y2="${y - k * 0.22}" ${st}/>`);
    const ketteH = (xs, y) => {
      L.push(`<line x1="${xs[0] - k * 0.3}" y1="${y}" x2="${xs[xs.length - 1] + k * 0.3}" y2="${y}" ${st}/>`);
      xs.forEach((x, i) => { tick(x, y); L.push(`<line x1="${x}" y1="${T}" x2="${x}" y2="${y + k * 0.3}" stroke="#c9d6de" stroke-width="${k * 0.02}" stroke-dasharray="${k * 0.1} ${k * 0.1}"/>`); if (i) { const w = x - xs[i - 1]; if (w > fsM * 2) L.push(`<text x="${(x + xs[i - 1]) / 2}" y="${y - fsM * 0.65}" font-size="${fsM}" fill="#e8eef2">${m2(w)}</text>`); } });
    };
    const ketteV = (zs, x) => {
      const ys = zs.map(Y).sort((p, q) => p - q);
      L.push(`<line x1="${x}" y1="${ys[0] - k * 0.3}" x2="${x}" y2="${ys[ys.length - 1] + k * 0.3}" ${st}/>`);
      ys.forEach((y, i) => { tick(x, y); L.push(`<line x1="${-B / 2}" y1="${y}" x2="${x + k * 0.3}" y2="${y}" stroke="#c9d6de" stroke-width="${k * 0.02}" stroke-dasharray="${k * 0.1} ${k * 0.1}"/>`); if (i) { const h = y - ys[i - 1]; if (h > fsM * 2) L.push(`<text x="${x - fsM * 0.65}" y="${(y + ys[i - 1]) / 2}" font-size="${fsM}" fill="#e8eef2" transform="rotate(-90 ${x - fsM * 0.65} ${(y + ys[i - 1]) / 2})">${m2(h)}</text>`); } });
    };
    if (vorne.length > 2) ketteH(vorne, T + k * 2.2);
    ketteH([-B / 2, B / 2], T + k * 4.2);
    if (links.length > 2) ketteV(links, -B / 2 - k * 2.2);
    ketteV([-T / 2, T / 2], -B / 2 - k * 4.2);
    // Nordpfeil (oben rechts) und Maßstab (unten links)
    const nx = B / 2 + padR * 0.5, ny = -padO * 0.55;
    L.push(`<g transform="translate(${nx} ${ny})"><circle r="${k * 1.1}" fill="none" stroke="#8fc7de" stroke-width="${k * 0.05}"/><path d="M0 ${-k * 1.05} L${k * 0.45} ${k * 0.6} L0 ${k * 0.25} L${-k * 0.45} ${k * 0.6}Z" fill="#ff8a1e"/><text y="${-k * 1.55}" font-size="${fsM}" fill="#8fc7de">N</text></g>`);
    const sm = B >= 25 ? 10 : 5, sx0 = -B / 2, sy = T + k * 6.4;
    for (let i = 0; i < sm; i++) L.push(`<rect x="${sx0 + i}" y="${sy}" width="1" height="${k * 0.3}" fill="${i % 2 ? "#08131c" : "#c9d6de"}" stroke="#c9d6de" stroke-width="${k * 0.03}"/>`);
    L.push(`<text x="${sx0}" y="${sy + k * 0.95}" font-size="${fsM * 0.85}" fill="#8fc7de" style="text-anchor:start">0</text><text x="${sx0 + sm}" y="${sy + k * 0.95}" font-size="${fsM * 0.85}" fill="#8fc7de">${sm} m</text>`);
    L.push(`<text x="${sx0 + sm + k * 1.2}" y="${sy + k * 0.2}" font-size="${fsM * 0.85}" fill="#8fc7de" style="text-anchor:start">▼ Straßenseite · Außenmaß ${m2(B)} × ${m2(T)} m · Raumhöhe 2,75 m · Maße in Metern</text>`);

    const vb = [-B / 2 - padL, -padO, B + padL + padR, T + padO + padU];
    $("wp-svg").innerHTML = `<svg viewBox="${vb.join(" ")}" preserveAspectRatio="xMidYMid meet"><defs><marker id="gr-pfeil" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6Z" fill="#ffb366"/></marker></defs>${L.join("")}</svg>`;
    $("wp-titel").textContent = `GRUNDRISS · ${e.name.toUpperCase()}`;
    const list = e.wohnungen.length > 1 || (e.wohnungen.length && !e.raeume.length)
      ? e.wohnungen.map((w) => `<li><b>${escapeHtml(w.name)}</b><br>${w.zimmer} Zimmer · ${fl(w.flaeche)} m²</li>`)
      : e.raeume.filter((r) => r.typ !== "treppenhaus").map((r) => `<li><b>${escapeHtml(r.name)}</b><br>${fl(r.flaeche)} m²${r.masse ? ` · ${m2(r.masse[0])} × ${m2(r.masse[1])} m` : ""}</li>`);
    const summe = e.raeume.filter((r) => r.typ !== "treppenhaus").reduce((s2, r) => s2 + r.flaeche, 0);
    if (!e.wohnungen.length || e.wohnungen.length === 1) list.push(`<li class="wp-summe"><b>Wohnfläche</b><br>${fl(summe)} m²</li>`);
    $("wp-liste").innerHTML = list.join("");
    $("werkstatt-plan").classList.remove("hidden");
    $("wh-plan").classList.add("on");
  }

  $("wh-etagen")?.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-etage]");
    if (!b) return;
    etageSel = b.dataset.etage === "alle" ? "alle" : Number(b.dataset.etage);
    markEtage(); applyHaus(); focusEtage();
    if (!$("werkstatt-plan").classList.contains("hidden")) zeigeGrundriss();
  });
  $("wh-ebenen")?.addEventListener("change", (e) => {
    const id = e.target?.dataset?.ebene;
    if (!id) return;
    ebeneOn[id] = e.target.checked; applyHaus();
  });
  $("wh-schnitt")?.addEventListener("change", (e) => {
    schnittOn = e.target.checked; $("wh-schnitt-pos").disabled = !schnittOn; updateClip(); applyHaus();
    if (schnittOn) { autoSpin = false; yaw = -Math.PI / 2 + 0.55; pitch = 0.35; } // von vorn auf die Schnittfläche schauen
  });
  $("wh-schnitt-pos")?.addEventListener("input", updateClip);
  $("wh-oben")?.addEventListener("click", () => { autoSpin = false; pitch = 1.45; yaw = -Math.PI / 2; focusEtage(); });
  $("wh-3d")?.addEventListener("click", () => { autoSpin = false; pitch = 0.42; yaw = 0.7; focusEtage(); });
  $("wh-plan")?.addEventListener("click", () => { if ($("werkstatt-plan").classList.contains("hidden")) zeigeGrundriss(); else { $("werkstatt-plan").classList.add("hidden"); $("wh-plan").classList.remove("on"); } });
  $("wp-x")?.addEventListener("click", () => { $("werkstatt-plan").classList.add("hidden"); $("wh-plan").classList.remove("on"); });

  // ---------- v2.6.2: Rundgang (Ich-Perspektive) ----------
  // "Friday, zeig mir die Wohnung von innen" → der Server sagt, welcher Raum (Etage + Nummer).
  // Die Kamera steht in Augenhöhe (1,60 m) am Rand des Raums und schaut quer hindurch Richtung Fenster.
  let massivVorher = false;
  function rundgangLeiste(an, text = "") {
    let bar = $("werkstatt-rundgang");
    if (!an) { bar?.remove(); return; }
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "werkstatt-rundgang";
      bar.className = "werkstatt-rundgang";
      bar.setAttribute("role", "group");
      bar.setAttribute("aria-label", "Rundgang");
      bar.innerHTML = '<button type="button" class="wh-btn" data-rg="vorheriger Raum" aria-label="Vorheriger Raum">◀</button><span class="wr-name"></span><button type="button" class="wh-btn" data-rg="nächster Raum" aria-label="Nächster Raum">▶</button><button type="button" class="wh-btn wr-raus" data-rg="von außen">Raus</button>';
      bar.addEventListener("click", (e) => {
        const b = e.target.closest("[data-rg]");
        if (!b) return;
        if (window.Friday?.send) window.Friday.send(b.dataset.rg, { stimme: true });
        else if (b.dataset.rg === "von außen") rundgangAus();
      });
      box.appendChild(bar);
    }
    bar.querySelector(".wr-name").textContent = text;
  }
  function raumBlick(e, r) {
    const [x0, z0, x1, z1] = r.rect;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, lx = x1 - x0, lz = z1 - z0;
    // Blickrichtung: vom Hausinneren nach außen (dort sind die Fenster). Liegt der Raum mittig (Flur), entlang der langen Seite.
    const B = haus.masse.breite / 2, T = haus.masse.tiefe / 2;
    const rx = Math.abs(cx) / Math.max(1, B), rz = Math.abs(cz) / Math.max(1, T);
    let achse = rz >= rx ? "z" : "x";
    if (Math.max(rx, rz) < 0.25) achse = lz > lx ? "z" : "x";
    const vz = achse === "z" ? (cz >= 0 ? 1 : -1) : 0, vx = achse === "x" ? (cx >= 0 ? 1 : -1) : 0;
    const halb = (achse === "z" ? lz : lx) / 2;
    const zurueck = Math.max(0, halb - 0.45); // 45 cm vor der Wand stehen
    // v6.0.0: aus der Ecke schräg durch den Raum schauen – so sieht man Möbel, Fenster und zwei Wände.
    const quer = (achse === "z" ? lx : lz) / 2, seit = Math.max(0, quer - 0.5);
    const px = achse === "z" ? cx - seit : cx - vx * zurueck, pz = achse === "z" ? cz - vz * zurueck : cz - seit;
    const zx = achse === "z" ? cx + quer * 0.35 : cx + vx * halb, zz = achse === "z" ? cz + vz * halb : cz + quer * 0.35;
    return {
      pos: new THREE.Vector3(px, e.y + 1.6, pz),
      blick: Math.atan2(zz - pz, zx - px),
    };
  }
  // Tageslicht von draußen (heller Himmel) + warmes Deckenlicht im Raum.
  function raumLicht(e, r) {
    if (!e) {
      if (innenLicht) { scene.remove(innenLicht); innenLicht = null; }
      grid.visible = true;
      if (himmelVorher) { scene.background = himmelVorher.bg; scene.fog.color.copy(himmelVorher.fog); ambient.intensity = himmelVorher.amb; himmelVorher = null; }
      return;
    }
    if (!himmelVorher) himmelVorher = { bg: scene.background, fog: scene.fog.color.clone(), amb: ambient.intensity };
    grid.visible = false; // Gitter liegt unter dem Haus und schimmert sonst durch die Fenster
    scene.background = new THREE.Color(0xb9d2e6);
    scene.fog.color.set(0xb9d2e6);
    ambient.intensity = 0.32;
    if (!innenLicht) { innenLicht = new THREE.PointLight(0xffe7c4, 0.9, 14, 1.2); scene.add(innenLicht); }
    const [x0, z0, x1, z1] = r.rect;
    innenLicht.position.set((x0 + x1) / 2, e.y + 2.35, (z0 + z1) / 2);
    innenLicht.distance = Math.max(8, Math.hypot(x1 - x0, z1 - z0) * 2.2);
  }
  function rundgang({ etage = 0, raum = 0 } = {}) {
    if (!haus) return false;
    const e = haus.etagen.find((x) => x.nr === etage) || haus.etagen.find((x) => x.nr === 0);
    const r = e?.raeume?.[raum];
    if (!r?.rect) return false;
    const b = raumBlick(e, r);
    const erst = !innen;
    // v6.0.0: Von innen immer echt (Putz, Parkett, Möbel, Licht) – nicht mehr als Hologramm.
    innen = { pos: erst ? b.pos.clone() : innen.pos, ziel: b.pos, blick: b.blick, neigung: -0.12 };
    if (erst && !solid) { massivVorher = true; solid = true; stil(); rebuildMaterials(); } else if (erst) massivVorher = false;
    raumLicht(e, r);
    autoSpin = false;
    if (camera.fov !== 72) { camera.fov = 72; camera.updateProjectionMatrix(); }
    if (schnittOn) { schnittOn = false; const sc = $("wh-schnitt"); if (sc) sc.checked = false; }
    $("werkstatt-plan")?.classList.add("hidden"); $("wh-plan")?.classList.remove("on");
    etageSel = e.nr; markEtage(); applyHaus();
    infoAus();
    box.classList.add("im-rundgang");
    const name = `${r.name} · ${fl(r.flaeche)} m²`;
    rundgangLeiste(true, name);
    setCaption(`Rundgang: ${name}. Ziehen zum Umschauen.`);
    return true;
  }
  function rundgangAus({ still = false } = {}) {
    if (!innen) return;
    innen = null;
    raumLicht(null);
    camera.fov = 45; camera.updateProjectionMatrix();
    box.classList.remove("im-rundgang");
    rundgangLeiste(false);
    if (massivVorher) { massivVorher = false; solid = false; stil(); if (!still) rebuildMaterials(); }
    if (still) return;
    applyHaus();
    pitch = 0.42; yaw = 0.7; focusEtage();
    setCaption("Wieder draußen. Etagen und Leitungen rechts umschalten.");
  }
  // Vom Sprachbefehl: Werkstatt öffnen, das Haus (falls nötig) still nachladen, dann in den Raum gehen.
  async function innenAnsicht(ziel = {}) {
    open();
    if (!haus || (ziel.id && ziel.id !== lastId)) {
      try {
        const res = await api(`/api/werkstatt/job/${ziel.id}`);
        const job = res.ok ? await res.json() : await (await api("/api/werkstatt/latest")).json();
        if (!job?.plan?.haus) { setCaption("Ich finde das Haus nicht mehr. Bitte noch einmal bauen."); return false; }
        lastId = job.id;
        leise = true;
        try { await play(job); } finally { leise = false; }
      } catch { setCaption("Friday ist gerade nicht erreichbar."); return false; }
    }
    return rundgang(ziel);
  }
  $("wh-rundgang")?.addEventListener("click", () => {
    if (innen) { if (window.Friday?.send) window.Friday.send("von außen", { stimme: true }); else rundgangAus(); return; }
    if (window.Friday?.send) window.Friday.send("zeig mir die Wohnung von innen", { stimme: true });
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !box.classList.contains("hidden")) close(); });

  // Export: triangulierte Geometrie als STL sowie editierbarer Friday-Bauplan als JSON.
  function exportText(name, text, mime) {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
  function exportSTL() {
    if (!root || !built.length) return false;
    root.updateMatrixWorld(true);
    const lines = ["solid friday_cad"];
    let faces = 0;
    const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
    const AB = new THREE.Vector3(), AC = new THREE.Vector3(), N = new THREE.Vector3();
    root.traverse((obj) => {
      if (!obj.isMesh || !obj.visible || obj.userData?.noExport) return;
      const g = obj.geometry;
      const pos = g?.attributes?.position;
      if (!pos) return;
      const index = g.index;
      const count = index ? index.count : pos.count;
      for (let i = 0; i + 2 < count; i += 3) {
        const ia = index ? index.getX(i) : i;
        const ib = index ? index.getX(i + 1) : i + 1;
        const ic = index ? index.getX(i + 2) : i + 2;
        A.fromBufferAttribute(pos, ia).applyMatrix4(obj.matrixWorld);
        B.fromBufferAttribute(pos, ib).applyMatrix4(obj.matrixWorld);
        C.fromBufferAttribute(pos, ic).applyMatrix4(obj.matrixWorld);
        AB.subVectors(B, A); AC.subVectors(C, A); N.crossVectors(AB, AC).normalize();
        if (!Number.isFinite(N.x + N.y + N.z)) continue;
        lines.push(` facet normal ${N.x} ${N.y} ${N.z}`, "  outer loop",
          `   vertex ${A.x} ${A.y} ${A.z}`, `   vertex ${B.x} ${B.y} ${B.z}`,
          `   vertex ${C.x} ${C.y} ${C.z}`, "  endloop", " endfacet");
        faces++;
      }
    });
    if (!faces) return false;
    lines.push("endsolid friday_cad");
    exportText(`${(plan?.titel || "friday-konstruktion").toLowerCase().replace(/[^a-z0-9äöü]+/gi,"-")}.stl`, lines.join("\n"), "model/stl");
    return true;
  }
  function exportJSON() {
    if (!plan) return false;
    const data = { format:"Friday Parametric Build 1", version:"1.205.0", units:"m", createdAt:new Date().toISOString(), plan };
    exportText(`${(plan.titel || "friday-konstruktion").toLowerCase().replace(/[^a-z0-9äöü]+/gi,"-")}.json`, JSON.stringify(data,null,2), "application/json");
    return true;
  }
  function exportButtons() {
    if (box.querySelector("#werkstatt-cad-export")) return;
    const panel = document.createElement("div");
    panel.id = "werkstatt-cad-export";
    panel.style.cssText = "position:absolute;z-index:7;right:16px;bottom:18px;display:flex;gap:7px;flex-wrap:wrap;justify-content:flex-end;max-width:calc(100% - 32px)";
    panel.innerHTML = '<button type="button" id="werkstatt-export-stl" class="werkstatt-go">STL exportieren</button><button type="button" id="werkstatt-export-json" class="werkstatt-go">Bauplan JSON</button>';
    box.appendChild(panel);
    panel.querySelector("#werkstatt-export-stl").addEventListener("click", () => {
      if (!exportSTL()) setCaption("Noch kein exportierbares Modell vorhanden.");
      else setCaption("STL-Datei exportiert. Maßeinheit: Meter.");
    });
    panel.querySelector("#werkstatt-export-json").addEventListener("click", () => {
      if (!exportJSON()) setCaption("Noch kein Bauplan vorhanden.");
      else setCaption("Parametrischer Friday-Bauplan exportiert.");
    });
  }
  // ---------- v6.0.0: Zerlegen – jedes Modell in der Werkstatt (echte 3D-Modelle und Fridays eigene) ----------
  function zerlegenEnde() {
    if (!zerleger) return;
    const z = zerleger; zerleger = null;
    z.ende();
  }
  function zerlegen(befehl = "") {
    if (!renderer || !plan || !built.length) return false;
    if (zerleger) { if (befehl) zerleger.befehl(befehl); return true; }
    if (innen) rundgangAus({ still: true });
    infoAus();
    // Fertig "geborene" Teile: Endlage setzen, damit der Zerleger von der richtigen Stelle aus rechnet
    for (const b of built) { b.obj.scale.copy(b.base); b.obj.position.y = b.y; }
    const echt = modellObj && built.some((b) => b.obj === modellObj);
    const vorgabe = echt ? null : built.filter((b) => b.src.form !== "text" && b.obj.visible).map((b) => ({
      objekt: b.obj, name: b.src.name || formName(b.src), gruppe: b.status || "",
      info: [b.src.info || b.src.beschreibung || "", masse(b.src).replace(/<[^>]+>/g, "")].filter(Boolean).join(" · "),
    }));
    const z = window.FridayZerleger?.starte({
      wurzel: echt ? modellObj : root, host: box, canvas: renderer.domElement, kamera: () => camera,
      vorgabe, name: plan.titel || plan.modell?.name || "", meldung: setCaption,
      nachTeilen: () => { if (echt) modellStil(modellObj); },
      labor: window.FridayZerlege && !haus ? () => { zerlegenEnde(); window.FridayZerlege.open(); } : null,
      beenden: () => zerlegenEnde(),
      amEnde: () => { zgSchilder.forEach((o) => { o.visible = true; }); zgSchilder = []; box.classList.remove("zg-an"); dist = zgDist || dist; $("werkstatt-zerlegen")?.classList.remove("on"); },
    });
    if (!z) return true; // Meldung kam schon ("ein einziges Stück")
    zerleger = z; zgZeit = 0;
    // Beschriftungen bleiben sonst mitten in der Luft stehen → beim Zerlegen ausblenden
    zgSchilder = built.filter((b) => b.src.form === "text" && b.obj.visible).map((b) => b.obj);
    zgSchilder.forEach((o) => { o.visible = false; });
    box.classList.add("zg-an");
    $("werkstatt-zerlegen")?.classList.add("on");
    zgDist = dist; dist = Math.min(zoomMax, dist * 1.7); autoSpin = true;
    if (befehl) z.befehl(befehl);
    return true;
  }

  // Wenn Friday im Chat etwas gebaut hat: Werkstatt öffnen und abspielen.
  // v15.1.0 Kamera → 3D: „von oben / hinten / links / rechts / vorne“ per Sprache (Ziehen mit dem Finger geht immer).
  const ANSICHTEN = { vorne: [0, 0.3], hinten: [Math.PI, 0.3], links: [Math.PI / 2, 0.3], rechts: [-Math.PI / 2, 0.3], oben: [-Math.PI / 2, 1.45], schraeg: [0.7, 0.42], unten: [0.7, 0.05] };
  function ansicht(name) {
    const a = ANSICHTEN[name];
    if (!a || innen) return false;
    autoSpin = false; yaw = a[0]; pitch = a[1];
    return true;
  }

  window.FridayWerkstatt = {
    ansicht,
    zerlegen,
    zerlegenEnde,
    get zerlegt() { return Boolean(zerleger); },
    get hatModell() { return Boolean(plan && built.length && !box.classList.contains("hidden")); },
    async showLatest() {
      try {
        const r = await (await api("/api/werkstatt/latest")).json();
        if (!r || !r.id || r.id === lastId) return;
        lastId = r.id;
        open();
        play(r);
      } catch { /* egal */ }
    },
    play(entry) { open(); play(entry); },
    open() { open(); },
    // v2.8.0 (Modi): eine Vorlage bauen wie über den Vorlagen-Knopf („bau mir ein Einfamilienhaus“).
    bau(wunsch) { open(); if (wunsch) request(String(wunsch), { neu: true }); },
    innen: innenAnsicht,
    aussen() { rundgangAus(); },
    exportSTL,
    exportJSON,
    schliessen() { close(); }, // v9.8.0: „Werkstatt schließen“ (Knopf, Werkzeugleiste, Sprache)
    get offen() { return !box.classList.contains("hidden"); },
    // v9.8.0: für dashboard/werkstatt-werkzeuge.js (Bearbeiten gebauter Sachen)
    _intern: {
      get THREE() { return THREE; }, get scene() { return scene; }, get camera() { return camera; }, get root() { return root; },
      get renderer() { return renderer; }, get built() { return built; }, get plan() { return plan; }, get modellObj() { return modellObj; },
      get box() { return box; }, get solid() { return solid; },
      makePart, formName, masse, labelSprite, setCaption, infoAus,
      stopSpin() { autoSpin = false; },
      /** Ein Teil neu bauen (nach Farbe/Größe/Drehung) – ohne Einblende-Animation. */
      teilNeu(b) {
        const neu = makePart(b.src);
        if (!neu) return null;
        const i = root.children.indexOf(b.obj);
        root.remove(b.obj);
        b.obj.traverse((k) => { if (k.isMesh || k.isLineSegments) k.geometry?.dispose(); });
        if (i >= 0) { root.add(neu.obj); } else root.add(neu.obj);
        Object.assign(b, { obj: neu.obj, edge: neu.edge, edgeBase: neu.edgeBase, y: neu.obj.position.y, base: neu.obj.scale.clone(), born: performance.now() - 2000 });
        return b;
      },
      teilDazu(p, status = "") {
        const t0 = performance.now() - 2000;
        const vorher = built.length;
        addParts([p], t0, status);
        return built.length > vorher ? built[built.length - 1] : null;
      },
      teilWeg(b) { root.remove(b.obj); built = built.filter((x) => x !== b); },
      neuAufbauen() { rebuildMaterials(); },
    },
  };
})();
