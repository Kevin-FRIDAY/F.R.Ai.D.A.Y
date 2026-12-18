// Beamer-Szene „kern“: Fridays leuchtender Kern (wie /core.html), groß an der Wand.
// Neon-Orange mit türkisen Ringen; pulsiert je nach Zustand (bereit / hört / denkt / spricht).
(() => {
  "use strict";
  window.BeamerSzenen = window.BeamerSzenen || {};
  const LABEL = { "": "Bereit", listening: "Ich h\u00f6re", thinking: "Denke nach", speaking: "Spricht" };
  const ORANGE = 0xff8a1e, TUERKIS = 0x4fd8ff;

  window.BeamerSzenen.kern = {
    start(host, daten, ctx) {
      const THREE = (ctx && ctx.THREE) || window.THREE;
      host.style.background = "#000";
      const wort = document.createElement("div");
      wort.style.cssText = "position:absolute;left:0;right:0;bottom:7%;text-align:center;font:600 clamp(28px,5vw,96px) ui-monospace,Menlo,monospace;letter-spacing:.3em;text-transform:uppercase;color:#ffb366;text-shadow:0 0 18px #ff8a1e,0 0 42px rgba(255,138,30,.6);pointer-events:none";
      const titel = document.createElement("div");
      titel.textContent = "F.R.Ai.D.A.Y";
      titel.style.cssText = "position:absolute;left:0;right:0;top:6%;text-align:center;font:500 clamp(16px,2.2vw,40px) ui-monospace,Menlo,monospace;letter-spacing:.5em;color:#4fd8ff;opacity:.85;text-shadow:0 0 14px #4fd8ff;pointer-events:none";
      let modus = ctx && ctx.modus ? ctx.modus() || "" : "";
      const zeigeWort = () => { wort.textContent = LABEL[modus] !== undefined ? LABEL[modus] : LABEL[""]; };
      zeigeWort();

      // Ohne WebGL/Three: einfacher CSS-Kreis, damit die Wand nicht leer bleibt.
      let renderer = null;
      try { if (THREE) renderer = new THREE.WebGLRenderer({ antialias: true }); } catch { renderer = null; }
      if (!renderer) {
        const kreis = document.createElement("div");
        kreis.style.cssText = "position:absolute;left:50%;top:46%;width:30vmin;height:30vmin;transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(circle,#ffd2a0 0%,#ff8a1e 35%,rgba(255,138,30,.15) 65%,transparent 72%);box-shadow:0 0 80px #ff8a1e";
        host.append(kreis, titel, wort);
        const ab = ctx?.onModus?.((m) => { modus = m || ""; zeigeWort(); });
        return { stop() { ab?.(); kreis.remove(); titel.remove(); wort.remove(); host.style.background = ""; }, update() {} };
      }

      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      renderer.setClearColor(0x000000, 1);
      const cv = renderer.domElement;
      cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
      cv.setAttribute("aria-hidden", "true");
      host.append(cv, titel, wort);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
      const core = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 48), new THREE.MeshBasicMaterial({ color: ORANGE }));
      const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(1.35, 2), new THREE.MeshBasicMaterial({ color: TUERKIS, wireframe: true, transparent: true, opacity: 0.35 }));
      const gc = document.createElement("canvas"); gc.width = gc.height = 256;
      const gx = gc.getContext("2d"), grad = gx.createRadialGradient(128, 128, 0, 128, 128, 128);
      grad.addColorStop(0, "rgba(255,200,140,1)"); grad.addColorStop(0.25, "rgba(255,138,30,.55)"); grad.addColorStop(0.6, "rgba(255,138,30,.12)"); grad.addColorStop(1, "rgba(255,138,30,0)");
      gx.fillStyle = grad; gx.fillRect(0, 0, 256, 256);
      const glowTex = new THREE.CanvasTexture(gc);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
      glow.renderOrder = -1;
      scene.add(glow, core, shell);
      const rings = [2.1, 2.5, 2.95].map((r, i) => {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.014, 8, 140), new THREE.MeshBasicMaterial({ color: i === 1 ? 0xffffff : TUERKIS, transparent: true, opacity: 0.6 - i * 0.12 }));
        ring.rotation.x = 1.1 + i * 0.5; ring.rotation.y = i * 0.8;
        scene.add(ring);
        return ring;
      });
      const N = 600, pos = new Float32Array(N * 3);
      for (let i = 0; i < N; i++) {
        const r = 2.2 + Math.random() * 2.4, a = Math.random() * Math.PI * 2, b = Math.acos(2 * Math.random() - 1);
        pos[i * 3] = r * Math.sin(b) * Math.cos(a); pos[i * 3 + 1] = r * Math.sin(b) * Math.sin(a); pos[i * 3 + 2] = r * Math.cos(b);
      }
      const pg = new THREE.BufferGeometry();
      pg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      const particles = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xffc58a, size: 0.035, transparent: true, opacity: 0.8 }));
      scene.add(particles);

      function resize() {
        const r = host.getBoundingClientRect();
        const w = Math.max(60, r.width), h = Math.max(60, r.height);
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.position.z = w < h ? 11 : 8;
        camera.position.y = -0.3; // Kern etwas über der Mitte, Platz für das Zustandswort
        camera.updateProjectionMatrix();
      }
      const ro = window.ResizeObserver ? new ResizeObserver(resize) : null;
      ro?.observe(host);
      window.addEventListener("resize", resize);
      resize();

      const abmelden = ctx?.onModus?.((m) => { modus = m || ""; zeigeWort(); });
      let level = 0, raf = 0, lauf = true;
      function frame(ms) {
        if (!lauf) return;
        const t = ms / 1000;
        let target = 0.08 + Math.sin(t * 1.2) * 0.04;
        if (modus === "listening") target = 0.22 + Math.sin(t * 5) * 0.06;
        if (modus === "thinking") target = 0.16 + Math.sin(t * 9) * 0.05;
        if (modus === "speaking") target = 0.3 + Math.abs(Math.sin(t * 11) * Math.sin(t * 3.7)) * 0.55;
        level += (target - level) * 0.25;
        core.scale.setScalar(0.8 + level * 0.45);
        glow.scale.setScalar(5 + level * 5);
        glow.material.opacity = 0.55 + level * 0.45;
        shell.rotation.y = t * 0.3; shell.rotation.x = t * 0.17;
        shell.scale.setScalar(1 + level * 0.3);
        const speed = modus === "thinking" ? 2.4 : modus === "speaking" ? 1.2 : 0.4;
        rings.forEach((ring, i) => { ring.rotation.z += 0.004 * speed * (i % 2 ? -1 : 1); ring.rotation.y += 0.002 * speed; });
        particles.rotation.y = t * 0.05 * (1 + speed);
        renderer.render(scene, camera);
        raf = requestAnimationFrame(frame);
      }
      raf = requestAnimationFrame(frame);

      return {
        stop() {
          lauf = false; cancelAnimationFrame(raf);
          abmelden?.(); ro?.disconnect(); window.removeEventListener("resize", resize);
          scene.traverse((o) => { o.geometry?.dispose?.(); if (o.material) [].concat(o.material).forEach((m) => m.dispose?.()); });
          glowTex.dispose(); renderer.dispose(); renderer.forceContextLoss?.();
          cv.remove(); titel.remove(); wort.remove(); host.style.background = "";
        },
        update() {},
      };
    },
  };
})();
