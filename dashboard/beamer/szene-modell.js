// Beamer-Szene „Modell“ (v6.9.0): das zuletzt in der Werkstatt gebaute Modell groß als drehendes Hologramm an der Wand.
// Holt /api/werkstatt/latest, baut die Teile wie der Hologramm-Modus der Werkstatt (leuchtende Kanten, durchsichtige Füllung)
// und fragt alle 8 s nach, ob es ein neues Modell gibt.
(() => {
  "use strict";
  window.BeamerSzenen = window.BeamerSzenen || {};

  const COLORS = { cyan: 0x4fd8ff, weiss: 0xf2f6ff, rot: 0xff4d5e, orange: 0xff8a1e, gelb: 0xffd84d, gruen: 0x4dffa6, blau: 0x3d7dff, lila: 0xb57bff, grau: 0x9aa4b2, schwarz: 0x2a2f38, glas: 0x9fe8ff, chrom: 0xd8e2ee, braun: 0xc08850, hellorange: 0xffc078,
    alu: 0xcfe3f5, titan: 0xa9b8c9, kupfer: 0xff9a5c, gummi: 0x5a6270, solar: 0x3d7dff, ziegel: 0xff6a4d, holz: 0xd7a066 };
  const MAX_TEILE = 3000;

  function start(host, daten, ctx) {
    const THREE = ctx.THREE || window.THREE;
    host.style.background = "#000";
    const kopf = document.createElement("div");
    kopf.style.cssText = "position:absolute;left:0;right:0;top:4%;text-align:center;font:700 clamp(28px,5vw,72px)/1.1 system-ui,sans-serif;color:#ff8a1e;text-shadow:0 0 24px rgba(255,138,30,.7);pointer-events:none;z-index:2;padding:0 4%";
    const unter = document.createElement("div");
    unter.style.cssText = "position:absolute;left:0;right:0;bottom:4%;text-align:center;font:500 clamp(16px,2vw,30px) system-ui,sans-serif;color:#4fd8ff;opacity:.85;pointer-events:none;z-index:2";
    host.append(kopf, unter);

    if (!THREE) { kopf.textContent = "3D geht hier nicht"; return { stop() { host.innerHTML = ""; }, update() {} }; }

    let renderer = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    } catch {
      kopf.textContent = "3D geht auf diesem Gerät nicht";
      return { stop() { host.innerHTML = ""; }, update() {} };
    }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setClearColor(0x000000, 1);
    renderer.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
    host.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 2000);
    const root = new THREE.Group();
    scene.add(root);

    let raf = 0, timer = 0, aus = false, schluessel = "", mitte = new THREE.Vector3(), radius = 3;

    function groesse() {
      const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      einpassen();
    }
    const ro = new ResizeObserver(groesse);
    ro.observe(host);

    function einpassen() {
      const fov = camera.fov * Math.PI / 180;
      const hfov = 2 * Math.atan(Math.tan(fov / 2) * camera.aspect);
      const d = radius / Math.sin(Math.min(fov, hfov) / 2) * 1.08;
      camera.near = Math.max(0.01, d / 200); camera.far = d * 20;
      camera.updateProjectionMatrix();
      camera.userData.dist = d;
    }

    function leeren() {
      root.traverse((o) => {
        o.geometry?.dispose?.();
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
      });
      while (root.children.length) root.remove(root.children[0]);
    }

    const v = (a, i, d) => (Array.isArray(a) && Number.isFinite(a[i]) ? Math.max(0.005, a[i]) : d);
    function geometrie(p) {
      if (p.form === "box") return new THREE.BoxGeometry(v(p.groesse, 0, 1), v(p.groesse, 1, 1), v(p.groesse, 2, 1));
      if (p.form === "kugel") return new THREE.SphereGeometry(Math.max(0.005, Number(p.radius) || 0.5), 20, 14);
      if (p.form === "zylinder") {
        const r1 = Math.max(0.002, Number(p.radius) || 0.3), r2 = Number.isFinite(p.radius2) ? Math.max(0, p.radius2) : r1;
        const g = new THREE.CylinderGeometry(r2, r1, Math.max(0.005, Number(p.hoehe) || 1), 32);
        if (p.achse === "x") g.rotateZ(Math.PI / 2);
        if (p.achse === "z") g.rotateX(Math.PI / 2);
        return g;
      }
      if (p.form === "rohr" && Array.isArray(p.punkte) && p.punkte.length >= 2) {
        const pts = p.punkte.filter((q) => Array.isArray(q) && q.every(Number.isFinite));
        if (pts.length < 2) return null;
        const path = new THREE.CurvePath();
        for (let i = 1; i < pts.length; i++) path.add(new THREE.LineCurve3(new THREE.Vector3(...pts[i - 1]), new THREE.Vector3(...pts[i])));
        return new THREE.TubeGeometry(path, Math.max(8, pts.length * 6), Math.max(0.005, (Number(p.dicke) || 0.05) / 2), 8, false);
      }
      const pts = (p.punkte2d || []).filter((q) => Array.isArray(q) && Number.isFinite(q[0]) && Number.isFinite(q[1]));
      if (pts.length < 3) return null;
      if (p.form === "profil") { // Seitenansicht, in der Breite (z) ausgezogen
        const b = Math.max(0.02, Number(p.breite) || 1);
        const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: b, bevelEnabled: false, curveSegments: 6 });
        g.translate(0, 0, -b / 2);
        return g;
      }
      if (p.form === "flaeche") { // Draufsicht, nach oben ausgezogen
        const d = Math.max(0.01, Number(p.dicke) || 0.1);
        const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z))), { depth: d, bevelEnabled: false, curveSegments: 4 });
        g.translate(0, 0, -d / 2); g.rotateX(-Math.PI / 2);
        return g;
      }
      return null;
    }

    function teil(p) {
      const geo = geometrie(p);
      if (!geo) return null;
      const hex = COLORS[p.farbe] ?? COLORS.cyan;
      const g = new THREE.Group();
      const voll = p.form === "rohr" || p.form === "kugel";
      g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: voll ? 0.75 : p.farbe === "glas" ? 0.08 : 0.16, depthWrite: false, blending: THREE.AdditiveBlending })));
      if (!voll) {
        const kante = p.farbe === "schwarz" ? 0x8c97a8 : hex;
        g.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, p.form === "profil" || p.form === "flaeche" ? 32 : 25), new THREE.LineBasicMaterial({ color: kante, transparent: true, opacity: 0.9 })));
      }
      const pos = p.form === "rohr" ? [0, 0, 0]
        : p.form === "profil" ? [0, 0, Array.isArray(p.pos) && Number.isFinite(p.pos[2]) ? p.pos[2] : 0]
        : (Array.isArray(p.pos) && p.pos.length === 3 && p.pos.every(Number.isFinite) ? p.pos : [0, 0.5, 0]);
      g.position.fromArray(pos);
      if (Array.isArray(p.drehung)) g.rotation.set(...[0, 1, 2].map((i) => (Number(p.drehung[i]) || 0) * Math.PI / 180));
      if (Array.isArray(p.skala) && p.skala.length === 3 && p.skala.every((k) => Number.isFinite(k) && k > 0)) g.scale.set(...p.skala.map((k) => Math.min(20, k)));
      return g;
    }

    function zeigeLeer() {
      leeren();
      schluessel = "leer";
      kopf.textContent = "Noch kein Modell gebaut";
      unter.textContent = "Sag: „Friday, bau mir eine Turbine“";
      unter.style.fontSize = "clamp(22px,3.2vw,48px)";
    }

    function baue(job) {
      const teile = [];
      for (const s of job.plan?.schritte || []) for (const p of s.teile || []) if (p && p.form !== "text") teile.push(p);
      const k = `${job.id}|${job.planNr || 1}|${teile.length}`;
      if (k === schluessel) return;
      schluessel = k;
      leeren();
      if (!teile.length) { zeigeLeer(); if (job.status && job.status !== "fertig") unter.textContent = "Friday baut gerade …"; return; }
      let n = 0;
      for (const p of teile.slice(0, MAX_TEILE)) { const o = teil(p); if (o) { root.add(o); n++; } }
      const box = new THREE.Box3().setFromObject(root);
      if (box.isEmpty()) { zeigeLeer(); return; }
      const kugel = box.getBoundingSphere(new THREE.Sphere());
      mitte.copy(kugel.center); radius = Math.max(0.05, kugel.radius);
      einpassen();
      kopf.textContent = String(job.plan?.titel || job.wunsch || "Modell").slice(0, 80);
      unter.style.fontSize = "";
      unter.textContent = `${n} Teile${teile.length > MAX_TEILE ? ` (von ${teile.length})` : ""}${job.status && job.status !== "fertig" ? " · wird noch gebaut" : ""}`;
    }

    async function holen() {
      if (aus) return;
      try {
        const r = await ctx.api("/api/werkstatt/latest");
        const job = r.ok ? await r.json() : null;
        if (aus) return;
        if (!job || !job.plan) zeigeLeer(); else baue(job);
      } catch { if (!schluessel) zeigeLeer(); }
      if (!aus) timer = setTimeout(holen, 8000);
    }

    function bild(ms) {
      if (aus) return;
      const t = ms / 1000;
      const d = camera.userData.dist || 8;
      const a = t * 0.25;
      camera.position.set(mitte.x + Math.cos(a) * d * 0.9, mitte.y + d * 0.35, mitte.z + Math.sin(a) * d * 0.9);
      camera.lookAt(mitte);
      renderer.render(scene, camera);
      raf = requestAnimationFrame(bild);
    }

    groesse();
    holen();
    raf = requestAnimationFrame(bild);

    return {
      stop() {
        aus = true;
        cancelAnimationFrame(raf); clearTimeout(timer); ro.disconnect();
        leeren(); renderer.dispose(); renderer.forceContextLoss?.();
        host.innerHTML = "";
      },
      update() { /* holt selbst alle 8 s */ },
      // nur für Tests: Schleife anhalten und ein Bild zu einer bestimmten Zeit zeichnen
      _bild(ms) { cancelAnimationFrame(raf); aus = false; bild(ms); cancelAnimationFrame(raf); },
    };
  }

  window.BeamerSzenen.modell = { start };
})();
