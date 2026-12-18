// Beamer-Szene „Globus“ (v6.9.0): großer, langsam drehender Hologramm-Globus für die Wand.
// Länder kommen aus world-atlas (jsdelivr). Ohne Internet bleibt ein Gradnetz-Globus stehen – kein Absturz.
// Ist ein Ort gesetzt (daten.ort.lat/lon), dreht sich der Globus sanft dorthin und markiert ihn.
(() => {
  "use strict";
  window.BeamerSzenen = window.BeamerSzenen || {};

  const ORANGE = "#ff8a1e", TUERKIS = "#4fd8ff";
  const RAD = Math.PI / 180;
  const TEX_W = 4096, TEX_H = 2048;
  let landDaten = null; // zwischengespeichert für spätere Starts (GeoJSON-Features)

  async function ladeLaender() {
    if (landDaten) return landDaten;
    const [topo, welt] = await Promise.all([
      import("https://cdn.jsdelivr.net/npm/topojson-client@3.1.0/+esm"),
      fetch("https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-110m.json").then((r) => {
        if (!r.ok) throw new Error("Länderdaten nicht erreichbar");
        return r.json();
      }),
    ]);
    landDaten = topo.feature(welt, welt.objects.countries).features;
    return landDaten;
  }

  // Equirectangular-Textur: Gradnetz und (wenn da) Länder.
  function zeichneTextur(ctx, features) {
    const W = TEX_W, H = TEX_H;
    ctx.clearRect(0, 0, W, H);
    const meer = ctx.createLinearGradient(0, 0, 0, H);
    meer.addColorStop(0, "#020a14"); meer.addColorStop(0.5, "#04121f"); meer.addColorStop(1, "#020a14");
    ctx.fillStyle = meer; ctx.fillRect(0, 0, W, H);
    // Gradnetz alle 15°
    ctx.strokeStyle = "rgba(79,216,255,0.22)"; ctx.lineWidth = 2;
    for (let lon = -180; lon <= 180; lon += 15) { const x = (lon + 180) / 360 * W; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let lat = -75; lat <= 75; lat += 15) { const y = (90 - lat) / 180 * H; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    ctx.strokeStyle = "rgba(255,138,30,0.45)"; ctx.lineWidth = 3; // Äquator
    ctx.beginPath(); ctx.moveTo(0, H / 2); ctx.lineTo(W, H / 2); ctx.stroke();
    if (!features) return;
    const pfad = new Path2D();
    const ring = (pts) => {
      // Ringe über die Datumsgrenze: Längen "abwickeln" und dreifach (−W, 0, +W) zeichnen.
      let vor = null;
      const xy = pts.map(([lon, lat]) => {
        if (vor !== null) { while (lon - vor > 180) lon -= 360; while (lon - vor < -180) lon += 360; }
        vor = lon;
        return [(lon + 180) / 360 * W, (90 - lat) / 180 * H];
      });
      for (const off of [-W, 0, W]) {
        xy.forEach(([x, y], i) => (i ? pfad.lineTo(x + off, y) : pfad.moveTo(x + off, y)));
        pfad.closePath();
      }
    };
    for (const f of features) {
      const g = f.geometry;
      if (!g) continue;
      const polys = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
      for (const p of polys) for (const r of p) ring(r);
    }
    ctx.fillStyle = "rgba(255,138,30,0.30)";
    ctx.fill(pfad, "evenodd");
    ctx.shadowColor = TUERKIS; ctx.shadowBlur = 8;
    ctx.strokeStyle = "rgba(79,216,255,0.95)"; ctx.lineWidth = 2.5;
    ctx.stroke(pfad);
    ctx.shadowBlur = 0;
  }

  // Punkt auf der Kugel (passend zur UV-Abbildung von THREE.SphereGeometry)
  function punkt(THREE, lat, lon, r) {
    const phi = (lon + 180) * RAD, theta = (90 - lat) * RAD;
    return new THREE.Vector3(-r * Math.cos(phi) * Math.sin(theta), r * Math.cos(theta), r * Math.sin(phi) * Math.sin(theta));
  }

  function glowTextur(THREE, farbeInnen, farbeAussen) {
    const c = document.createElement("canvas"); c.width = c.height = 256;
    const g = c.getContext("2d"), grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    grad.addColorStop(0, farbeInnen); grad.addColorStop(0.35, farbeAussen); grad.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
  }

  window.BeamerSzenen.globus = {
    start(host, daten, ctx) {
      const THREE = (ctx && ctx.THREE) || window.THREE;
      const ueber = document.createElement("div");
      ueber.style.cssText = "position:absolute;inset:0;pointer-events:none;font-family:ui-monospace,Menlo,monospace;color:#fff;";
      ueber.innerHTML = `
        <div style="position:absolute;top:4%;left:0;right:0;text-align:center;letter-spacing:.5em;font-size:clamp(28px,5vw,84px);font-weight:700;color:${ORANGE};text-shadow:0 0 18px ${ORANGE}">WELT</div>
        <div data-uhr style="position:absolute;top:calc(4% + clamp(34px,6vw,100px));left:0;right:0;text-align:center;letter-spacing:.3em;font-size:clamp(14px,1.6vw,28px);color:${TUERKIS};opacity:.85"></div>
        <div data-ort style="position:absolute;bottom:6%;left:0;right:0;text-align:center;letter-spacing:.25em;font-size:clamp(22px,3.4vw,60px);font-weight:700;color:#fff;text-shadow:0 0 16px ${TUERKIS}"></div>
        <div data-zeile style="position:absolute;bottom:calc(6% + clamp(30px,4.4vw,78px));left:8%;right:8%;text-align:center;font-size:clamp(16px,2vw,36px);line-height:1.3;color:#ffd9b0;text-shadow:0 0 12px ${ORANGE};font-family:system-ui,sans-serif"></div>
        <div data-hinweis style="position:absolute;bottom:2%;right:2%;font-size:clamp(11px,1vw,16px);color:#7f8a99"></div>`;

      if (!THREE) {
        ueber.querySelector("[data-ort]").textContent = "3D nicht verfügbar";
        host.appendChild(ueber);
        return { stop() { ueber.remove(); }, update() {} };
      }

      let renderer;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
      } catch {
        ueber.querySelector("[data-ort]").textContent = "3D nicht verfügbar";
        host.appendChild(ueber);
        return { stop() { ueber.remove(); }, update() {} };
      }
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      renderer.setClearColor(0x000000, 1);
      renderer.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
      host.appendChild(renderer.domElement);
      host.appendChild(ueber);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
      camera.position.set(0, 0, 9);

      // Textur
      const tc = document.createElement("canvas"); tc.width = TEX_W; tc.height = TEX_H;
      const tctx = tc.getContext("2d");
      zeichneTextur(tctx, null);
      const tex = new THREE.CanvasTexture(tc);
      tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

      const neigung = new THREE.Group();   // Breiten-Neigung (x)
      const dreh = new THREE.Group();      // Drehung um die Achse (y)
      neigung.add(dreh); scene.add(neigung);
      neigung.rotation.x = 0.35;
      neigung.position.y = -0.35; // etwas tiefer, damit der Titel frei bleibt

      const R = 2.6;
      const kugelGeo = new THREE.SphereGeometry(R, 96, 64);
      const kugelMat = new THREE.MeshBasicMaterial({ map: tex });
      const kugel = new THREE.Mesh(kugelGeo, kugelMat);
      dreh.add(kugel);
      // feines Drahtgitter darüber (Hologramm-Gefühl)
      const netzGeo = new THREE.SphereGeometry(R * 1.004, 48, 24);
      const netzMat = new THREE.MeshBasicMaterial({ color: 0x4fd8ff, wireframe: true, transparent: true, opacity: 0.06, depthWrite: false });
      dreh.add(new THREE.Mesh(netzGeo, netzMat));

      // Atmosphäre: Fresnel-Rand auf der Rückseite, additiv
      const atmoGeo = new THREE.SphereGeometry(R * 1.13, 64, 48);
      const atmoMat = new THREE.ShaderMaterial({
        uniforms: { uFarbe: { value: new THREE.Color(0x4fd8ff) }, uStaerke: { value: 1.0 } },
        vertexShader: "varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
        fragmentShader: "uniform vec3 uFarbe; uniform float uStaerke; varying vec3 vN; void main(){ float i = pow(0.72 - dot(vN, vec3(0.0,0.0,1.0)), 3.0); gl_FragColor = vec4(uFarbe, 1.0) * i * uStaerke; }",
        side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
      });
      const atmo = new THREE.Mesh(atmoGeo, atmoMat);
      scene.add(atmo);
      const glowTex = glowTextur(THREE, "rgba(79,216,255,0.35)", "rgba(79,216,255,0.10)");
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
      glow.scale.setScalar(R * 3.6); glow.renderOrder = -1;
      glow.position.y = atmo.position.y = neigung.position.y;
      scene.add(glow);

      // Sterne
      const N = 1400, pos = new Float32Array(N * 3);
      for (let i = 0; i < N; i++) {
        const r = 25 + Math.random() * 30, a = Math.random() * Math.PI * 2, b = Math.acos(2 * Math.random() - 1);
        pos[i * 3] = r * Math.sin(b) * Math.cos(a); pos[i * 3 + 1] = r * Math.sin(b) * Math.sin(a); pos[i * 3 + 2] = r * Math.cos(b);
      }
      const sternGeo = new THREE.BufferGeometry();
      sternGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      const sternMat = new THREE.PointsMaterial({ color: 0xcfe9ff, size: 0.09, transparent: true, opacity: 0.75, depthWrite: false });
      const sterne = new THREE.Points(sternGeo, sternMat);
      scene.add(sterne);

      // Ort-Markierung (Punkt + Ring + Strahl), anfangs unsichtbar
      const marke = new THREE.Group();
      const punktGeo = new THREE.SphereGeometry(0.06, 16, 12);
      const punktMat = new THREE.MeshBasicMaterial({ color: 0xff8a1e });
      const ringGeo = new THREE.RingGeometry(0.1, 0.13, 48);
      const ringMat = new THREE.MeshBasicMaterial({ color: 0xff8a1e, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
      const strahlGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.8, 8);
      strahlGeo.translate(0, 0.4, 0);
      const strahlMat = new THREE.MeshBasicMaterial({ color: 0xff8a1e, transparent: true, opacity: 0.8 });
      const markePunkt = new THREE.Mesh(punktGeo, punktMat);
      const markeRing = new THREE.Mesh(ringGeo, ringMat);
      const markeStrahl = new THREE.Mesh(strahlGeo, strahlMat);
      marke.add(markePunkt, markeRing, markeStrahl);
      marke.visible = false;
      dreh.add(marke);

      let ziel = null; // { dreh, neigung }
      const ortEl = ueber.querySelector("[data-ort]");
      const zeileEl = ueber.querySelector("[data-zeile]");
      function setzeOrt(d) {
        const o = d && d.ort;
        // v6.10.0: Folgt der Beamer der Welt-Runde, steht die aktuelle Schlagzeile groß unter dem Land.
        zeileEl.textContent = o && o.schlagzeile ? String(o.schlagzeile).slice(0, 180) : "";
        const lat = Number(o && o.lat), lon = Number(o && o.lon);
        if (o && Number.isFinite(lat) && Number.isFinite(lon)) {
          const p = punkt(THREE, lat, lon, R);
          marke.position.copy(p);
          marke.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), p.clone().normalize()); // Ring liegt flach auf der Kugel (lokal rechnen, Eltern sind gedreht)
          markeStrahl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1));
          marke.visible = true;
          // Drehung so, dass der Punkt zur Kamera zeigt; Neigung nach Breite
          const a = Math.atan2(-p.x, p.z);
          let jetzt = dreh.rotation.y;
          let delta = a - jetzt;
          delta = ((delta + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
          ziel = { dreh: jetzt + delta, neigung: Math.max(-1.1, Math.min(1.1, Math.atan2(p.y, Math.hypot(p.x, p.z)))) };
          ortEl.textContent = ((o.flagge && !/^https?:/.test(o.flagge) ? o.flagge + " " : "") + String(o.titel || o.name || "")).toUpperCase();
        } else {
          marke.visible = false;
          ziel = null;
          ortEl.textContent = o ? String(o.titel || o.name || "").toUpperCase() : "";
        }
      }
      setzeOrt(daten);

      // Länder nachladen (ohne Netz: Gradnetz bleibt)
      let gestoppt = false;
      const hinweis = ueber.querySelector("[data-hinweis]");
      ladeLaender().then((f) => {
        if (gestoppt) return;
        zeichneTextur(tctx, f);
        tex.needsUpdate = true;
      }).catch(() => { if (!gestoppt) hinweis.textContent = "Länderkarte offline – nur Gradnetz"; });

      // Uhr
      const uhrEl = ueber.querySelector("[data-uhr]");
      const tick = () => { uhrEl.textContent = new Date().toLocaleString("de-DE", { weekday: "long", day: "2-digit", month: "long", hour: "2-digit", minute: "2-digit" }).toUpperCase(); };
      tick();
      const uhrTimer = setInterval(tick, 15000);

      // Größe
      function groesse() {
        const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight);
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.position.z = w < h ? 14 : 10.5;
        camera.updateProjectionMatrix();
      }
      const ro = new ResizeObserver(groesse);
      ro.observe(host);
      groesse();

      let raf = 0, letzte = 0, puls = 0;
      function frame(ms) {
        raf = requestAnimationFrame(frame);
        const t = ms / 1000;
        const dt = letzte ? Math.min(0.1, t - letzte) : 0.016; letzte = t;
        if (ziel) {
          dreh.rotation.y += (ziel.dreh - dreh.rotation.y) * Math.min(1, dt * 1.6);
          neigung.rotation.x += (ziel.neigung - neigung.rotation.x) * Math.min(1, dt * 1.6);
        } else {
          dreh.rotation.y += dt * 0.06;
          neigung.rotation.x += (0.35 - neigung.rotation.x) * Math.min(1, dt);
        }
        const spricht = ctx && typeof ctx.modus === "function" && ctx.modus() === "speaking";
        const zielPuls = spricht ? 0.5 + Math.abs(Math.sin(t * 9) * Math.sin(t * 3.3)) * 0.5 : 0;
        puls += (zielPuls - puls) * Math.min(1, dt * 8);
        atmoMat.uniforms.uStaerke.value = 1 + puls * 0.9;
        atmo.scale.setScalar(1 + puls * 0.03);
        glow.material.opacity = 0.8 + puls * 0.2;
        glow.scale.setScalar(R * (3.6 + puls * 0.4));
        if (marke.visible) {
          const k = (t * 0.8) % 1;
          markeRing.scale.setScalar(1 + k * 2.5);
          ringMat.opacity = 0.9 * (1 - k);
        }
        sterne.rotation.y = t * 0.004;
        renderer.render(scene, camera);
      }
      raf = requestAnimationFrame(frame);

      return {
        update(d) { setzeOrt(d); },
        stop() {
          gestoppt = true;
          cancelAnimationFrame(raf);
          clearInterval(uhrTimer);
          ro.disconnect();
          [kugelGeo, netzGeo, atmoGeo, sternGeo, punktGeo, ringGeo, strahlGeo].forEach((g) => g.dispose());
          [kugelMat, netzMat, atmoMat, sternMat, punktMat, ringMat, strahlMat, glow.material].forEach((m) => m.dispose());
          tex.dispose(); glowTex.dispose();
          renderer.dispose();
          renderer.forceContextLoss?.();
          renderer.domElement.remove();
          ueber.remove();
        },
      };
    },
  };
})();
