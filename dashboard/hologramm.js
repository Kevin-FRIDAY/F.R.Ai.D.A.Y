// 08 Hologramm (v17.8.0): Kevins neues Dashboard – nur Schwarz und eine blaue Hologramm-Figur in der Mitte
// (nach Kevins Vorlagebild vom 29.12.2026: „Das ist das Dashboard, das wird nur weiter ausgebaut“).
// Zu sehen: Figur auf einem Sockel mit Ringen, Lichtkegel, aufsteigende Lichtpunkte, oben Logo + Uhr + Datum,
// unten der Zustand (Bereit / Ich höre / Denkt nach / Spricht). Alles andere der Startseite ist ausgeblendet
// (hologramm.css). Antippen der Figur = wie der Reaktor-Knopf (Sprechen). Menü-Knopf bleibt für Fenster/Einstellungen.
// Zeichnet mit three.js (vendor/three.min.js) + Nachleuchten aus vendor/three-extras.js. Pausiert, wenn ein Fenster
// offen ist, die Seite verdeckt ist oder ein anderes Design gewählt wird. Im Flüssig-Modus ohne Nachleuchten.
(() => {
  "use strict";
  const html = document.documentElement;
  const $ = (id) => document.getElementById(id);
  const istAn = () => html.dataset.design === "hologramm";
  const BILD = "designs/hologramm-figur.jpg"; // 620×1740, Füße 25 px über der Unterkante
  const BILD_B = 620, BILD_H = 1740;

  let buehne = null, gl = null, laeuft = false, gebaut = false, ladeFehler = false;

  function ladeSkript(src) {
    return new Promise((ok, nein) => {
      if (document.querySelector(`script[data-hg="${src}"]`)) return ok();
      const s = document.createElement("script");
      s.src = src; s.dataset.hg = src; s.onload = () => ok(); s.onerror = nein;
      document.head.appendChild(s);
    });
  }

  // ---------- Oberfläche (Logo, Uhr, Zustand, Tipp-Fläche) ----------
  function buehneBauen() {
    if (buehne) return;
    buehne = document.createElement("div");
    buehne.id = "hg-buehne";
    buehne.setAttribute("aria-hidden", "false");
    buehne.innerHTML = `
      <div class="hg-logo">F.R.Ai.D.A.Y<small>HOLOGRAMM</small></div>
      <div class="hg-zeit"><b id="hg-uhr">--:--</b><span id="hg-datum"></span></div>
      <div class="hg-linie"></div>
      <button type="button" id="hg-tippen" aria-label="Mit Friday sprechen"></button>
      <div class="hg-status" id="hg-status"><i></i><span>BEREIT</span></div>
      <div class="hg-ecke hg-e1"></div><div class="hg-ecke hg-e2"></div>`;
    document.body.prepend(buehne);
    $("hg-tippen").addEventListener("click", () => $("reactor")?.click());
    uhr(); setInterval(() => { if (istAn() && !document.hidden) uhr(); }, 5000);
    // Zustand aus #state / Klasse am Reaktor übernehmen
    const st = $("state"), re = $("reactor");
    const zustand = () => {
      const modus = (re?.className || "").replace("reactor", "").trim();
      const text = st?.classList.contains("ruhe") || !st?.textContent.trim() ? "Bereit" : st.textContent.trim();
      const s = $("hg-status");
      s.querySelector("span").textContent = text.replace(/[.,!]+$/, "").toUpperCase();
      s.dataset.modus = modus;
      if (gl) gl.modus = modus;
    };
    if (st) new MutationObserver(zustand).observe(st, { childList: true, characterData: true, subtree: true, attributes: true });
    if (re) new MutationObserver(zustand).observe(re, { attributes: true, attributeFilter: ["class"] });
    zustand();
  }

  function uhr() {
    const d = new Date();
    const zwoelf = localStorage.getItem("friday_uhr12") === "1";
    $("hg-uhr").textContent = d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", hour12: zwoelf });
    $("hg-datum").textContent = d.toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "long" }).toUpperCase().replace(",", " ·");
  }

  // ---------- 3D-Szene ----------
  async function szeneBauen() {
    if (gebaut || ladeFehler) return;
    gebaut = true;
    const THREE = window.THREE;
    if (!THREE) { ladeFehler = true; return; }
    const fluessig = html.classList.contains("perf-fluessig");
    if (!fluessig) { try { await ladeSkript("vendor/three-extras.js"); } catch { /* ohne Nachleuchten */ } }

    const cv = document.createElement("canvas");
    cv.id = "hg-leinwand";
    buehne.prepend(cv);
    const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: false, powerPreference: "high-performance" });
    renderer.setClearColor(0x000000, 1);
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50);

    const uni = { t: { value: 0 }, bild: { value: null }, staerke: { value: 1 }, mund: { value: 0 }, augen: { value: 0 }, blick: { value: 0 }, hand: { value: 0 } };
    let tex;
    try { tex = await new THREE.TextureLoader().loadAsync(BILD); } catch { ladeFehler = true; return; }
    tex.anisotropy = 4;
    uni.bild.value = tex;

    // Figur: Bild als Hologramm (Helligkeit = Deckkraft, Farbe aus dem Bild, Streifen, Lichtband, kleines Zucken)
    const FH = 1.854, FW = FH * BILD_B / BILD_H, FY = -0.007 + FH / 2;
    const koerper = new THREE.Group(); scene.add(koerper);
    const figMat = new THREE.ShaderMaterial({
      uniforms: uni, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 u; varying float vY; void main(){ u = uv; vec4 w = modelMatrix * vec4(position, 1.); vY = w.y;
        gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform sampler2D bild; uniform float t; uniform float staerke; uniform float mund; uniform float augen; uniform float blick; uniform float hand; varying vec2 u; varying float vY;
        float hell(vec2 p){ vec3 c = texture2D(bild, p).rgb; return smoothstep(.07, 1., max(c.r, max(c.g, c.b))); }
        void main(){
          float glitch = step(.985, fract(sin(floor(vY*60.) + floor(t*8.)) * 43758.5)) * .004;
          vec2 p = u + vec2(glitch, 0.);
          vec2 pp = vec2(u.x * 620., (1. - u.y) * 1740.);       // Bildpunkt in der Vorlage (620×1740)
          // Mund (Lippen-Linie y≈230, Mitte x≈317): Unterlippe + Kinn wandern nach unten, dazwischen dunkel
          float innen = 0.;
          float mw = clamp(1. - pow((pp.x - 317.) / 21., 2.), 0., 1.);
          if (mund > .001 && mw > 0. && pp.y > 229. && pp.y < 268.) {
            float sy = pp.y - mund * 7. * mw * smoothstep(268., 231., pp.y);
            if (sy < 230.) { innen = mw; sy = 225.; }
            p.y = 1. - sy / 1740.;
          }
          // Augen (291|176 und 345|176): beim Aufschauen wandert die Iris nach oben
          vec2 d1 = pp - vec2(291., 176.), d2 = pp - vec2(345., 176.);
          float imAuge = max(step(dot(d1, d1), 90.), step(dot(d2, d2), 90.));
          p.y -= imAuge * blick * 2.5 / 1740.;
          float v = hell(p) * (1. - innen * .85);
          vec2 e = vec2(1./620., 1./1740.) * 2.;
          float k = abs(hell(p+vec2(e.x,0.)) - hell(p-vec2(e.x,0.))) + abs(hell(p+vec2(0.,e.y)) - hell(p-vec2(0.,e.y)));
          v = pow(v, 1.7) * .62 + k * .9;
          float linien = .82 + .18 * smoothstep(.3, .7, fract(vY * 140.));
          float band = exp(-pow((vY - mod(t * .45, 2.3) + .2) * 10., 2.));
          float flacker = .95 + .05 * sin(t * 29. + vY * 5.);
          float a = (v * linien * flacker + band * v * .5) * staerke;
          vec3 farbe = normalize(texture2D(bild, p).rgb + .001) * 1.6;
          // Augen leuchten auf
          float glanzA = augen * (exp(-dot(d1, d1) / 22.) + exp(-dot(d2, d2) / 22.));
          // linke Hand (aus Fridays Sicht, im Bild rechts bei 528|905) öffnet sich = leuchtet auf
          vec2 dh = pp - vec2(528., 900.);
          float glanzH = hand * v * 1.6 * exp(-dot(dh, dh) / 2600.);
          farbe = mix(farbe, vec3(.85, .95, 1.), clamp(glanzA + glanzH * .6, 0., 1.));
          a += glanzA * 1.4 + glanzH;
          gl_FragColor = vec4(farbe, clamp(a, 0., 1.));
        }`,
    });
    const figur = new THREE.Mesh(new THREE.PlaneGeometry(FW, FH), figMat);
    figur.position.y = FY; koerper.add(figur);

    // Punktwolke aus den hellen Stellen der Figur (gibt etwas Tiefe)
    const pc = document.createElement("canvas"); pc.width = 155; pc.height = 435;
    const px = pc.getContext("2d"); px.drawImage(tex.image, 0, 0, 155, 435);
    const daten = px.getImageData(0, 0, 155, 435).data, pts = [];
    for (let y = 0; y < 435; y++) for (let x = 0; x < 155; x++) {
      const i = (y * 155 + x) * 4, h = Math.max(daten[i], daten[i + 1], daten[i + 2]) / 255;
      if (h > 0.3 && Math.random() < h * 0.5) pts.push((x / 155 - 0.5) * FW, FY + (0.5 - y / 435) * FH, (Math.random() - 0.5) * 0.07);
    }
    const pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    const BLAU = 0x7cc4ff;
    const punkte = new THREE.Points(pg, new THREE.PointsMaterial({ color: BLAU, size: 0.0045, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
    koerper.add(punkte);

    // Sockel mit Ringen, Strich-Kranz und drehendem Bogen
    const sockel = new THREE.Group(); scene.add(sockel);
    const add = (geo, a, farbe = 0xffffff) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: farbe, transparent: true, opacity: a, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; sockel.add(m); return m;
    };
    add(new THREE.RingGeometry(0.42, 0.425, 128), 0.9);
    add(new THREE.RingGeometry(0.5, 0.503, 128), 0.35);
    add(new THREE.RingGeometry(0.62, 0.622, 128), 0.25);
    add(new THREE.RingGeometry(0.3, 0.31, 128), 0.25, BLAU);
    const striche = new THREE.Group(); sockel.add(striche);
    for (let i = 0; i < 72; i++) {
      const lang = i % 6 === 0, w = i / 72 * Math.PI * 2;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.003, lang ? 0.05 : 0.022), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: lang ? 0.8 : 0.4, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
      m.position.set(Math.cos(w) * 0.54, 0, Math.sin(w) * 0.54); m.rotation.x = -Math.PI / 2; m.rotation.z = -w + Math.PI / 2;
      striche.add(m);
    }
    const bogen = add(new THREE.RingGeometry(0.455, 0.47, 64, 1, 0, Math.PI * 0.6), 0.7);
    const glanz = new THREE.Mesh(new THREE.CircleGeometry(0.6, 64), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `varying vec2 u; void main(){ float d = length(u - .5) * 2.; gl_FragColor = vec4(.75, .88, 1., pow(1. - d, 3.) * .2); }`,
    }));
    glanz.rotation.x = -Math.PI / 2; glanz.position.y = 0.001; sockel.add(glanz);
    const kegel = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 1.95, 64, 1, true), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `varying float h; void main(){ h = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `varying float h; void main(){ gl_FragColor = vec4(.8, .9, 1., pow(1. - h, 3.) * .035); }`,
    }));
    kegel.position.y = 0.975; scene.add(kegel);

    // aufsteigende Lichtpunkte
    const N = 380, tp = new Float32Array(N * 3), tv = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const w = Math.random() * 6.283, r = Math.sqrt(Math.random()) * 0.42;
      tp[i * 3] = Math.cos(w) * r; tp[i * 3 + 1] = Math.random() * 2; tp[i * 3 + 2] = Math.sin(w) * r; tv[i] = 0.05 + Math.random() * 0.15;
    }
    const tg = new THREE.BufferGeometry(); tg.setAttribute("position", new THREE.BufferAttribute(tp, 3));
    scene.add(new THREE.Points(tg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.008, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false })));

    // ---------- Globus über der linken Hand (für „zeig mir, was in der Welt passiert“ und alles mit dem Globus) ----------
    const HAND = new THREE.Vector3((590 / BILD_B - 0.5) * FW, FY + (0.5 - 790 / BILD_H) * FH, 0.06);
    const globus = new THREE.Group(); globus.position.copy(HAND); globus.visible = false; scene.add(globus);
    const gMat = new THREE.PointsMaterial({ color: 0x8fd0ff, size: 0.0042, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    const gLinien = new THREE.LineBasicMaterial({ color: 0x5fb4ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    const gRand = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({
      uniforms: { a: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec3 n; varying vec3 vv; void main(){ vec4 w = modelMatrix * vec4(position, 1.); n = normalize(mat3(modelMatrix) * normal); vv = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform float a; varying vec3 n; varying vec3 vv; void main(){ float f = pow(1. - abs(dot(n, vv)), 2.5); gl_FragColor = vec4(.55, .8, 1., (f * .9 + .03) * a); }`,
    }));
    globus.add(gRand);
    { // Breiten-/Längenkreise
      const lp = [];
      for (let b = -60; b <= 60; b += 30) { const r = Math.cos(b * Math.PI / 180), y = Math.sin(b * Math.PI / 180);
        for (let i = 0; i < 64; i++) { const w1 = i / 64 * 6.283, w2 = (i + 1) / 64 * 6.283; lp.push(Math.cos(w1) * r, y, Math.sin(w1) * r, Math.cos(w2) * r, y, Math.sin(w2) * r); } }
      for (let l = 0; l < 180; l += 30) { const w = l * Math.PI / 180;
        for (let i = 0; i < 64; i++) { const a1 = i / 64 * 6.283, a2 = (i + 1) / 64 * 6.283;
          lp.push(Math.cos(a1) * Math.cos(w), Math.sin(a1), Math.cos(a1) * Math.sin(w), Math.cos(a2) * Math.cos(w), Math.sin(a2), Math.cos(a2) * Math.sin(w)); } }
      const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.Float32BufferAttribute(lp, 3));
      globus.add(new THREE.LineSegments(lg, gLinien));
    }
    // Land als Lichtpunkte (Landmaske aus vendor/klimazonen.json, 0,5°-Raster; „.“ = Meer)
    fetch("vendor/klimazonen.json").then((r) => r.json()).then((d) => {
      const { spalten, zeilen, zeilenRle } = d.raster, land = new Uint8Array(spalten * zeilen);
      for (let z = 0; z < zeilen; z++) { let x = 0; for (const [, n, ch] of zeilenRle[z].matchAll(/(\d*)(\S)/g)) { const k = n ? +n : 1; if (ch !== ".") land.fill(1, z * spalten + x, z * spalten + x + k); x += k; } }
      const lp = [], N2 = 9000;
      for (let i = 0; i < N2; i++) {
        const y = 1 - (i + 0.5) / N2 * 2, r = Math.sqrt(1 - y * y), w = i * 2.39996;
        const lat = Math.asin(y) * 180 / Math.PI, lon = ((w * 180 / Math.PI) % 360) - 180;
        const zi = Math.min(zeilen - 1, Math.floor((90 - lat) / 0.5)), si = Math.min(spalten - 1, Math.floor((lon + 180) / 0.5));
        if (land[zi * spalten + si]) lp.push(Math.cos(w) * r, y, Math.sin(w) * r);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(lp, 3));
      globus.add(new THREE.Points(g, gMat));
    }).catch(() => { /* dann nur Gitter */ });
    // Lichtfaden von der Hand zum Globus
    const faden = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.012, 1, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0x9fd6ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    scene.add(faden);
    const handPunkt = new THREE.Vector3((528 / BILD_B - 0.5) * FW, FY + (0.5 - 880 / BILD_H) * FH, 0.03);

    let comp = null, bloom = null;
    if (!fluessig && THREE.EffectComposer && THREE.UnrealBloomPass) {
      comp = new THREE.EffectComposer(renderer);
      comp.addPass(new THREE.RenderPass(scene, cam));
      bloom = new THREE.UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.5, 0.55);
      comp.addPass(bloom);
    }

    function groesse() {
      const w = innerWidth, h = innerHeight, schmal = w < 600;
      const dpr = Math.min(devicePixelRatio || 1, schmal ? 1.5 : 2);
      renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
      if (comp) { comp.setPixelRatio(dpr); comp.setSize(w, h); }
      cam.fov = schmal ? 40 : 30; cam.aspect = w / h;
      cam.position.set(0, 0.95, schmal ? 4.6 : 4.4); cam.lookAt(0, 0.86, 0);
      cam.updateProjectionMatrix();
    }
    groesse();
    addEventListener("resize", () => { if (istAn()) groesse(); });

    const t0 = performance.now();
    let zuletzt = 0, staerke = 1, mund = 0, silbe = 0, silbeBis = 0;
    const ss = (a, b, x) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
    gl = {
      modus: "", intro: 0, // intro = Startzeit (ms) der Globus-Szene, 0 = aus
      bild(jetzt) {
        const t = (jetzt - t0) / 1000, dt = zuletzt ? Math.min(0.05, (jetzt - zuletzt) / 1000) : 0.016;
        zuletzt = jetzt;
        // Spricht = Figur leuchtet kräftiger und pulsiert leicht, hört zu = etwas heller
        const ziel = this.modus === "speaking" ? 1.25 + Math.sin(t * 9) * 0.08 : this.modus === "listening" ? 1.12 : this.modus === "thinking" ? 1 + Math.sin(t * 4) * 0.06 : 1;
        staerke += (ziel - staerke) * Math.min(1, dt * 6);
        uni.t.value = t; uni.staerke.value = staerke;
        // Mund: beim Sprechen Silben-Takt (zufällige Öffnung alle 90–220 ms), sonst zu
        if (this.modus === "speaking") {
          if (jetzt > silbeBis) { silbe = Math.random() < 0.18 ? 0.05 : 0.35 + Math.random() * 0.65; silbeBis = jetzt + 90 + Math.random() * 130; }
        } else silbe = 0;
        mund += (silbe - mund) * Math.min(1, dt * 18);
        uni.mund.value = mund;
        // Globus-Szene: Hand öffnet sich → Globus schwebt darüber → sie schaut hoch, Augen leuchten → Globus öffnet sich
        const s = this.festS != null ? this.festS : this.intro ? (jetzt - this.intro) / 1000 : -1; // festS nur für Test-Bilder
        if (s >= 0) {
          const handA = ss(0, 0.6, s) * (1 - ss(3.0, 3.6, s));
          const gA = ss(0.4, 1.4, s) * (1 - ss(2.9, 3.4, s));
          const groesse = 0.085 * (0.25 + 0.75 * ss(0.4, 1.4, s)) * (1 + ss(2.4, 3.2, s) * 1.6);
          uni.hand.value = handA;
          uni.augen.value = ss(1.4, 1.9, s) * (1 - ss(3.4, 4.2, s));
          uni.blick.value = ss(1.2, 1.8, s) * (1 - ss(3.4, 4.2, s));
          globus.visible = gA > 0.001;
          globus.scale.setScalar(groesse);
          globus.position.y = HAND.y + Math.sin(t * 2) * 0.006 + ss(2.4, 3.2, s) * 0.05;
          globus.rotation.y = t * 0.6; globus.rotation.x = 0.35;
          gMat.opacity = gA * 0.95; gLinien.opacity = gA * 0.28; gRand.material.uniforms.a.value = gA;
          const fA = ss(0.3, 0.9, s) * (1 - ss(2.2, 2.8, s));
          faden.material.opacity = fA * 0.35;
          const oben = globus.position.clone().add(new THREE.Vector3(0, -groesse, 0));
          faden.position.copy(handPunkt).add(oben).multiplyScalar(0.5);
          faden.scale.set(1, Math.max(0.001, oben.distanceTo(handPunkt)), 1);
          faden.lookAt(oben); faden.rotateX(Math.PI / 2);
          if (s > 2.6 && !this.aufGemeldet) { this.aufGemeldet = true; this.beiAuf?.(globus.position.clone().project(cam)); }
          if (s > 4.4) { this.intro = 0; this.aufGemeldet = false; uni.hand.value = uni.augen.value = uni.blick.value = 0; globus.visible = false; faden.material.opacity = 0; }
        }
        punkte.rotation.y = Math.sin(t * 0.4) * 0.08;
        koerper.position.y = Math.sin(t * 1.2) * 0.008;
        striche.rotation.y = t * (this.modus === "thinking" ? 0.6 : 0.15);
        bogen.rotation.z = -t * 0.6;
        for (let i = 0; i < N; i++) tp[i * 3 + 1] = (tp[i * 3 + 1] + tv[i] * dt) % 2;
        tg.attributes.position.needsUpdate = true;
        if (comp) comp.render(); else renderer.render(scene, cam);
      },
    };
    weiter();
  }

  // Pause, wenn ein Fenster offen ist (verdeckt die Startseite) oder die Seite im Hintergrund liegt
  const fensterOffen = () => Boolean(document.querySelector(".sheet:not(.hidden):not(.set-mini)")) ||
    (!$("lage")?.classList.contains("hidden") && !(gl && gl.intro));
  const pausiert = () => !istAn() || document.hidden || fensterOffen();

  // Lagezentrum/Globus geht auf → erst die Szene über der Hand, dann öffnet sich der Globus aus ihrer Hand heraus.
  // Gilt für alles, was den Globus öffnet (Sprache, Menü, Welt-Runde, Länder …), weil es am Fenster selbst hängt.
  let lageWarOffen = false;
  function lageBeobachten() {
    const lage = $("lage");
    if (!lage) return;
    lageWarOffen = !lage.classList.contains("hidden");
    new MutationObserver(() => {
      const offen = !lage.classList.contains("hidden");
      if (offen && !lageWarOffen && istAn() && gl && !gl.intro) {
        html.classList.add("hg-intro");
        html.classList.remove("hg-auf");
        gl.intro = performance.now(); gl.aufGemeldet = false;
        gl.beiAuf = (ndc) => {
          html.style.setProperty("--hg-x", `${((ndc.x + 1) / 2 * 100).toFixed(1)}%`);
          html.style.setProperty("--hg-y", `${((1 - ndc.y) / 2 * 100).toFixed(1)}%`);
          html.classList.remove("hg-intro");
          html.classList.add("hg-auf");
          setTimeout(() => html.classList.remove("hg-auf"), 1100);
        };
        // Sicherheitsnetz: spätestens nach 4 s ist das Lagezentrum sichtbar
        setTimeout(() => { if (html.classList.contains("hg-intro")) { html.classList.remove("hg-intro"); } }, 4000);
        weiter();
      }
      if (!offen) { html.classList.remove("hg-intro", "hg-auf"); if (gl) gl.intro = 0; weiter(); }
      lageWarOffen = offen;
    }).observe(lage, { attributes: true, attributeFilter: ["class"] });
  }
  let letzteZeit = 0;
  function weiter() {
    if (laeuft || !gl || pausiert()) return;
    laeuft = true;
    const takt = html.classList.contains("perf-fluessig") || innerWidth < 600 ? 33 : 16;
    const schritt = (jetzt) => {
      if (pausiert()) { laeuft = false; return; }
      if (jetzt - letzteZeit >= takt - 2) { letzteZeit = jetzt; gl.bild(jetzt); }
      requestAnimationFrame(schritt);
    };
    requestAnimationFrame(schritt);
  }

  function zustand() {
    if (!istAn()) return;
    buehneBauen();
    szeneBauen().then(weiter);
    weiter();
  }

  function start() {
    zustand();
    lageBeobachten();
    new MutationObserver(zustand).observe(html, { attributes: true, attributeFilter: ["data-design"] });
    // Fenster zu → weiterzeichnen
    new MutationObserver(() => { if (istAn()) weiter(); }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["class"] });
    document.addEventListener("visibilitychange", weiter);
  }
  window.FridayHologramm = { an: istAn, _bild: () => gl && gl.bild(performance.now()), _gl: () => gl };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})();
