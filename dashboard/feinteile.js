// F.R.Ai.D.A.Y Feinteile (v17.6.0) – Kevin: „Windrad, Brücke, Tunnel und Solarpark sollen echte Feinteile bekommen,
// Schrauben, Kabel, Geländer, Beleuchtung, Oberflächen – schön detailliert statt glatter Blöcke.“
// Gemeinsamer Baukasten für die Three.js-Bauszenen (windrad.js, solartisch.js, tunnelbau.js):
//   textur(T, art)        → Oberflächen aus dem Canvas (Beton mit Schalungsfugen, Stahl, Asphalt, Kies, Wiese,
//                           Solarzellen mit Busbars, Tunnelwand mit Blockfugen, GFK) – einmal gezeichnet, dann gemerkt
//   muttern(T, liste)     → Sechskantmuttern + Unterlegscheiben + Gewindeende als InstancedMesh (eine Zeichnung für alle)
//   kranz(n, r, y)        → Schraubenpositionen auf einem Lochkreis
//   kabel(T, punkte, …)   → durchhängendes Kabel (Rohr), optional mit Kabelbindern
//   gelaender(T, L, …)    → Pfosten, Handlauf, Knieleiste, Fußleiste entlang X (Instanzen)
//   leuchte(T, farbe, r)  → leuchtender Punkt mit weichem Schein (Sprite), blinkt über .blink
//   tafel(T, text, …)     → Schild mit Text (Canvas), z. B. SOS, Fluchtweg, Typenschild
// Alles ohne Netz und ohne Claude; fehlt die Datei, bauen die Szenen wie vorher (window.FridayFeinteile fehlt dann).
(() => {
  "use strict";
  const cache = new Map();
  const zufall = (s) => { let x = s || 1; return () => ((x = (x * 16807) % 2147483647) / 2147483647); };

  function leinwand(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")]; }
  function flecken(g, w, h, n, gr, farbe, rnd) {
    for (let i = 0; i < n; i++) { g.fillStyle = farbe(rnd()); g.beginPath(); g.arc(rnd() * w, rnd() * h, gr * (0.3 + rnd() * 0.7), 0, 7); g.fill(); }
  }

  /** Oberflächen. wieder = Wiederholungen [u, v] (für große Flächen), gibt eine CanvasTexture zurück. */
  function textur(T, art, wieder = [1, 1]) {
    const key = `${art}|${wieder.join("x")}`;
    if (cache.has(key)) return cache.get(key);
    const rnd = zufall(art.length * 7919 + 13);
    let c, g;
    if (art === "solarzelle") {
      // Ein Modul hochkant: 6 × 12 Zellen (halbiert = 6 × 24 Halbzellen), 5 Busbars je Zelle, feine Finger, Rahmen außen
      [c, g] = leinwand(256, 512);
      g.fillStyle = "#c9d1da"; g.fillRect(0, 0, 256, 512);
      const rx = 8, ry = 8, cw = (256 - 2 * rx) / 6, ch = (512 - 2 * ry) / 24;
      for (let i = 0; i < 6; i++) for (let k = 0; k < 24; k++) {
        const x = rx + i * cw + 1.2, y = ry + k * ch + 1.2, w = cw - 2.4, h = ch - 2.4;
        const v = 18 + Math.round(rnd() * 8);
        g.fillStyle = `rgb(${v},${v + 22},${v + 58})`; g.fillRect(x, y, w, h);
        g.strokeStyle = "rgba(120,150,200,.18)"; g.lineWidth = 0.5;
        for (let f = 1; f < 8; f++) { g.beginPath(); g.moveTo(x, y + (f * h) / 8); g.lineTo(x + w, y + (f * h) / 8); g.stroke(); }
        g.strokeStyle = "rgba(205,215,228,.75)"; g.lineWidth = 1;
        for (let b = 1; b <= 5; b++) { g.beginPath(); g.moveTo(x + (b * w) / 6, y); g.lineTo(x + (b * w) / 6, y + h); g.stroke(); }
      }
      g.fillStyle = "#e6eaee"; g.fillRect(0, 255, 256, 2); // Mitte der Halbzellen
      g.strokeStyle = "#aeb6bf"; g.lineWidth = 8; g.strokeRect(0, 0, 256, 512);
    } else if (art === "beton" || art === "betonhell") {
      [c, g] = leinwand(256, 256);
      g.fillStyle = art === "beton" ? "#b9bcbf" : "#d3d5d6"; g.fillRect(0, 0, 256, 256);
      flecken(g, 256, 256, 180, 22, (r) => `rgba(${r > 0.5 ? 255 : 90},${r > 0.5 ? 255 : 90},${r > 0.5 ? 255 : 95},0.05)`, rnd);
      flecken(g, 256, 256, 2200, 1.3, () => "rgba(70,70,70,.35)", rnd);
      g.strokeStyle = "rgba(95,95,95,.55)"; g.lineWidth = 1.5; // Schalungsfugen, Ankerlöcher
      for (const k of [0, 128]) { g.beginPath(); g.moveTo(0, k + 0.5); g.lineTo(256, k + 0.5); g.stroke(); g.beginPath(); g.moveTo(k + 0.5, 0); g.lineTo(k + 0.5, 256); g.stroke(); }
      g.fillStyle = "rgba(70,70,70,.7)"; for (const x of [32, 96, 160, 224]) for (const y of [32, 96, 160, 224]) { g.beginPath(); g.arc(x, y, 2, 0, 7); g.fill(); }
      g.fillStyle = "rgba(100,100,100,.09)"; for (let i = 0; i < 12; i++) g.fillRect(rnd() * 256, rnd() * 180, 2 + rnd() * 3, 30 + rnd() * 70);
    } else if (art === "stahl" || art === "lack") {
      [c, g] = leinwand(256, 256);
      g.fillStyle = art === "lack" ? "#f1f3f5" : "#a9b0b8"; g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < (art === "lack" ? 60 : 380); i++) { const y = rnd() * 256, a = art === "lack" ? 0.008 : 0.08; g.fillStyle = `rgba(${rnd() > 0.5 ? 255 : 60},${rnd() > 0.5 ? 255 : 60},${rnd() > 0.5 ? 255 : 70},${a})`; g.fillRect(0, y, 256, 0.6 + rnd() * 1.4); }
    } else if (art === "verzinkt") {
      [c, g] = leinwand(128, 128);
      g.fillStyle = "#b8bfc4"; g.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 140; i++) { const v = 150 + Math.round(rnd() * 80); g.fillStyle = `rgba(${v},${v + 4},${v + 8},.55)`; const x = rnd() * 128, y = rnd() * 128, s = 4 + rnd() * 10; g.beginPath(); for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283 + rnd(); g.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s); } g.fill(); }
    } else if (art === "asphalt") {
      [c, g] = leinwand(256, 256);
      g.fillStyle = "#2f3236"; g.fillRect(0, 0, 256, 256);
      flecken(g, 256, 256, 5200, 1.1, (r) => (r > 0.5 ? "rgba(120,122,126,.45)" : "rgba(10,10,12,.5)"), rnd);
      flecken(g, 256, 256, 30, 30, () => "rgba(0,0,0,.06)", rnd);
      g.fillStyle = "rgba(0,0,0,.18)"; g.fillRect(40, 0, 18, 256); g.fillRect(190, 0, 18, 256); // Fahrspuren (Reifen)
    } else if (art === "kies") {
      [c, g] = leinwand(256, 256);
      g.fillStyle = "#8f8a80"; g.fillRect(0, 0, 256, 256);
      flecken(g, 256, 256, 3200, 2.6, (r) => { const v = 90 + Math.round(r * 120); return `rgba(${v},${v - 4},${v - 12},.8)`; }, rnd);
    } else if (art === "wiese") {
      [c, g] = leinwand(256, 256);
      g.fillStyle = "#566f3a"; g.fillRect(0, 0, 256, 256);
      flecken(g, 256, 256, 90, 30, (r) => (r > 0.5 ? "rgba(120,150,70,.10)" : "rgba(40,60,25,.12)"), rnd);
      g.lineWidth = 1;
      for (let i = 0; i < 2600; i++) { const x = rnd() * 256, y = rnd() * 256, v = rnd(); g.strokeStyle = v > 0.6 ? "rgba(150,180,90,.35)" : "rgba(40,62,26,.35)"; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 3, y - 3 - rnd() * 4); g.stroke(); }
    } else if (art === "tunnelwand") {
      // Untere 3 m hell beschichtet (Reinigung), Blockfugen alle 10 m, darüber Beton
      [c, g] = leinwand(256, 256);
      g.fillStyle = "#b3b6b9"; g.fillRect(0, 0, 256, 256);
      flecken(g, 256, 256, 1800, 1.2, () => "rgba(70,70,70,.25)", rnd);
      g.fillStyle = "#e9ebec"; g.fillRect(0, 160, 256, 96);
      g.fillStyle = "#2f8f4e"; g.fillRect(0, 158, 256, 3); // grüne Trennlinie zur Beschichtung
      g.fillStyle = "rgba(60,60,60,.7)"; g.fillRect(0, 0, 3, 256);
    } else if (art === "gfk") {
      [c, g] = leinwand(128, 256);
      g.fillStyle = "#f4f6f7"; g.fillRect(0, 0, 128, 256);
      for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(150,160,170,${0.02 + rnd() * 0.03})`; g.fillRect(0, rnd() * 256, 128, 1 + rnd() * 3); }
    } else {
      [c, g] = leinwand(8, 8); g.fillStyle = "#888"; g.fillRect(0, 0, 8, 8);
    }
    const t = new T.CanvasTexture(c);
    t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(wieder[0], wieder[1]); t.anisotropy = 4;
    cache.set(key, t);
    return t;
  }

  /** Schraubenpositionen auf einem Lochkreis (waagerecht), optional begrenzt auf max Stück (gleichmäßig ausgedünnt). */
  function kranz(n, r, y = 0, max = 600) {
    const k = Math.min(n, max), out = [];
    for (let i = 0; i < k; i++) { const a = (i / k) * Math.PI * 2; out.push({ x: Math.cos(a) * r, y, z: Math.sin(a) * r, a }); }
    return out;
  }

  /**
   * Muttern mit Scheibe und Gewindeende an jeder Stelle. liste: [{x,y,z, rx?, ry?, rz?}] – Achse der Schraube ist Y.
   * d = Gewinde-Nenndurchmesser in m (M72 = 0,072). Gibt eine Group mit 3 InstancedMeshes zurück.
   */
  function muttern(T, liste, { d = 0.05, farbe = 0x5e656d, scheibe = true, gewinde = true } = {}) {
    const grp = new T.Group();
    const n = liste.length;
    if (!n) return grp;
    const mat = new T.MeshStandardMaterial({ color: farbe, metalness: 0.75, roughness: 0.38 });
    const mGeo = new T.CylinderGeometry(d * 0.92, d * 0.92, d * 0.8, 6); mGeo.translate(0, d * 0.4 + (scheibe ? d * 0.16 : 0), 0);
    const teile = [[mGeo, mat]];
    if (scheibe) { const s = new T.CylinderGeometry(d * 1.05, d * 1.05, d * 0.16, 14); s.translate(0, d * 0.08, 0); teile.push([s, mat]); }
    if (gewinde) { const g = new T.CylinderGeometry(d * 0.42, d * 0.42, d * 0.5, 8); g.translate(0, d * 1.1 + (scheibe ? d * 0.16 : 0), 0); teile.push([g, new T.MeshStandardMaterial({ color: 0x8b939c, metalness: 0.85, roughness: 0.3 })]); }
    const o = new T.Object3D();
    for (const [geo, m] of teile) {
      const im = new T.InstancedMesh(geo, m, n);
      liste.forEach((p, i) => { o.position.set(p.x, p.y, p.z); o.rotation.set(p.rx || 0, p.ry ?? -(p.a || 0), p.rz || 0); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
      grp.add(im);
    }
    return grp;
  }

  /** Kabel durch Punkte (Vector3), hängt zwischen den Punkten um durchhang m durch. Optional Kabelbinder alle binder m. */
  function kabel(T, punkte, { r = 0.03, farbe = 0x16181b, durchhang = 0, binder = 0, binderFarbe = 0x111111, glanz = 0.45 } = {}) {
    const pts = [];
    for (let i = 0; i < punkte.length; i++) {
      pts.push(punkte[i]);
      if (durchhang && i < punkte.length - 1) { const m = punkte[i].clone().lerp(punkte[i + 1], 0.5); m.y -= durchhang; pts.push(m); }
    }
    const kurve = new T.CatmullRomCurve3(pts, false, "catmullrom", 0.2);
    const len = kurve.getLength();
    const geo = new T.TubeGeometry(kurve, Math.max(8, Math.min(240, Math.round(len * 6))), r, 8, false);
    const grp = new T.Group();
    const m = new T.Mesh(geo, new T.MeshStandardMaterial({ color: farbe, roughness: glanz, metalness: 0.05 }));
    grp.add(m); grp.userData.kabel = m; grp.userData.kurve = kurve;
    if (binder > 0) {
      const k = Math.max(1, Math.floor(len / binder));
      const im = new T.InstancedMesh(new T.TorusGeometry(r * 1.25, r * 0.28, 4, 10), new T.MeshStandardMaterial({ color: binderFarbe, roughness: 0.6 }), k);
      const o = new T.Object3D(), z = new T.Vector3(0, 0, 1);
      for (let i = 0; i < k; i++) {
        const t = (i + 0.5) / k, p = kurve.getPointAt(t), tan = kurve.getTangentAt(t);
        o.position.copy(p); o.quaternion.setFromUnitVectors(z, tan); o.updateMatrix(); im.setMatrixAt(i, o.matrix);
      }
      grp.add(im);
    }
    return grp;
  }

  /** Geländer entlang X von 0 bis L (Mitte bei 0 mit mitte:true). Pfosten, Handlauf, Knieleiste, Fußleiste. */
  function gelaender(T, L, { hoehe = 1.1, abstand = 1.5, farbe = 0xf2c21b, rohr = 0.025, fuss = true, mitte = true } = {}) {
    const grp = new T.Group();
    const mat = new T.MeshStandardMaterial({ color: farbe, metalness: 0.35, roughness: 0.45 });
    const x0 = mitte ? -L / 2 : 0;
    const n = Math.max(2, Math.round(L / abstand) + 1);
    const pf = new T.InstancedMesh(new T.CylinderGeometry(rohr, rohr, hoehe, 8), mat, n), o = new T.Object3D();
    for (let i = 0; i < n; i++) { o.position.set(x0 + (i * L) / (n - 1), hoehe / 2, 0); o.updateMatrix(); pf.setMatrixAt(i, o.matrix); }
    grp.add(pf);
    for (const y of [hoehe, hoehe * 0.5]) {
      const g = new T.CylinderGeometry(rohr * (y === hoehe ? 1.2 : 0.9), rohr * (y === hoehe ? 1.2 : 0.9), L, 8); g.rotateZ(Math.PI / 2);
      const m = new T.Mesh(g, mat); m.position.set(x0 + L / 2, y, 0); grp.add(m);
    }
    if (fuss) { const f = new T.Mesh(new T.BoxGeometry(L, 0.12, 0.012), mat); f.position.set(x0 + L / 2, 0.06, 0); grp.add(f); }
    return grp;
  }

  /** Ringgeländer (Plattform um einen Turm/ein Rohr). */
  function ringGelaender(T, r, { hoehe = 1.1, abstand = 1.6, farbe = 0xf2c21b, rohr = 0.03 } = {}) {
    const grp = new T.Group();
    const mat = new T.MeshStandardMaterial({ color: farbe, metalness: 0.35, roughness: 0.45 });
    const n = Math.max(8, Math.round((2 * Math.PI * r) / abstand));
    const pf = new T.InstancedMesh(new T.CylinderGeometry(rohr, rohr, hoehe, 8), mat, n), o = new T.Object3D();
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; o.position.set(Math.cos(a) * r, hoehe / 2, Math.sin(a) * r); o.updateMatrix(); pf.setMatrixAt(i, o.matrix); }
    grp.add(pf);
    for (const y of [hoehe, hoehe * 0.5]) { const t = new T.Mesh(new T.TorusGeometry(r, rohr * 1.1, 6, Math.max(24, n * 2)), mat); t.rotation.x = Math.PI / 2; t.position.y = y; grp.add(t); }
    const fl = new T.Mesh(new T.CylinderGeometry(r, r, 0.12, Math.max(24, n * 2), 1, true), new T.MeshStandardMaterial({ color: farbe, metalness: 0.35, roughness: 0.45, side: T.DoubleSide })); fl.position.y = 0.06; grp.add(fl);
    return grp;
  }

  // Weicher Schein für Leuchten (radialer Verlauf, einmal gezeichnet)
  function schein(T) {
    if (cache.has("schein")) return cache.get("schein");
    const [c, g] = leinwand(64, 64);
    const v = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    v.addColorStop(0, "rgba(255,255,255,1)"); v.addColorStop(0.25, "rgba(255,255,255,.55)"); v.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = v; g.fillRect(0, 0, 64, 64);
    const t = new T.CanvasTexture(c); cache.set("schein", t); return t;
  }
  /** Leuchte: kleiner Körper + Schein-Sprite. blink = Takt in Hz (0 = Dauerlicht). Gibt Group zurück, .userData.schein */
  function leuchte(T, farbe = 0xff2a2a, r = 0.15, { gross = 8, blink = 0 } = {}) {
    const grp = new T.Group();
    const k = new T.Mesh(new T.SphereGeometry(r, 12, 8), new T.MeshBasicMaterial({ color: farbe }));
    const sp = new T.Sprite(new T.SpriteMaterial({ map: schein(T), color: farbe, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false }));
    sp.scale.set(r * gross, r * gross, 1);
    grp.add(k, sp); grp.userData = { schein: sp, kern: k, blink, farbe, dunkel: new T.Color(farbe).multiplyScalar(0.25).getHex() };
    return grp;
  }
  /** Blinken aller Leuchten in einer Szene (in der Bild-Schleife aufrufen). */
  function blinken(gruppen, t) {
    for (const g of gruppen) {
      const f = g.userData.blink;
      if (!f) continue;
      const an = (t * f) % 1 < 0.45;
      g.userData.schein.visible = an; g.userData.kern.material.color.setHex(an ? g.userData.farbe : g.userData.dunkel);
    }
  }

  /** Schild mit Text. hinten: Hintergrundfarbe, vorn: Schriftfarbe. Gibt Mesh (Ebene, B × H in m) zurück. */
  function tafel(T, text, { b = 1, h = 0.5, hinten = "#1a8f4a", vorn = "#ffffff", rand = "", gross = 0.62, beide = true } = {}) {
    const key = `tafel|${text}|${hinten}|${vorn}|${rand}|${b}x${h}`;
    let tex = cache.get(key);
    if (!tex) {
      const px = 128, [c, g] = leinwand(Math.round(px * b / h), px);
      g.fillStyle = hinten; g.fillRect(0, 0, c.width, c.height);
      if (rand) { g.strokeStyle = rand; g.lineWidth = 8; g.strokeRect(4, 4, c.width - 8, c.height - 8); }
      g.fillStyle = vorn; g.textAlign = "center"; g.textBaseline = "middle";
      const zeilen = String(text).split("\n");
      const fs = Math.round((px * gross) / zeilen.length);
      g.font = `700 ${fs}px Arial, Helvetica, sans-serif`;
      zeilen.forEach((z, i) => g.fillText(z, c.width / 2, (c.height * (i + 0.5)) / zeilen.length, c.width - 16));
      tex = new T.CanvasTexture(c); tex.anisotropy = 4; cache.set(key, tex);
    }
    return new T.Mesh(new T.PlaneGeometry(b, h), new T.MeshBasicMaterial({ map: tex, side: beide ? T.DoubleSide : T.FrontSide }));
  }

  /** Viele gleiche Teile auf einmal (Instanzen). setze(o, i) stellt Position/Drehung/Größe von Stück i ein. */
  function viele(T, geo, mat, n, setze) {
    const im = new T.InstancedMesh(geo, mat, n), o = new T.Object3D();
    for (let i = 0; i < n; i++) { o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); setze(o, i); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }
    return im;
  }

  window.FridayFeinteile = { textur, kranz, muttern, kabel, gelaender, ringGelaender, leuchte, blinken, tafel, viele };
})();
