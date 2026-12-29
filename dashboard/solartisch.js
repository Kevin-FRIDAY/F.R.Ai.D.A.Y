// F.R.Ai.D.A.Y Solartisch (v16.3.0) – Kevin: „Friday soll auch zeigen, wie sie so ein Solarpanel baut.“
// Wie beim Windrad: Nach dem Solarpark-Plan baut Three.js EINEN Modultisch Teil für Teil auf, passend zur Ansage
// (Ereignis „friday-spricht“), mit den Zahlen aus dem Plan (Pfosten, Rammtiefe, Neigung, Modul, Strings, Ertrag):
//   pfosten → Schnitt durch den Boden, die Ramme schlägt die Stahlpfosten auf Rammtiefe
//   gestell → schräge Riegel auf jedes Pfostenpaar, dann die langen Pfetten
//   module  → 2 Reihen Module hochkant, eins nach dem anderen
//   kabel   → Strings leuchten nacheinander, Kabel wachsen unter dem Tisch zum Wechselrichter
//   strom   → Sonne, Lichtstrahlen, Module glühen, Wechselrichter grün
//   park    → Kamera fährt zurück, Reihen von Tischen im Reihenabstand
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const de = (n, d = 0) => Number(n).toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d });
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const REIHE = ["pfosten", "gestell", "module", "kabel", "strom", "park"];
  const ease = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
  const RAD = Math.PI / 180;
  const MODUL_L = 2.384; // Modul-Länge (hochkant), m – wie im Planer (server/src/planer/solarpark.js)
  const JE_TISCH = 50;

  let d = null, schritt = -1, zeiten = {}, sprechNr = null, stellen = null, sprachZuletzt = 0, timer = 0;
  let S = null;

  // Zahlen für einen Tisch aus dem Plan (mit vorsichtigen Ersatzwerten)
  function daten(plan) {
    const b = plan.auslegung?.best || {}, m = plan.auslegung?.modul || {}, g = plan.gestell || {}, gb = g.best || {};
    const neigung = Number(b.neigung) || 20;
    const breiteModul = (Number(m.flaeche) || 2.58) / MODUL_L;
    const breite = (JE_TISCH / 2) * (breiteModul + 0.02);
    const proRow = Math.max(3, Math.round((Number(gb.pfostenJeTisch) || 16) / 2));
    const kwp = (JE_TISCH * (Number(m.wp) || 580)) / 1000;
    const kwh = kwp * (Number(b.kwhKwp) || 1100);
    return {
      plan, neigung, breiteModul, breite, proRow, kwp, kwh,
      L: 2 * MODUL_L + 0.02,
      modul: { name: m.name || "Solarmodul", sprech: m.sprech || "Solarmodule", wp: Number(m.wp) || 580, bifazial: !!m.bifazial },
      profil: String(gb.profil || "C-Profil"), abstand: Number(gb.abstand) || breite / (proRow - 1), ramm: Number(gb.rammtiefe) || 1.8,
      windzone: g.windzone, sk: g.sk, qp: g.qp, auslastung: gb.ausnutzung,
      proString: Number(plan.proString) || 26, tische: Number(plan.tische) || 0, pitch: Number(plan.layout?.pitch) || 9,
      richtung: b.ew ? "Ost und West" : b.azimut === 180 || !b.azimut ? "Süden" : `${b.azimut} Grad`, ort: plan.gegend?.name || "",
    };
  }

  function ansage(D) {
    const pf = D.proRow * 2, strings = Math.ceil(JE_TISCH / D.proString);
    const s = [
      `Jetzt baue ich dir einen Modultisch auf. Die Ramme schlägt ${pf} Stahlpfosten ${D.profil.replace(/×.*$/, "").trim()} ${de(D.ramm, 1)} Meter tief in den Boden, alle ${de(D.abstand, 1)} Meter einen.`,
      `Auf die Pfosten kommen schräge Riegel und lange Pfetten aus verzinktem Stahl, ${D.neigung} Grad geneigt nach ${D.richtung}.`,
      `Jetzt lege ich ${JE_TISCH} Module auf, ${D.modul.sprech} mit je ${D.modul.wp} Watt, zwei Reihen hochkant übereinander.`,
      `Je ${D.proString} Module hängen hintereinander an einem Strang, das sind ${strings} Stränge mit bis zu 1.500 Volt Gleichstrom. Die Kabel laufen unter dem Tisch zum Wechselrichter, der macht daraus Wechselstrom.`,
      `Sonne drauf: Dieser eine Tisch hat ${de(D.kwp, 1)} Kilowatt und bringt im Jahr etwa ${de(Math.round(D.kwh / 100) * 100)} Kilowattstunden.`,
      D.tische ? `Und genau so einen Tisch baue ich hier ${de(D.tische)} Mal.` : `Und so stehen die Tische in Reihen im Park.`,
    ];
    return { text: s.join(" "), starts: s.map((x) => x.slice(0, 28)) };
  }

  // =================================================================== Fenster
  function fenster() {
    let el = $("solartisch");
    if (el) return el;
    el = document.createElement("section");
    el.id = "solartisch"; el.className = "sheet hidden wr-sheet"; el.setAttribute("aria-label", "Solartisch");
    el.innerHTML = `<div class="sheet-box wr-box">
      <header class="sheet-top"><h2 id="st-titel">Solartisch</h2><button id="solartisch-x" class="ghost small" title="Schließen">✕</button></header>
      <div class="wr-buehne"><canvas id="st-canvas"></canvas><div id="st-schilder"></div><div id="st-karten"></div></div>
    </div>`;
    document.body.append(el);
    $("solartisch-x").addEventListener("click", zu);
    return el;
  }
  function zu() { $("solartisch")?.classList.add("hidden"); d = null; clearInterval(timer); if (S) { cancelAnimationFrame(S.raf); S.renderer.dispose(); S = null; } }

  /** Startet den Aufbau für einen Solarpark-Plan. Gibt den Ansage-Text zurück (zum Vorlesen). */
  function starte(plan) {
    if (!window.THREE || !plan) return null;
    zu();
    d = daten(plan);
    const a = ansage(d);
    d.text = a.text; d.starts = a.starts;
    schritt = -1; zeiten = {}; sprechNr = null; stellen = null; sprachZuletzt = 0;
    const el = fenster();
    el.classList.remove("hidden");
    $("st-karten").innerHTML = ""; $("st-schilder").innerHTML = "";
    $("st-titel").textContent = `Solartisch · ${de(d.kwp, 1)} kWp${d.ort ? ` · ${d.ort}` : ""}`;
    szene();
    zuSchritt(0);
    timer = setInterval(() => { if (d && Date.now() - sprachZuletzt > 8000 && schritt < REIHE.length - 1) zuSchritt(schritt + 1); }, 6500);
    return d.text;
  }

  function zuSchritt(i) {
    if (!d || i <= schritt || i >= REIHE.length) return;
    for (let k = schritt + 1; k <= i; k++) { zeiten[REIHE[k]] = performance.now(); betrete(REIHE[k]); }
    schritt = i;
  }
  const seit = (art) => (zeiten[art] ? (performance.now() - zeiten[art]) / 1000 : -1);

  addEventListener("friday-spricht", (e) => {
    if (!d) return;
    const x = e.detail || {};
    if (sprechNr == null) {
      const t = String(x.text || "");
      const st = d.starts.map((s) => t.indexOf(s));
      if (st.filter((v) => v >= 0).length < 3) return;
      sprechNr = x.nr; stellen = st;
    } else if (x.nr !== sprechNr) return;
    sprachZuletzt = Date.now();
    const s = Number(x.stelle) || 0;
    let ziel = 0;
    stellen.forEach((v, k) => { if (v >= 0 && v <= s + 2) ziel = k; });
    if (x.ende) ziel = REIHE.length - 1;
    zuSchritt(ziel);
  });

  // =================================================================== Karten
  const zeile = (a, b, gross = false) => `<div class="wp-k-zeile${gross ? " gross" : ""}"><span>${a}</span><b>${b}</b></div>`;
  function karte(id, html) {
    const box = $("st-karten");
    if (!box) return;
    box.querySelectorAll(".wr-karte").forEach((k) => { if (k.dataset.k !== id) k.remove(); });
    let k = box.querySelector(`[data-k="${id}"]`);
    if (!k) { k = document.createElement("div"); k.className = "wr-karte"; k.dataset.k = id; box.append(k); }
    k.innerHTML = html;
  }
  function betrete(art) {
    const D = d, strings = Math.ceil(JE_TISCH / D.proString);
    if (art === "pfosten") karte(art, `<div class="wp-k-titel">Rammpfähle</div><div class="wp-k-zahl">${D.proRow * 2} Pfosten</div>
      ${zeile("Profil", esc(D.profil))}${zeile("Abstand / Rammtiefe", `${de(D.abstand, 1)} m / ${de(D.ramm, 1)} m`)}
      ${D.windzone ? zeile("Windzone / Schnee", `${D.windzone} / ${de(D.sk || 0, 2)} kN/m²`) : ""}
      ${D.auslastung ? zeile("Auslastung Pfosten", `${de(D.auslastung * 100)} %`, true) : ""}
      <div class="wp-k-quelle">Rammtiefe aus Zug (Wind hebt) und Biegung am Pfostenfuß · Eurocode 1</div>`);
    else if (art === "gestell") karte(art, `<div class="wp-k-titel">Gestell</div><div class="wp-k-zahl">${D.neigung}° nach ${esc(D.richtung)}</div>
      ${zeile("Tischbreite", `${de(D.breite, 1)} m`)}${zeile("Schräglänge", `${de(D.L, 2)} m (2 Module hochkant)`)}
      ${zeile("Unterkante / Oberkante", `0,8 m / ${de(0.8 + D.L * Math.sin(D.neigung * RAD), 1)} m`)}
      <div class="wp-k-quelle">Riegel je Pfostenpaar, 4 Pfetten quer · S350GD verzinkt</div>`);
    else if (art === "module") karte(art, `<div class="wp-k-titel">Module</div><div class="wp-k-zahl">${JE_TISCH} × ${D.modul.wp} W</div>
      ${zeile("Typ", esc(D.modul.name))}${zeile("Größe", `${de(MODUL_L, 2)} × ${de(D.breiteModul, 2)} m`)}
      ${zeile("Leistung je Tisch", `${de(D.kwp, 1)} kWp`, true)}
      ${D.modul.bifazial ? `<div class="wp-k-quelle">Bifazial: die Rückseite fängt das Licht vom Boden mit ein</div>` : ""}`);
    else if (art === "kabel") karte(art, `<div class="wp-k-titel">Verkabelung</div><div class="wp-k-zahl">${strings} Stränge</div>
      ${zeile("Module je Strang", D.proString)}${zeile("Spannung", "bis 1.500 V DC")}${zeile("Wechselrichter", "350 kVA (für mehrere Tische)")}
      <div class="wp-k-quelle">String-Länge = 1.500 V ÷ (Leerlaufspannung × 1,12 bei −20 °C)</div>`);
    else if (art === "strom") karte(art, `<div class="wp-k-titel">Strom</div><div class="wp-k-zahl">${de(Math.round(D.kwh / 100) * 100)} kWh/Jahr</div>
      ${zeile("je kWp", `${de(D.kwh / D.kwp)} kWh`)}${zeile("Haushalte (3.500 kWh)", de(Math.max(1, Math.round(D.kwh / 3500))), true)}
      <div class="wp-k-quelle">Ertrag aus dem Wetterjahr am Standort, Stunde für Stunde gerechnet</div>`);
    else if (art === "park") karte(art, `<div class="wp-k-titel">Solarpark${D.ort ? ` ${esc(D.ort)}` : ""}</div><div class="wp-k-zahl">${D.tische ? `${de(D.tische)} Tische` : "Reihen"}</div>
      ${zeile("Reihenabstand", `${de(D.pitch, 1)} m`)}${D.plan.module ? zeile("Module", de(D.plan.module)) : ""}${D.plan.mwp ? zeile("Leistung", `${de(D.plan.mwp, 1)} MWp`, true) : ""}`);
  }

  // =================================================================== Three.js
  function modulTextur(T) {
    const c = document.createElement("canvas"); c.width = 128; c.height = 256;
    const g = c.getContext("2d");
    g.fillStyle = "#0b1d3e"; g.fillRect(0, 0, 128, 256);
    g.strokeStyle = "rgba(160,190,230,.45)"; g.lineWidth = 1.2;
    for (let x = 0; x <= 6; x++) { g.beginPath(); g.moveTo(x * 128 / 6, 0); g.lineTo(x * 128 / 6, 256); g.stroke(); }
    for (let y = 0; y <= 12; y++) { g.beginPath(); g.moveTo(0, y * 256 / 12); g.lineTo(128, y * 256 / 12); g.stroke(); }
    g.strokeStyle = "#c9d1da"; g.lineWidth = 6; g.strokeRect(0, 0, 128, 256);
    const t = new T.CanvasTexture(c); t.anisotropy = 4; return t;
  }

  // v17.7.0 Feinteile ------------------------------------------------------------------------------
  // Rammpfosten als C-Profil (120 × 60 mm, 2,5 mm Blech, sichtbar etwas dicker), Länge senkrecht
  function cProfil(T, len) {
    const b = 0.12, t = 0.06, w = 0.008, sh = new T.Shape();
    sh.moveTo(-b / 2, -t / 2); sh.lineTo(b / 2, -t / 2); sh.lineTo(b / 2, -t / 2 + w * 2.5); sh.lineTo(b / 2 - w, -t / 2 + w * 2.5); sh.lineTo(b / 2 - w, -t / 2 + w);
    sh.lineTo(-b / 2 + w, -t / 2 + w); sh.lineTo(-b / 2 + w, t / 2 - w); sh.lineTo(b / 2 - w, t / 2 - w); sh.lineTo(b / 2 - w, t / 2 - w * 2.5); sh.lineTo(b / 2, t / 2 - w * 2.5);
    sh.lineTo(b / 2, t / 2); sh.lineTo(-b / 2, t / 2); sh.lineTo(-b / 2, -t / 2);
    const g = new T.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false });
    g.rotateX(-Math.PI / 2); g.translate(0, -len / 2, 0);
    return g;
  }
  // Modul: Alu-Rahmen, Anschlussdose mit 2 Kabeln und MC4-Steckern unten, 2 Klemmen je Seite auf den Pfetten
  const feinGeo = {};
  function modulFein(T, FT, m, bm, erstes, letztes) {
    const L = MODUL_L;
    if (!feinGeo.rahmen || feinGeo.bm !== bm) {
      const a = 0.035, sh = new T.Shape([new T.Vector2(-bm / 2, -L / 2), new T.Vector2(bm / 2, -L / 2), new T.Vector2(bm / 2, L / 2), new T.Vector2(-bm / 2, L / 2)]);
      sh.holes.push(new T.Path([new T.Vector2(-bm / 2 + a, -L / 2 + a), new T.Vector2(-bm / 2 + a, L / 2 - a), new T.Vector2(bm / 2 - a, L / 2 - a), new T.Vector2(bm / 2 - a, -L / 2 + a)]));
      const g = new T.ExtrudeGeometry(sh, { depth: 0.04, bevelEnabled: false }); g.rotateX(-Math.PI / 2); g.translate(0, -0.028, 0);
      feinGeo.rahmen = g; feinGeo.bm = bm;
      feinGeo.alu = new T.MeshStandardMaterial({ color: 0xc4ccd4, metalness: 0.8, roughness: 0.3 });
      feinGeo.dose = new T.BoxGeometry(0.14, 0.025, 0.1); feinGeo.schwarz = new T.MeshStandardMaterial({ color: 0x15171a, roughness: 0.55 });
      feinGeo.klemme = new T.BoxGeometry(0.05, 0.03, 0.06); feinGeo.kopf = new T.CylinderGeometry(0.009, 0.009, 0.012, 6);
      feinGeo.mc4 = new T.CylinderGeometry(0.012, 0.012, 0.09, 8).rotateX(Math.PI / 2);
    }
    m.add(new T.Mesh(feinGeo.rahmen, feinGeo.alu));
    const dose = new T.Mesh(feinGeo.dose, feinGeo.schwarz); dose.position.set(0, -0.032, -L / 2 + 0.25); m.add(dose);
    for (const sx of [-1, 1]) {
      const pts = [new T.Vector3(sx * 0.05, -0.04, -L / 2 + 0.25), new T.Vector3(sx * 0.22, -0.07, -L / 2 + 0.3), new T.Vector3(sx * bm / 2, -0.06, -L / 2 + 0.33)];
      m.add(FT.kabel(T, pts, { r: 0.006, farbe: 0x0f1012 }));
      const st = new T.Mesh(feinGeo.mc4, feinGeo.schwarz); st.position.set(sx * (bm / 2 - 0.02), -0.06, -L / 2 + 0.33); st.rotation.y = Math.PI / 2; m.add(st);
    }
    // Klemmen: Mittelklemme zwischen den Modulen (links), Endklemme am ersten/letzten Modul
    for (const z of [-L / 4, L / 4]) for (const sx of erstes || letztes ? [erstes ? -1 : 1, -1] : [-1]) {
      const k = new T.Mesh(feinGeo.klemme, feinGeo.alu); k.position.set(sx * (bm / 2 + 0.01), 0.026, z); m.add(k);
      const kp = new T.Mesh(feinGeo.kopf, feinGeo.schwarz); kp.position.set(sx * (bm / 2 + 0.01), 0.046, z); m.add(kp);
    }
  }
  // Wechselrichter: Kühlrippen, Display, Typenschild, Warnzeichen, DC-Stecker unten, AC-Kabel in den Boden, Schutzdach
  function wrFein(T, FT, wr, mat, stahl) {
    wr.add(FT.viele(T, new T.BoxGeometry(0.012, 0.6, 0.12), mat(0xb8c0c8, { metalness: 0.7, roughness: 0.35 }), 18, (q, i) => q.position.set(-0.4 + i * 0.047, 0, -0.23)));
    const disp = new T.Mesh(new T.PlaneGeometry(0.2, 0.1), new T.MeshBasicMaterial({ color: 0x0d2a18 })); disp.position.set(-0.15, 0.18, 0.176); wr.add(disp);
    const zeile = FT.tafel(T, "1.500 V DC", { b: 0.18, h: 0.05, hinten: "#0d2a18", vorn: "#3dff7a" }); zeile.position.set(-0.15, 0.18, 0.177); wr.add(zeile);
    const typ = FT.tafel(T, "WECHSELRICHTER\n350 kVA · IP66", { b: 0.26, h: 0.12, hinten: "#f3f5f7", vorn: "#1c2b3a", rand: "#9aa3ab" }); typ.position.set(-0.1, -0.12, 0.177); wr.add(typ);
    const warn = FT.tafel(T, "⚡", { b: 0.09, h: 0.09, hinten: "#f2c21b", vorn: "#111111", rand: "#111111" }); warn.position.set(0.28, -0.1, 0.177); wr.add(warn);
    for (let k = 0; k < 8; k++) { const st = new T.Mesh(new T.CylinderGeometry(0.016, 0.016, 0.07, 8), mat(0x15171a)); st.position.set(-0.32 + k * 0.08, -0.38, 0.05); wr.add(st); }
    const dach = new T.Mesh(new T.BoxGeometry(1.1, 0.03, 0.55), stahl); dach.position.set(0, 0.42, 0.02); dach.rotation.x = 0.12; wr.add(dach);
    for (const sx of [-0.35, 0.35]) { const sch = new T.Mesh(new T.BoxGeometry(0.04, 0.9, 0.04), stahl); sch.position.set(sx, 0, -0.2); wr.add(sch); }
    wr.add(FT.kabel(T, [new T.Vector3(0.3, -0.4, 0), new T.Vector3(0.35, -0.8, 0.05), new T.Vector3(0.4, -1.15, 0.1)], { r: 0.022, farbe: 0x1a1c1f }));
  }
  function zaunBauen(T, FT, D, mat) {
    const g = new T.Group(), dx = D.breite + 4;
    const x0 = -2.5 * dx - 4, x1 = 2.5 * dx + 4, z1 = D.L / 2 + 6, z0 = -6 * D.pitch - D.L / 2 - 6;
    const pfosten = mat(0x2f5d3a, { metalness: 0.4, roughness: 0.5 });
    const [c, gx] = [document.createElement("canvas"), null]; c.width = c.height = 64;
    const k = c.getContext("2d"); k.strokeStyle = "rgba(60,95,65,.95)"; k.lineWidth = 2;
    for (let i = -64; i < 128; i += 16) { k.beginPath(); k.moveTo(i, 0); k.lineTo(i + 64, 64); k.stroke(); k.beginPath(); k.moveTo(i + 64, 0); k.lineTo(i, 64); k.stroke(); }
    const netzTex = new T.CanvasTexture(c); netzTex.wrapS = netzTex.wrapT = T.RepeatWrapping;
    const seiten = [[x0, z1, x1, z1], [x1, z1, x1, z0], [x1, z0, x0, z0], [x0, z0, x0, z1]];
    for (const [ax, az, bx, bz] of seiten) {
      const len = Math.hypot(bx - ax, bz - az), n = Math.round(len / 2.5), w = Math.atan2(bz - az, bx - ax);
      g.add(FT.viele(T, new T.CylinderGeometry(0.03, 0.03, 2.1, 8), pfosten, n + 1, (q, i) => q.position.set(ax + ((bx - ax) * i) / n, 1.05, az + ((bz - az) * i) / n)));
      const tex = netzTex.clone(); tex.needsUpdate = true; tex.repeat.set(len / 0.5, 2 / 0.5);
      const netz = new T.Mesh(new T.PlaneGeometry(len, 1.9), new T.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.3, side: T.DoubleSide, color: 0xffffff, roughness: 0.6 }));
      netz.position.set((ax + bx) / 2, 1.05, (az + bz) / 2); netz.rotation.y = -w; g.add(netz);
      for (const y of [0.15, 2.05]) { const sp = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, len, 4).rotateZ(Math.PI / 2), pfosten); sp.position.set((ax + bx) / 2, y, (az + bz) / 2); sp.rotation.y = -w; g.add(sp); }
    }
    // Schotterweg vor der ersten Reihe und Tor
    const weg = new T.Mesh(new T.PlaneGeometry(x1 - x0, 3.5), mat(0xffffff, { roughness: 1, metalness: 0, map: FT.textur(T, "kies", [(x1 - x0) / 4, 1]) }));
    weg.rotation.x = -Math.PI / 2; weg.position.set(0, 0.02, z1 - 2.5); g.add(weg);
    const tor = FT.tafel(T, "SOLARPARK · BETRETEN VERBOTEN", { b: 3.2, h: 0.5, hinten: "#f3f5f7", vorn: "#c0181e", rand: "#c0181e" }); tor.position.set(0, 1.4, z1 + 0.03); g.add(tor);
    return g;
  }

  function szene() {
    const T = window.THREE, canvas = $("st-canvas"), D = d;
    const renderer = new T.WebGLRenderer({ canvas, antialias: !matchMedia("(max-width: 760px)").matches, alpha: false });
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    const scene = new T.Scene();
    scene.background = new T.Color(0x0c1624);
    scene.fog = new T.Fog(0x1d2c3a, 90, 420);
    const cam = new T.PerspectiveCamera(42, 1, 0.1, 2000);
    scene.add(new T.HemisphereLight(0xdfe9ff, 0x2b3a22, 0.9));
    const sonne = new T.DirectionalLight(0xfff1dd, 1.05); sonne.position.set(-30, 60, 40); scene.add(sonne);
    const mat = (c, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: 0.6, metalness: 0.2, ...o });
    const FT = window.FridayFeinteile; // v17.7.0 Feinteile
    const stahl = mat(0xb9c2cb, FT ? { metalness: 0.45, roughness: 0.42, map: FT.textur(T, "verzinkt", [1, 4]) } : { metalness: 0.25, roughness: 0.4 });

    const sinN = Math.sin(D.neigung * RAD), cosN = Math.cos(D.neigung * RAD);
    const tief = D.L * cosN; // Tischtiefe am Boden
    const zf = tief / 2, zb = -tief / 2; // vorne (unten) / hinten (oben)
    const hf = 0.8, hb = 0.8 + D.L * sinN;

    // Boden mit Schnitt vorne (Blick in die Erde, wo die Pfosten stecken)
    const ebene = () => {
      const g = new T.Shape([new T.Vector2(-1500, -1500), new T.Vector2(1500, -1500), new T.Vector2(1500, 1500), new T.Vector2(-1500, 1500)]);
      g.holes.push(new T.Path([new T.Vector2(-D.breite / 2 - 3, -zf - 8), new T.Vector2(D.breite / 2 + 3, -zf - 8), new T.Vector2(D.breite / 2 + 3, -zf), new T.Vector2(-D.breite / 2 - 3, -zf)]));
      const geo = new T.ShapeGeometry(g); geo.rotateX(-Math.PI / 2); return geo;
    };
    const wiese = new T.Mesh(ebene(), FT ? mat(0xffffff, { roughness: 1, metalness: 0, map: FT.textur(T, "wiese", [0.12, 0.12]) }) : mat(0x56713b, { roughness: 1 }));
    scene.add(wiese);
    const schichten = [[0, 0.3, 0x4a3a28, "Mutterboden"], [0.3, 1.6, 0x9c7c52, "Lehm"], [1.6, 4.5, 0xcdb377, "Sand"]];
    const block = new T.Group();
    for (const [a, b, c] of schichten) {
      const m = new T.Mesh(new T.BoxGeometry(D.breite + 6, b - a, 6), mat(c, { roughness: 1 }));
      m.position.set(0, -(a + b) / 2 - 0.02, zf - 3); block.add(m); // knapp unter der Wiese (kein Flimmern)
    }
    const grube = new T.Mesh(new T.PlaneGeometry(400, 400), mat(0x2c2418, { roughness: 1 }));
    grube.rotation.x = -Math.PI / 2; grube.position.set(0, -4.52, 0); block.add(grube);
    // Seitenwände der Grube, damit man nicht unter die Wiese schaut
    for (const sx of [-1, 1]) { const wand = new T.Mesh(new T.BoxGeometry(0.2, 4.5, 8), mat(0x7a6040, { roughness: 1 })); wand.position.set(sx * (D.breite / 2 + 3), -2.27, zf + 4); block.add(wand); }
    scene.add(block);
    // Deckel: schließt das Loch in der Wiese, sobald der Schnitt nicht mehr gebraucht wird
    const deckel = new T.Mesh(new T.PlaneGeometry(D.breite + 6.2, 8.2), FT ? mat(0xffffff, { roughness: 1, metalness: 0, map: FT.textur(T, "wiese", [(D.breite + 6.2) * 0.12, 8.2 * 0.12]) }) : wiese.material);
    deckel.rotation.x = -Math.PI / 2; deckel.position.set(0, 0.002, zf + 4); deckel.visible = false; scene.add(deckel);

    // Pfosten (vorne + hinten), Ramme
    const pfosten = [];
    const xs = Array.from({ length: D.proRow }, (_, i) => -D.breite / 2 + 0.4 + i * ((D.breite - 0.8) / (D.proRow - 1)));
    for (const [z, h] of [[zf, hf], [zb, hb]]) for (const x of xs) {
      const len = h + D.ramm;
      const m = new T.Mesh(FT ? cProfil(T, len) : new T.BoxGeometry(0.12, len, 0.12), stahl);
      m.userData = { x, z, len, ziel: h - len / 2 };
      m.visible = false; scene.add(m); pfosten.push(m);
    }
    const ramme = new T.Group();
    const rb = new T.Mesh(new T.BoxGeometry(0.6, 1.2, 0.6), mat(0xf2c21b)); rb.position.y = 0.6; ramme.add(rb);
    const mast = new T.Mesh(new T.BoxGeometry(0.15, 4, 0.15), mat(0x333a40)); mast.position.set(0.5, 2, 0); ramme.add(mast);
    const raupe = new T.Mesh(new T.BoxGeometry(1.8, 0.7, 2.4), mat(0xe0a91a)); raupe.position.set(1.5, -0.3, 0); ramme.add(raupe);
    ramme.visible = false; scene.add(ramme);

    // Gestell: Riegel je Pfostenpaar (schräg), 4 Pfetten quer
    const riegel = [];
    for (const x of xs) {
      const m = new T.Mesh(new T.BoxGeometry(0.1, 0.14, D.L + 0.2), stahl);
      m.position.set(x, (hf + hb) / 2 + 0.07, 0);
      m.rotation.x = Math.atan2(hb - hf, tief); m.visible = false; scene.add(m); riegel.push(m);
    }
    const pfetten = [];
    for (let k = 0; k < 4; k++) {
      const f = (k + 0.5) / 4, y = hf + (hb - hf) * f + 0.16, z = zf + (zb - zf) * f;
      const m = new T.Mesh(new T.BoxGeometry(D.breite, 0.08, 0.1), stahl);
      m.position.set(0, y, z); m.visible = false; scene.add(m); pfetten.push(m);
    }

    // Module: 2 Reihen × 25, hochkant
    const tex = FT ? FT.textur(T, "solarzelle") : modulTextur(T);
    const modMat = new T.MeshStandardMaterial({ map: tex, roughness: 0.25, metalness: 0.4, emissive: new T.Color(0x000000) });
    const module = [];
    const nRow = JE_TISCH / 2;
    for (let reihe = 0; reihe < 2; reihe++) for (let i = 0; i < nRow; i++) {
      const g = new T.BoxGeometry(D.breiteModul, 0.035, MODUL_L);
      const m = new T.Mesh(g, modMat.clone());
      const f = (reihe + 0.5) / 2; // 0 = unten vorne
      const y = hf + (hb - hf) * f + 0.24, z = zf + (zb - zf) * f;
      m.position.set(-D.breite / 2 + (i + 0.5) * (D.breiteModul + 0.02), y, z);
      m.rotation.x = Math.atan2(hb - hf, tief);
      m.userData = { y, nr: reihe * nRow + i };
      if (FT) modulFein(T, FT, m, D.breiteModul, i === 0, i === nRow - 1);
      m.visible = false; scene.add(m); module.push(m);
    }

    // Kabel unter dem Tisch zum Wechselrichter (rechts am hinteren Pfosten)
    const wrPos = new T.Vector3(D.breite / 2 + 1.2, 1.1, zb);
    const wr = new T.Group();
    const wrBox = new T.Mesh(new T.BoxGeometry(0.9, 0.7, 0.35), mat(0xe8ecf0)); wr.add(wrBox);
    const led = new T.Mesh(new T.SphereGeometry(0.06, 12, 8), new T.MeshBasicMaterial({ color: 0x553300 })); led.position.set(0.3, 0.2, 0.19); wr.add(led);
    const wrPfahl = new T.Mesh(new T.BoxGeometry(0.1, 1.2, 0.1), stahl); wrPfahl.position.y = -0.85; wr.add(wrPfahl);
    if (FT) wrFein(T, FT, wr, mat, stahl);
    wr.position.copy(wrPos); wr.visible = false; scene.add(wr);
    const strings = Math.ceil(JE_TISCH / D.proString);
    const farben = [0xff8a1f, 0x3dd5ff, 0xffd23a, 0x7dff8a];
    const kabel = [];
    for (let s = 0; s < strings; s++) {
      const z = zf + (zb - zf) * (0.3 + 0.4 * (s / Math.max(1, strings - 1))), y = hf + (hb - hf) * (0.3 + 0.4 * (s / Math.max(1, strings - 1))) - 0.05;
      const pts = [new T.Vector3(-D.breite / 2 + 0.6, y, z), new T.Vector3(D.breite / 2 - 0.3, y, z), new T.Vector3(D.breite / 2 + 0.6, y - 0.2, zb + 0.1), wrPos.clone().add(new T.Vector3(-0.3, -0.2, 0))];
      const geo = new T.TubeGeometry(new T.CatmullRomCurve3(pts, false, "catmullrom", 0.1), 80, 0.035, 6, false);
      const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color: farben[s % farben.length] }));
      if (FT) { // Kabelbinder alle 50 cm
        const kurve = new T.CatmullRomCurve3(pts, false, "catmullrom", 0.1), n = Math.floor(kurve.getLength() / 0.5), zA = new T.Vector3(0, 0, 1);
        m.add(FT.viele(T, new T.TorusGeometry(0.045, 0.012, 4, 10), mat(0x111111), n, (q, k) => { q.position.copy(kurve.getPointAt((k + 0.5) / n)); q.quaternion.setFromUnitVectors(zA, kurve.getTangentAt((k + 0.5) / n)); }));
      }
      m.visible = false; scene.add(m); kabel.push(m);
    }

    // Sonne + Strahlen
    const sonnenKugel = new T.Mesh(new T.SphereGeometry(3, 24, 16), new T.MeshBasicMaterial({ color: 0xffe08a, fog: false }));
    sonnenKugel.position.set(-25, 40, 60); sonnenKugel.visible = false; scene.add(sonnenKugel);
    const strahlGeo = new T.BufferGeometry(), N_STRAHL = 40, sp = new Float32Array(N_STRAHL * 6);
    strahlGeo.setAttribute("position", new T.BufferAttribute(sp, 3));
    const strahlen = new T.LineSegments(strahlGeo, new T.LineBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: 0.6 }));
    strahlen.visible = false; scene.add(strahlen);

    // Park: weitere Tische (vereinfacht), werden erst am Ende sichtbar
    const park = new T.Group();
    const vereinfacht = () => {
      const g = new T.Group();
      const p = new T.Mesh(new T.BoxGeometry(D.breite, 0.05, D.L), new T.MeshStandardMaterial({ map: tex, roughness: 0.3, metalness: 0.4 }));
      p.material.map = tex.clone(); p.material.map.wrapS = T.RepeatWrapping; p.material.map.repeat.set(nRow, 2); p.material.map.needsUpdate = true;
      p.position.set(0, (hf + hb) / 2 + 0.24, 0); p.rotation.x = Math.atan2(hb - hf, tief); g.add(p);
      for (const x of [-D.breite / 2 + 0.4, 0, D.breite / 2 - 0.4]) for (const [z, h] of [[zf, hf], [zb, hb]]) { const s = new T.Mesh(new T.BoxGeometry(0.12, h, 0.12), stahl); s.position.set(x, h / 2, z); g.add(s); }
      return g;
    };
    const parkTische = [];
    for (let r = 0; r < 7; r++) for (let c = -2; c <= 2; c++) {
      if (r === 0 && c === 0) continue;
      const t = vereinfacht(); t.position.set(c * (D.breite + 4), 0, -r * D.pitch); t.visible = false; park.add(t); parkTische.push(t);
    }
    scene.add(park);
    // Zaun (2 m, Maschendraht) und Schotterweg um den Park, erst am Ende sichtbar
    const zaun = FT ? zaunBauen(T, FT, D, mat) : null;
    if (zaun) { zaun.visible = false; scene.add(zaun); }
    // Schrauben am Gestell: je Riegel 2 Bolzen am Pfostenkopf (M12), an den Pfetten Hakenschrauben
    if (FT) {
      scene.updateMatrixWorld(true);
      riegel.forEach((rg, i) => {
        const x = xs[i];
        const liste = [[zf, hf], [zb, hb]].flatMap(([z, h]) => [{ x: x + 0.07, y: h + 0.03, z: z - 0.03 }, { x: x + 0.07, y: h - 0.06, z: z + 0.03 }]).map((p) => ({ ...p, rz: -Math.PI / 2, ry: 0 }));
        const g = FT.muttern(T, liste, { d: 0.014, farbe: 0x9aa3ab }); scene.add(g); g.updateMatrixWorld(true); rg.attach(g);
      });
    }

    S = { zaun, T, renderer, scene, cam, pfosten, ramme, deckel, riegel, pfetten, module, kabel, wr, led, sonnenKugel, strahlen, sp, parkTische, block, grube, wiese, blick: { dreh: 0.55, hoch: 0.25 }, zf, zb, hf, hb, tief, xs, wrPos };
    const t0 = performance.now();
    const lauf = () => { if (!S) return; bild((performance.now() - t0) / 1000); S.raf = requestAnimationFrame(lauf); };
    S.raf = requestAnimationFrame(lauf);
  }

  function schild(id, pos, text, an) {
    const box = $("st-schilder");
    if (!box || !S) return;
    let el = box.querySelector(`[data-s="${id}"]`);
    if (!an) { el?.remove(); return; }
    if (!el) { el = document.createElement("div"); el.className = "wr-schild"; el.dataset.s = id; box.append(el); }
    if (el.textContent !== text) el.textContent = text;
    const v = pos.clone().project(S.cam);
    const c = S.renderer.domElement.getBoundingClientRect();
    el.style.transform = `translate(${((v.x + 1) / 2 * c.width).toFixed(0)}px, ${((1 - v.y) / 2 * c.height).toFixed(0)}px)`;
    el.style.opacity = v.z < 1 ? "1" : "0";
  }

  // Kamera-Ziele je Schritt: [Abstand, Höhe, Drehung, Blickpunkt]
  const KAMERA = {
    pfosten: [20, 2.6, 0.4, [-4, -0.6, 0]],
    gestell: [32, 9, 0.6, [0, 1.2, 0]],
    module: [32, 11, 0.15, [0, 1.4, 0]],
    kabel: [13, 1.0, 2.6, [3, 1.1, 0]],
    strom: [30, 12, 0.4, [0, 1.4, 0]],
    park: [120, 60, 0.5, [0, 0, -25]],
  };
  function bild(t) {
    const { T, renderer, scene, cam } = S, D = d;
    if (!D) return;
    const c = renderer.domElement, w = c.clientWidth, h = c.clientHeight;
    if (c.width !== Math.round(w * renderer.getPixelRatio()) || c.height !== Math.round(h * renderer.getPixelRatio())) { renderer.setSize(w, h, false); cam.aspect = w / Math.max(1, h); cam.updateProjectionMatrix(); }
    const art = REIHE[Math.max(0, schritt)];
    const [ab, ho, dr, ziel] = KAMERA[art];
    S.kam = S.kam || { ab, ho, dr, z: new T.Vector3(...ziel) };
    const k = S.kam, f = 0.035;
    k.ab += (ab - k.ab) * f; k.ho += (ho - k.ho) * f; k.dr += (dr + Math.sin(t * 0.15) * 0.08 - k.dr) * f;
    k.z.lerp(new T.Vector3(...ziel), f);
    cam.position.set(k.z.x + Math.sin(k.dr) * k.ab, k.z.y + k.ho, k.z.z + Math.cos(k.dr) * k.ab);
    cam.lookAt(k.z);

    const tp = seit("pfosten"), tg = seit("gestell"), tm = seit("module"), tk = seit("kabel"), ts = seit("strom"), tpk = seit("park");
    // Pfosten: einer nach dem anderen, die Ramme fährt mit
    const proPfosten = 0.32;
    let aktiv = -1;
    S.pfosten.forEach((m, i) => {
      const t0 = 0.4 + i * proPfosten, p = tp < 0 ? 0 : ease((tp - t0) / (proPfosten * 0.9));
      m.visible = tp >= t0;
      m.position.set(m.userData.x, m.userData.ziel + (1 - p) * D.ramm, m.userData.z);
      if (tp >= t0 && p < 1) aktiv = i;
    });
    S.ramme.visible = aktiv >= 0 && tg < 0;
    if (aktiv >= 0) { const m = S.pfosten[aktiv]; S.ramme.position.set(m.userData.x, m.position.y + m.userData.len / 2 + 0.02 + Math.abs(Math.sin(t * 18)) * 0.25, m.userData.z); }
    // Bodenschnitt nur am Anfang zeigen, danach schließt sich die Wiese
    const schnitt = tm < 0;
    S.block.visible = schnitt; S.deckel.visible = !schnitt;
    // Gestell
    S.riegel.forEach((m, i) => { m.visible = tg >= i * 0.15; m.scale.z = tg < 0 ? 0.01 : Math.max(0.01, ease((tg - i * 0.15) / 0.6)); });
    S.pfetten.forEach((m, i) => { const t0 = 1.6 + i * 0.35; m.visible = tg >= t0; m.scale.x = tg < 0 ? 0.01 : Math.max(0.01, ease((tg - t0) / 0.8)); });
    // Module: eins nach dem anderen von oben
    S.module.forEach((m) => {
      const t0 = m.userData.nr * 0.07, p = tm < 0 ? 0 : ease((tm - t0) / 0.5);
      m.visible = tm >= t0;
      m.position.y = m.userData.y + (1 - p) * 1.6;
    });
    // Kabel: Strings leuchten auf, Kabel wachsen
    const strings = S.kabel.length;
    S.module.forEach((m) => {
      const s = Math.floor(m.userData.nr / D.proString), t0 = s * 1.2;
      const an = tk >= t0 && tk < t0 + 2.2 && ts < 0;
      const glut = ts >= 0 ? 0.25 + 0.2 * Math.sin(t * 3 + m.userData.nr * 0.3) : an ? 0.55 : 0;
      m.material.emissive.setHex(an ? [0xff8a1f, 0x3dd5ff, 0xffd23a, 0x7dff8a][s % 4] : ts >= 0 ? 0x3a6dff : 0x000000);
      m.material.emissiveIntensity = glut;
    });
    S.kabel.forEach((m, s) => {
      const t0 = s * 1.2, p = tk < 0 ? 0 : Math.min(1, (tk - t0) / 1.6);
      m.visible = tk >= t0;
      const idx = m.geometry.index.count;
      m.geometry.setDrawRange(0, Math.floor((idx * p) / 6) * 6);
    });
    S.wr.visible = tk >= 0;
    S.led.material.color.setHex(ts >= 0 ? (Math.sin(t * 6) > 0 ? 0x3dff7a : 0x1a8a40) : 0x553300);
    // Sonne + Strahlen
    S.sonnenKugel.visible = S.strahlen.visible = ts >= 0 && tpk < 0;
    if (S.strahlen.visible) {
      const sp = S.sp, s0 = S.sonnenKugel.position;
      for (let i = 0; i < sp.length / 6; i++) {
        const m = S.module[(i * 7) % S.module.length], ph = ((t * 0.6 + i * 0.137) % 1);
        const ax = s0.x + (m.position.x - s0.x) * ph, ay = s0.y + (m.position.y - s0.y) * ph, az = s0.z + (m.position.z - s0.z) * ph;
        const q = Math.min(1, ph + 0.08);
        sp.set([ax, ay, az, s0.x + (m.position.x - s0.x) * q, s0.y + (m.position.y - s0.y) * q, s0.z + (m.position.z - s0.z) * q], i * 6);
      }
      S.strahlen.geometry.attributes.position.needsUpdate = true;
    }
    // Park
    S.parkTische.forEach((g, i) => { g.visible = tpk >= 0.3 + i * 0.06; });
    if (S.zaun) S.zaun.visible = tpk >= 1.5;

    // Schilder
    const V = (x, y, z) => new T.Vector3(x, y, z);
    schild("ramm", V(S.xs[0] - 0.3, -D.ramm / 2, S.zf), `${de(D.ramm, 1)} m gerammt`, tp > 1 && schnitt);
    schild("profil", V(S.xs[1] || 0, S.hf + 0.2, S.zf), `${D.profil.replace(/×.*$/, "").trim()} · alle ${de(D.abstand, 1)} m`, tp > 2 && tg < 0);
    schild("neigung", V(D.breite / 2, (S.hf + S.hb) / 2 + 0.4, 0), `${D.neigung}° nach ${D.richtung}`, tg > 1 && tm < 0);
    schild("modul", V(0, S.hb + 0.8, S.zb), `${JE_TISCH} × ${D.modul.name}`, tm > 1.5 && tk < 0);
    schild("string", V(-D.breite / 4, S.hf + 0.1, S.zf), `${strings} Stränge à ${D.proString} Module · bis 1.500 V`, tk > 0.8 && ts < 0);
    schild("wr", S.wrPos.clone().add(V(0, 0.6, 0)), "Wechselrichter", tk > 1.5 && tpk < 0);
    schild("strom", V(0, S.hb + 1.4, S.zb), `${de(Math.round(D.kwh / 100) * 100)} kWh im Jahr`, ts > 1 && tpk < 0);
    renderer.render(scene, cam);
  }

  window.FridaySolartisch = { starte, zu, schritt: (i) => zuSchritt(i), zustand: () => ({ schritt, art: REIHE[schritt] }) };
})();
