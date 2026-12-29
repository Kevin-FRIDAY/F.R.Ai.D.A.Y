// F.R.Ai.D.A.Y Bauteil im Detail (v17.5.0) – Kevin: „Zeig mal, wie so ein Brückenteil aufgebaut wird“ und
// „schön detailliert, nicht einfach 2 Klötze hinstellen und sagen fertig“.
// Der Server (server/src/bauteil.js) rechnet die Bauabfolge (Bohrpfähle, Bewehrung, Schalung, Betoniertakte, Lager, Ausbau …)
// und schickt die Aktion bauteil:<id>. Hier baut Three.js sie in einem eigenen Fenster Stück für Stück auf, jede Phase mit
// Karte (Zahlen + Rechenweg) und Ansage. Ziehen dreht die Ansicht, Mausrad/zwei Finger zoomen.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const token = () => { try { return localStorage.getItem("friday_token") || ""; } catch { return ""; } };
  const ease = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  const stimmeAn = () => !!document.getElementById("voice-toggle")?.checked && !!window.Friday?.say;
  const handy = () => matchMedia("(max-width: 760px)").matches;

  // Werkstoffe: Farbe, Metall, Rauheit (+ Durchsicht)
  const WERK = {
    beton: [0xb3aea4, 0, 0.9], beton_hell: [0xd4d0c6, 0, 0.85], beton_frisch: [0x7d7a73, 0, 0.55], bewehrung: [0x8a4a2a, 0.55, 0.55],
    schalung: [0xd2a35c, 0, 0.8], holz_hell: [0xc89a5a, 0, 0.85], gelb: [0xf2c21b, 0.2, 0.5], stahl_grau: [0x868d95, 0.7, 0.45],
    stahl_roh: [0x5d6166, 0.8, 0.55], stahl_rot: [0xb8432b, 0.6, 0.45], stahl_weiss: [0xf0f0ee, 0.5, 0.4], stahl_gruen: [0x3e6a4a, 0.5, 0.5],
    edelstahl: [0xd0d6dc, 0.9, 0.25], seil: [0xc9d1da, 0.9, 0.3], pe: [0x1d1f23, 0, 0.6, 0.55], pe_dunkel: [0x0e0f11, 0, 0.6], ptfe: [0xf4f4f4, 0, 0.3],
    huellrohr: [0x9aa0a6, 0.7, 0.4], glut: [0xffa040, 0, 0.3], abdichtung: [0x1a1b1d, 0, 0.7], asphalt: [0x303236, 0, 0.95], asphalt_fein: [0x3a3c40, 0, 0.9],
    asphalt_rot: [0x8a3b2e, 0, 0.92], markierung: [0xf4f4f0, 0, 0.8], granit: [0x8e8c88, 0, 0.7], gitter: [0x3a3f45, 0.5, 0.5, 0.55],
    metall_schwarz: [0x25272b, 0.6, 0.5], licht: [0xfff6dc, 0, 0.4], alu: [0xc9ced4, 0.85, 0.3], holz_dunkel: [0x6b4a2e, 0, 0.8], stein: [0xa59d8f, 0, 0.9],
  };
  const FARBE = { grau: 0x9aa4b2, rot: 0xb8432b, weiss: 0xeeeeee, schwarz: 0x222222, gelb: 0xf2c21b, blau: 0x3a6dd8, gruen: 0x3e8a4a, braun: 0x6b4a2e };

  let plan = null, S = null, lauf = 0;
  let cur = -1, t0Phase = 0; // aktuelle Phase und ihr Start (performance.now)

  // =================================================================== Fenster
  function fenster() {
    let el = $("bauteil");
    if (el) return el;
    el = document.createElement("section");
    el.id = "bauteil"; el.className = "sheet hidden wr-sheet"; el.setAttribute("aria-label", "Bauteil im Detail");
    el.innerHTML = `<div class="sheet-box wr-box">
      <header class="sheet-top"><h2 id="bt-titel">Bauteil</h2><span id="bt-phase" class="bt-phase"></span><button id="bauteil-x" class="ghost small" title="Schließen">✕</button></header>
      <div class="wr-buehne"><canvas id="bt-canvas"></canvas><div id="bt-schilder"></div><div id="bt-karten"></div><div id="bt-leiste"></div></div>
    </div>`;
    document.body.append(el);
    $("bauteil-x").addEventListener("click", zu);
    return el;
  }
  function zu() {
    lauf++;
    $("bauteil")?.classList.add("hidden");
    plan = null;
    if (S) { cancelAnimationFrame(S.raf); S.ro?.disconnect(); S.renderer.dispose(); S = null; }
  }

  async function starte(id) {
    const nr = ++lauf;
    let p;
    try {
      const r = await fetch(`/api/bauteil/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${token()}` } });
      if (!r.ok) return;
      p = await r.json();
    } catch { return; }
    if (nr !== lauf || !window.THREE) return;
    if (S) { cancelAnimationFrame(S.raf); S.ro?.disconnect(); S.renderer.dispose(); S = null; }
    plan = p;
    const el = fenster();
    el.classList.remove("hidden");
    $("bt-titel").textContent = `${p.titel} · im Detail`;
    $("bt-karten").innerHTML = ""; $("bt-schilder").innerHTML = "";
    $("bt-leiste").innerHTML = p.phasen.map((ph, i) => `<span data-i="${i}">${esc(ph.titel)}</span>`).join("");
    szene();
    cur = -1;
    // erst Fridays kurze Antwort ausreden lassen
    await pause(300);
    while (window.Friday?.sprichtGerade?.()) { await pause(250); if (nr !== lauf) return; }
    for (let i = 0; i < p.phasen.length; i++) {
      if (nr !== lauf) return;
      zuPhase(i);
      const ph = p.phasen[i], t = performance.now();
      const dauer = phasenDauer(i) * 1000;
      if (stimmeAn()) { try { await window.Friday.say(ph.satz); } catch { /* weiter */ } }
      else await pause(Math.max(3500, ph.satz.length * 55));
      const rest = dauer + 600 - (performance.now() - t);
      if (rest > 0) await pause(rest);
    }
  }
  // Wie lange die Bauteile einer Phase brauchen (größtes t0 + dauer)
  function phasenDauer(i) {
    let m = 2;
    for (const s of plan.stuecke) if (s.phase === i) m = Math.max(m, s.t0 + s.dauer);
    return Math.min(16, m);
  }
  function zuPhase(i) {
    cur = i; t0Phase = performance.now();
    const ph = plan.phasen[i];
    $("bt-phase").textContent = `${i + 1}/${plan.phasen.length} · ${ph.titel}`;
    document.querySelectorAll("#bt-leiste span").forEach((s) => s.classList.toggle("an", Number(s.dataset.i) === i));
    document.querySelectorAll("#bt-leiste span").forEach((s) => s.classList.toggle("fertig", Number(s.dataset.i) < i));
    if (ph.karte?.length) {
      $("bt-karten").innerHTML = `<div class="wr-karte"><div class="wp-k-titel">${esc(ph.titel)}</div>${ph.karte.map((z) => `<div class="wp-k-zeile"><span>${esc(z.label)}</span><b>${esc(z.wert)}</b></div>`).join("")}</div>`;
    }
    if (S) S.ziel = blickFuer(i);
  }

  // =================================================================== Szene
  function szene() {
    const T = window.THREE, canvas = $("bt-canvas"), P = plan;
    const renderer = new T.WebGLRenderer({ canvas, antialias: !handy(), alpha: false });
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    renderer.shadowMap.enabled = !handy();
    const scene = new T.Scene();
    scene.background = new T.Color(0x0c1624);
    const gr = Math.max(P.mass.H, P.mass.a, P.mass.b, P.mass.tiefe, 6);
    scene.fog = new T.Fog(0x14212f, gr * 4, gr * 14);
    const cam = new T.PerspectiveCamera(42, 1, 0.05, gr * 40);
    scene.add(new T.HemisphereLight(0xdfe9ff, 0x2b3a22, 0.85));
    const sonne = new T.DirectionalLight(0xfff1dd, 1.15);
    sonne.position.set(-gr, gr * 1.6, gr * 0.9); sonne.castShadow = !handy();
    const sc = sonne.shadow.camera; sc.left = sc.bottom = -gr; sc.right = sc.top = gr; sc.far = gr * 6; sonne.shadow.mapSize.set(2048, 2048);
    scene.add(sonne);

    // Boden. Mit Gründung: halb durchsichtig, Erdschnitt mit Schichten, damit man die Pfähle sieht
    const tiefe = P.mass.tiefe;
    const boden = new T.Mesh(new T.PlaneGeometry(gr * 12, gr * 12), new T.MeshStandardMaterial({ color: 0x56713b, roughness: 1, transparent: tiefe > 0.5, opacity: tiefe > 0.5 ? 0.35 : 1 }));
    boden.rotation.x = -Math.PI / 2; boden.position.y = -0.01; boden.receiveShadow = true;
    scene.add(boden);
    const erde = new T.Group();
    if (tiefe > 0.5) {
      const breit = Math.max(P.mass.a, 10) * 2.2, tief = Math.max(P.mass.b, 10) * 1.6;
      const schicht = [[0, 0.25, 0x4a3a28], [0.25, 0.4, 0x9c7c52], [0.4, 0.75, 0xcdb377], [0.75, 1.05, 0x7a6a58]];
      for (const [von, bis, farbe] of schicht) {
        const h = (bis - von) * (tiefe + 3);
        const m = new T.Mesh(new T.BoxGeometry(breit, h, 0.2), new T.MeshStandardMaterial({ color: farbe, roughness: 1 }));
        m.position.set(0, -von * (tiefe + 3) - h / 2, -tief / 2); erde.add(m);
      }
      const sohle = new T.Mesh(new T.PlaneGeometry(breit, tief), new T.MeshStandardMaterial({ color: 0x2c2418, roughness: 1, transparent: true, opacity: 0.5 }));
      sohle.rotation.x = -Math.PI / 2; sohle.position.y = -(tiefe + 3); erde.add(sohle);
      scene.add(erde);
    }
    // Raster auf dem Boden (1 m / 5 m) – man sieht die echte Größe
    const raster = new T.GridHelper(Math.ceil(gr * 3), Math.ceil(gr * 3) / Math.max(1, Math.round(gr / 20)), 0xff8a1f, 0x324356);
    raster.material.transparent = true; raster.material.opacity = 0.25; raster.position.y = 0.01; scene.add(raster);

    // Kran neben hohen Bauteilen
    let kran = null;
    if (P.mass.H > 10 && P.art === "pfeiler") {
      kran = new T.Group();
      const hK = P.mass.H + 14, x = P.mass.a / 2 + 9, z = -P.mass.b / 2 - 6;
      const gelb = new T.MeshStandardMaterial({ color: 0xf2c21b, roughness: 0.5, metalness: 0.3 });
      const mast = new T.Mesh(new T.BoxGeometry(1.8, hK, 1.8), gelb); mast.position.set(x, hK / 2, z); kran.add(mast);
      const gitter = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(1.8, hK, 1.8, 1, Math.round(hK / 2), 1)), new T.LineBasicMaterial({ color: 0x6b5400 }));
      gitter.position.copy(mast.position); kran.add(gitter);
      const ausleger = new T.Mesh(new T.BoxGeometry(P.mass.a + 30, 1.2, 1.2), gelb); ausleger.position.set(x - (P.mass.a + 30) / 2 + 8, hK + 0.6, z); kran.add(ausleger);
      const gegen = new T.Mesh(new T.BoxGeometry(4, 2.4, 2.4), new T.MeshStandardMaterial({ color: 0x777777 })); gegen.position.set(x + 7, hK + 0.2, z); kran.add(gegen);
      const katze = new T.Mesh(new T.BoxGeometry(1.4, 0.6, 1.4), new T.MeshStandardMaterial({ color: 0x333a40 })); kran.add(katze);
      const seil = new T.Mesh(new T.CylinderGeometry(0.04, 0.04, 1, 6), new T.MeshStandardMaterial({ color: 0x222222 })); kran.add(seil);
      const haken = new T.Mesh(new T.BoxGeometry(0.6, 0.8, 0.6), new T.MeshStandardMaterial({ color: 0xcc2b1d })); kran.add(haken);
      kran.userData = { hK, x, z, katze, seil, haken };
      kran.visible = false; scene.add(kran);
    }

    // Bauteile
    const mats = new Map();
    const mat = (key, farbe) => {
      const k = `${key}|${farbe || ""}`;
      if (mats.has(k)) return mats.get(k);
      const w = WERK[key] || [FARBE[farbe] ?? 0x9aa4b2, 0.1, 0.7];
      const m = new T.MeshStandardMaterial({ color: w[0], metalness: w[1], roughness: w[2], transparent: w[3] != null, opacity: w[3] ?? 1 });
      if (key === "glut") { m.emissive = new T.Color(0xff7a1a); m.emissiveIntensity = 1.6; }
      if (key === "licht") { m.emissive = new T.Color(0xfff2c8); m.emissiveIntensity = 1.2; }
      if (key === "beton_frisch") { m.emissive = new T.Color(0x000000); }
      mats.set(k, m); return m;
    };
    const geo = (s) => {
      if (s.form === "box") return new T.BoxGeometry(1, 1, 1);
      const g = new T.CylinderGeometry(s.radius2 ?? s.radius, s.radius, 1, s.radius > 1 ? 32 : 14);
      return g;
    };
    const items = [], inst = new Map();
    for (const s of P.stuecke) {
      const g = s.form === "box" ? s.groesse : s.achse === "x" ? [s.hoehe, 2 * s.radius, 2 * s.radius] : s.achse === "z" ? [2 * s.radius, 2 * s.radius, s.hoehe] : [2 * s.radius, s.hoehe, 2 * s.radius];
      const it = { s, g, mesh: null };
      if (s.inst) {
        // viele gleiche kleine Teile (Stäbe, Bügel, Schrauben, Litzen) als ein Instanz-Netz je Phase
        const key = `${s.inst}|${s.phase}|${s.mat}|${s.form}|${s.achse || ""}`;
        if (!inst.has(key)) inst.set(key, []);
        inst.get(key).push(it);
        continue;
      }
      const m = new T.Mesh(geo(s), mat(s.mat, s.farbe));
      if (s.form === "zyl" && s.achse === "x") m.geometry.rotateZ(Math.PI / 2);
      if (s.form === "zyl" && s.achse === "z") m.geometry.rotateX(Math.PI / 2);
      if (s.form === "zyl") m.geometry.scale(1, 1, 1);
      m.castShadow = m.receiveShadow = !handy();
      if (Array.isArray(s.drehung)) m.rotation.set(...s.drehung.map((d) => (Number(d) || 0) * Math.PI / 180));
      m.visible = false;
      scene.add(m);
      it.mesh = m;
      if (s.wird) it.matNach = mat(s.wird.mat);
      it.matVor = m.material;
      items.push(it);
    }
    // Zylinder: Geometrie ist Höhe 1 entlang der Achse → Skalierung über Achse
    const instNetze = [];
    for (const [, liste] of inst) {
      liste.sort((a, b) => a.s.t0 - b.s.t0);
      const s0 = liste[0].s;
      const g = s0.form === "box" ? new T.BoxGeometry(1, 1, 1) : new T.CylinderGeometry(1, 1, 1, 8);
      if (s0.form === "zyl" && s0.achse === "x") g.rotateZ(Math.PI / 2);
      if (s0.form === "zyl" && s0.achse === "z") g.rotateX(Math.PI / 2);
      const m = new T.InstancedMesh(g, mat(s0.mat), liste.length);
      m.count = 0; m.castShadow = !handy();
      scene.add(m);
      instNetze.push({ m, liste });
    }

    const dummy = new T.Object3D();
    const anwenden = (it, p) => {
      const s = it.s, m = it.mesh, [gx, gy, gz] = it.g;
      let [x, y, z] = s.pos, sx = gx, sy = gy, sz = gz;
      if (s.form === "zyl") { sx = s.achse === "x" ? s.hoehe : 1; sy = s.achse === "x" || s.achse === "z" ? 1 : s.hoehe; sz = s.achse === "z" ? s.hoehe : 1; if (s.form === "zyl") { sx *= s.achse === "x" ? 1 : 1; } }
      if (s.anim === "wachsen") { const f = Math.max(0.001, p); if (s.form === "zyl" && (s.achse === "x" || s.achse === "z")) { /* liegend: wie lang */ if (s.achse === "x") { x = x - (gx * (1 - f)) / 2; sx *= f; } else { z = z - (gz * (1 - f)) / 2; sz *= f; } } else { y = y - (gy * (1 - f)) / 2; sy *= f; } }
      else if (s.anim === "runter") { const f = Math.max(0.001, p); y = y + (gy * (1 - f)) / 2; sy *= f; }
      else if (s.anim === "lang") { const f = Math.max(0.001, p); x = x - (gx * (1 - f)) / 2; sx *= f; }
      else if (s.anim === "fallen") { y += (1 - p) * Math.max(2, gy * 0.6 + 2); }
      if (m) { m.position.set(x, y, z); m.scale.set(sx, sy, sz); return; }
      dummy.position.set(x, y, z); dummy.rotation.set(0, 0, 0); dummy.scale.set(sx, sy, sz); dummy.updateMatrix();
      return dummy.matrix;
    };
    // Zylinder-Netze: Radius als Skalierung (Geometrie mit Radius des Stücks gebaut → Faktor 1 quer)
    for (const { liste } of instNetze) for (const it of liste) if (it.s.form === "zyl") it.instRadius = it.s.radius;

    const sichtbarAb = (s) => (cur > s.phase ? Infinity : cur === s.phase ? (performance.now() - t0Phase) / 1000 - s.t0 : -1);
    const weg = (s) => s.bisPhase != null && (cur > s.bisPhase || (cur === s.bisPhase && (performance.now() - t0Phase) / 1000 >= (s.bisT || 0)));

    // Schilder
    const schildEl = $("bt-schilder");
    const schilder = P.schilder.map((sh) => { const d = document.createElement("div"); d.className = "wr-schild"; d.textContent = sh.text; d.style.opacity = "0"; schildEl.append(d); return { sh, d, v: new T.Vector3(...sh.pos) }; });

    // Kamera: dreht langsam, Ziehen dreht selbst, Rad/zwei Finger zoomen
    const blick = { dr: 0.7, ho: 0.35, ab: 1, z: new T.Vector3() };
    let selbst = 0, zoom = 1;
    let ziehen = null;
    canvas.addEventListener("pointerdown", (e) => { ziehen = { x: e.clientX, y: e.clientY, dr: blick.dr, ho: blick.ho }; selbst = performance.now(); canvas.setPointerCapture?.(e.pointerId); });
    canvas.addEventListener("pointermove", (e) => { if (!ziehen) return; blick.dr = ziehen.dr - (e.clientX - ziehen.x) * 0.008; blick.ho = Math.max(-0.2, Math.min(1.35, ziehen.ho + (e.clientY - ziehen.y) * 0.005)); selbst = performance.now(); });
    canvas.addEventListener("pointerup", () => { ziehen = null; });
    canvas.addEventListener("wheel", (e) => { e.preventDefault(); zoom = Math.max(0.25, Math.min(3, zoom * (e.deltaY > 0 ? 1.1 : 0.9))); selbst = performance.now(); }, { passive: false });

    S = { renderer, scene, cam, items, instNetze, schilder, kran, erde, boden, raf: 0, ziel: blickFuer(0), blick };
    const groesse = () => { const r = canvas.parentElement.getBoundingClientRect(); renderer.setSize(r.width, r.height, false); cam.aspect = r.width / Math.max(1, r.height); cam.updateProjectionMatrix(); };
    groesse();
    S.ro = new ResizeObserver(groesse); S.ro.observe(canvas.parentElement);

    const bild = (now) => {
      if (!S) return;
      S.raf = requestAnimationFrame(bild);
      const zi = S.ziel;
      blick.z.lerp(new T.Vector3(...zi.mitte), 0.05);
      blick.ab += (zi.ab * zoom - blick.ab) * 0.05;
      if (now - selbst > 4000) blick.dr += 0.0016;
      cam.position.set(blick.z.x + Math.sin(blick.dr) * blick.ab * Math.cos(blick.ho), blick.z.y + Math.sin(blick.ho) * blick.ab, blick.z.z + Math.cos(blick.dr) * blick.ab * Math.cos(blick.ho));
      cam.lookAt(blick.z);
      const tp = (now - t0Phase) / 1000;
      for (const it of items) {
        const s = it.s, a = sichtbarAb(s);
        const an = a >= 0 && !weg(s);
        it.mesh.visible = an;
        if (!an) continue;
        anwenden(it, ease(a / Math.max(0.05, s.dauer)));
        if (it.matNach) it.mesh.material = cur >= s.wird.phase ? it.matNach : it.matVor;
        if (s.mat === "glut") it.mesh.material.emissiveIntensity = 1 + Math.sin(now / 60) * 0.6;
      }
      for (const { m, liste } of instNetze) {
        let n = 0;
        for (const it of liste) {
          const a = sichtbarAb(it.s);
          if (a < 0 || weg(it.s)) continue;
          const mx = anwenden(it, ease(a / Math.max(0.05, it.s.dauer)));
          if (it.s.form === "zyl") { dummy.scale.multiplyScalar(1); const r = it.instRadius; const e = dummy.scale; if (it.s.achse === "x") { e.y = r; e.z = r; } else if (it.s.achse === "z") { e.x = r; e.y = r; } else { e.x = r; e.z = r; } dummy.updateMatrix(); m.setMatrixAt(n++, dummy.matrix); }
          else m.setMatrixAt(n++, mx);
        }
        m.count = n; m.instanceMatrix.needsUpdate = true;
      }
      // Kran: zeigt sich beim Bewehren/Betonieren, Haken pendelt über dem Bauteil
      if (kran) {
        const ph = plan?.phasen[cur]?.art;
        kran.visible = ["bewehrung", "schalung", "betonieren", "kopf"].includes(ph);
        if (kran.visible) {
          const u = kran.userData, hx = Math.sin(now / 2600) * 2, hy = Math.min(u.hK - 2, (ph === "betonieren" ? Math.min(1, tp / 10) * plan.mass.H : plan.mass.H * 0.6) + 6);
          u.katze.position.set(hx, u.hK - 0.2, u.z); u.haken.position.set(hx, hy, u.z);
          u.seil.position.set(hx, (u.hK + hy) / 2, u.z); u.seil.scale.y = u.hK - hy;
        }
      }
      // Erdschnitt nur, solange Gründung gezeigt wird
      if (S.erde) S.erde.visible = plan?.phasen[cur]?.boden || cur <= 1;
      boden.material.opacity = plan?.phasen[cur]?.boden ? 0.35 : 0.92;
      // Schilder projizieren
      const r = canvas.getBoundingClientRect();
      for (const { sh, d, v } of schilder) {
        const an = cur >= sh.phase && (sh.bis == null || cur < sh.bis) && tp > 1;
        d.style.opacity = an ? "1" : "0";
        if (!an) continue;
        const q = v.clone().project(cam);
        d.style.transform = `translate(${((q.x + 1) / 2) * r.width}px, ${((1 - q.y) / 2) * r.height}px)`;
      }
      renderer.render(scene, cam);
    };
    S.raf = requestAnimationFrame(bild);
  }

  // Wohin die Kamera je Phase schaut (Mitte + Abstand)
  function blickFuer(i) {
    const P = plan, M = P.mass, ph = P.phasen[i] || {};
    const gr = Math.max(M.H, M.a, M.b);
    if (ph.art === "pfaehle") return { mitte: [0, -M.tiefe * 0.45, 0], ab: Math.max(M.tiefe, M.a * 2) * 1.6 + 8 };
    if (ph.art === "platte") return { mitte: [0, -1.5, 0], ab: Math.max(M.a, M.b) * 2.2 + 12 };
    if (ph.nah) return { mitte: [0, 1.2, 0], ab: 6 };
    if (["bewehrung", "schalung"].includes(ph.art) && M.H > 12) return { mitte: [0, Math.min(M.H, 12) * 0.5, 0], ab: 22 + Math.max(M.a, M.b) * 2 };
    if (ph.art === "betonieren" && M.H > 12) return { mitte: [0, M.H * 0.5, 0], ab: M.H * 1.25 + 10 };
    if (ph.art === "lager" || ph.art === "kopf") return { mitte: [0, M.H, 0], ab: Math.max(M.a, M.b) * 2.4 + 8 };
    if (ph.art === "ausbau" || ph.art === "belag") return { mitte: [0, M.H + 0.5, 0], ab: Math.max(12, M.b * 2.2) };
    if (ph.rund) return { mitte: [0, Math.max(M.H, 2) * 0.45 - (M.tiefe ? M.tiefe * 0.1 : 0), 0], ab: gr * 1.35 + 10 };
    return { mitte: [0, Math.max(M.H, 2) * 0.5, 0], ab: gr * 1.3 + 8 };
  }

  addEventListener("friday-aktionen", (e) => {
    const a = (e.detail?.actions || []).find((x) => typeof x === "string" && x.startsWith("bauteil:"));
    if (a) starte(a.slice(8));
  });

  window.FridayBauteil = { starte, zu, phase: () => ({ cur, art: plan?.phasen[cur]?.art || null, anzahl: plan?.phasen.length || 0 }), _zuPhase: (i) => zuPhase(i) };
})();
